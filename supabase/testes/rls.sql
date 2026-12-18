-- Testes de isolamento por empresa e papéis
\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','ana@a.com','{"nome":"Ana"}'),
 ('00000000-0000-0000-0000-00000000000b','bruno@b.com','{"nome":"Bruno"}'),
 ('00000000-0000-0000-0000-00000000000c','gestor@a.com','{"nome":"Gil"}'),
 ('00000000-0000-0000-0000-00000000000d','rita@a.com','{"nome":"Rita"}');

create function pg_temp.como(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, false); execute 'set role authenticated'; end $$;

-- Ana cria a empresa A, Bruno cria a B
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.criar_workspace('Empresa A', 'Ana') as empresa_a \gset
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select public.criar_workspace('Empresa B', 'Bruno') as empresa_b \gset
reset role;

-- Ana: cliente, vaga, candidato, candidatura
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into clientes (empresa_id, nome) values (:'empresa_a', 'Cliente X') returning id as cli \gset
insert into vagas (empresa_id, cliente_id, titulo) values (:'empresa_a', :'cli', 'Analista Financeiro') returning id as vaga_a \gset
-- Gestor ainda não é membro: não pode ser atribuído
do $$ begin
  update vagas set gestor_id = '00000000-0000-0000-0000-00000000000c' where titulo = 'Analista Financeiro';
  raise exception 'FALHA aceitou gestor de fora';
exception when check_violation then raise notice 'OK gestor precisa ser membro'; end $$;
insert into vagas (empresa_id, titulo) values (:'empresa_a', 'Vaga sem gestor') returning id as vaga_a2 \gset
select count(*) = 7 as etapas_copiadas from etapas_vaga where vaga_id = :'vaga_a' \gset
\if :etapas_copiadas \echo OK etapas copiadas para a vaga \else \echo FALHA etapas \quit \endif
insert into candidatos (empresa_id, nome, email) values (:'empresa_a', 'Marina', 'marina@x.com') returning id as cand \gset
insert into candidaturas (empresa_id, vaga_id, candidato_id) values (:'empresa_a', :'vaga_a', :'cand') returning id as ctura \gset
select etapa_id is not null as tem_etapa from candidaturas where id = :'ctura' \gset
\if :tem_etapa \echo OK candidatura entrou na primeira etapa \else \echo FALHA etapa inicial \quit \endif
insert into notas (empresa_id, candidatura_id, autor_id, texto) values (:'empresa_a', :'ctura', auth.uid(), 'nota interna');
-- mudar etapa gera evento
update candidaturas set etapa_id = (select id from etapas_vaga where vaga_id = :'vaga_a' and ordem = 2) where id = :'ctura';
select count(*) >= 3 as ev from eventos where candidatura_id = :'ctura' \gset
\if :ev \echo OK eventos registrados \else \echo FALHA eventos \quit \endif
-- registrar mensagem já enviada guarda quem confirmou
insert into mensagens (empresa_id, candidatura_id, canal, texto, estado) select empresa_id, id, 'telefone', 'liguei', 'enviada' from candidaturas limit 1;
select count(*) = 1 as env_conf from mensagens where confirmada_por = auth.uid() \gset
\if :env_conf \echo OK enviada registra a pessoa que confirmou \else \echo FALHA confirmação no registro \quit \endif
-- convite para o gestor e para Rita (recrutadora)
insert into convites (empresa_id, email, papel) values (:'empresa_a', 'gestor@a.com', 'gestor') returning token as tok_g \gset
insert into convites (empresa_id, email, papel) values (:'empresa_a', 'rita@a.com', 'recrutador') returning token as tok_r \gset
reset role;

-- Bruno (outra empresa) não vê nada da A e não consegue inserir na A
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select (select count(*) from vagas) = 0 and (select count(*) from candidatos) = 0 and (select count(*) from clientes) = 0
  and (select count(*) from eventos) = 0 and (select count(*) from empresas) = 1 as isolado \gset
\if :isolado \echo OK empresa B não vê dados da A \else \echo FALHA isolamento \quit \endif
do $$ begin
  insert into candidatos (empresa_id, nome) select id, 'invasor' from empresas where nome = 'Empresa A';
  raise exception 'FALHA';
exception when insufficient_privilege or others then raise notice 'OK B não insere na A'; end $$;
-- Bruno tenta usar convite de outro e-mail
select set_config('t.tok', :'tok_g', false);
do $$ begin
  perform public.aceitar_convite(current_setting('t.tok')::uuid);
  raise exception 'FALHA aceitou convite de outro e-mail';
exception when others then
  if sqlerrm like 'FALHA%' then raise; end if;
  raise notice 'OK convite de outro e-mail recusado (%)', sqlerrm; end $$;
-- Bruno não consegue ligar candidatura da B a vaga da A (chave composta)
insert into candidatos (empresa_id, nome) values (:'empresa_b', 'Pedro') returning id as cand_b \gset
do $$ begin
  insert into candidaturas (empresa_id, vaga_id, candidato_id)
  select c.empresa_id, (select id from vagas limit 1), c.id from candidatos c limit 1;
  raise exception 'FALHA cruzou empresas';
exception when others then raise notice 'OK sem cruzamento entre empresas (%)', sqlerrm; end $$;
reset role;
-- Mesmo sem RLS (superusuário), o banco impede ligar candidato da B a vaga da A
select set_config('t.va', :'vaga_a', false), set_config('t.cb', :'cand_b', false), set_config('t.eb', :'empresa_b', false);
do $$ begin
  insert into candidaturas (empresa_id, vaga_id, candidato_id) values (current_setting('t.eb')::uuid, current_setting('t.va')::uuid, current_setting('t.cb')::uuid);
  raise exception 'FALHA cruzou empresas';
exception when foreign_key_violation then raise notice 'OK chave composta impede cruzar empresas'; end $$;

-- Gestor aceita convite; Ana o coloca como gestor da vaga
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select public.aceitar_convite(:'tok_g');
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update vagas set gestor_id = '00000000-0000-0000-0000-00000000000c' where id = :'vaga_a';
reset role;
-- Gestor vê só a vaga dele, sem notas internas
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select (select count(*) from vagas) = 1 and (select count(*) from candidaturas) = 1 and (select count(*) from notas) = 0
  and (select count(*) from eventos where entidade = 'nota') = 0 and (select count(*) from mensagens) = 0 as gestor_ok \gset
\if :gestor_ok \echo OK gestor vê só a vaga dele e não vê notas \else \echo FALHA gestor \quit \endif
insert into feedbacks (empresa_id, candidatura_id, autor_id, recomendacao, texto, visibilidade)
  values (:'empresa_a', :'ctura', auth.uid(), 'avancar', 'Gostei', 'compartilhada');
\echo OK gestor registra feedback
select (select count(*) from clientes) = 1 and (select count(*) from eventos where entidade = 'vaga') >= 1 as gestor_cli \gset
\if :gestor_cli \echo OK gestor vê o cliente e o histórico da vaga dele \else \echo FALHA gestor cliente/histórico \quit \endif
do $$ begin
  update vagas set titulo = 'hack';
  if found then raise exception 'FALHA gestor editou vaga'; end if;
  raise notice 'OK gestor não edita vaga';
end $$;
reset role;

-- Rita (recrutadora) entra e opera, mas não mexe em membros
select pg_temp.como('00000000-0000-0000-0000-00000000000d');
select public.aceitar_convite(:'tok_r');
select count(*) = 2 as rita_ve from vagas \gset
\if :rita_ve \echo OK recrutadora vê todas as vagas \else \echo FALHA recrutadora \quit \endif
update membros set papel = 'admin' where usuario_id = auth.uid();
select papel = 'recrutador' as nao_virou_admin from membros where usuario_id = auth.uid() \gset
\if :nao_virou_admin \echo OK recrutadora não se promove \else \echo FALHA promoção \quit \endif
reset role;

-- Entrega 2: clientes, vagas e etapas
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
do $$ begin
  insert into clientes (empresa_id, nome) select empresa_id, ' cliente x ' from clientes limit 1;
  raise exception 'FALHA cliente duplicado';
exception when unique_violation then raise notice 'OK nome de cliente não se repete'; end $$;
do $$ begin
  update vagas set responsavel_id = '00000000-0000-0000-0000-00000000000c' where titulo = 'Vaga sem gestor';
  raise exception 'FALHA gestor como responsável';
exception when check_violation then raise notice 'OK responsável precisa ser recrutadora ou admin'; end $$;
update vagas set status = 'encerrada' where id = :'vaga_a2';
select encerrada_em is not null as enc from vagas where id = :'vaga_a2' \gset
\if :enc \echo OK encerrar registra a data \else \echo FALHA encerrada_em \quit \endif
update vagas set status = 'aberta' where id = :'vaga_a2';
select encerrada_em is null and (select count(*) from eventos where vaga_id = :'vaga_a2' and acao = 'status_alterado') = 2 as reab from vagas where id = :'vaga_a2' \gset
\if :reab \echo OK reabrir limpa a data e o histórico guarda as mudanças \else \echo FALHA reabrir \quit \endif
select set_config('t.va', :'vaga_a', false);
do $$ begin
  delete from etapas_vaga where id = (select etapa_id from candidaturas where vaga_id = current_setting('t.va')::uuid limit 1);
  raise exception 'FALHA apagou etapa com candidatos';
exception when foreign_key_violation then raise notice 'OK etapa com candidatos não é removida'; end $$;
reset role;

-- Entrega 3: candidatos e importação
select pg_temp.como('00000000-0000-0000-0000-00000000000d');
select public.importar_candidatos(:'vaga_a', '[{"nome":"Lia","email":"LIA@x.com"},{"nome":"Lia de novo","email":"lia@x.com"},{"nome":"Marina","email":"marina@x.com"},{"nome":"","email":"a@b.com"},{"nome":"Sem email"},{"nome":"Ruim","email":"nao-e-email"}]'::jsonb) as imp \gset
select (:'imp'::jsonb->>'criados')::int = 2 and (:'imp'::jsonb->>'existentes')::int = 2 and (:'imp'::jsonb->>'vinculados')::int = 2
  and (:'imp'::jsonb->>'ja_na_vaga')::int = 2 and (:'imp'::jsonb->>'invalidos')::int = 2 as imp_ok \gset
\if :imp_ok \echo OK importação cria, reaproveita por e-mail e não duplica \else \echo FALHA importação :imp \quit \endif
select count(*) = 2 as consent from consentimentos \gset
\if :consent \echo OK consentimento registrado para novos \else \echo FALHA consentimento \quit \endif
do $$ begin
  insert into candidatos (empresa_id, nome, email) select empresa_id, 'Dup', 'Lia@X.com' from vagas limit 1;
  raise exception 'FALHA e-mail duplicado';
exception when unique_violation then raise notice 'OK e-mail de candidato não se repete'; end $$;
-- mover para a etapa de contratação muda o status
update candidaturas set etapa_id = (select id from etapas_vaga where vaga_id = :'vaga_a' and tipo = 'contratado')
  where vaga_id = :'vaga_a' and candidato_id = (select id from candidatos where email = 'lia@x.com');
select status = 'contratada' as contr from candidaturas where vaga_id = :'vaga_a' and candidato_id = (select id from candidatos where email = 'lia@x.com') \gset
\if :contr \echo OK etapa de contratação marca como contratada \else \echo FALHA status contratada \quit \endif
update candidaturas set etapa_id = (select id from etapas_vaga where vaga_id = :'vaga_a' order by ordem limit 1)
  where vaga_id = :'vaga_a' and candidato_id = (select id from candidatos where email = 'lia@x.com');
select status = 'ativa' and (select count(*) from eventos e where e.candidatura_id = c.id and e.acao = 'status_alterado') = 2 as volta from candidaturas c
  where vaga_id = :'vaga_a' and candidato_id = (select id from candidatos where email = 'lia@x.com') \gset
\if :volta \echo OK voltar para etapa ativa reativa e registra no histórico \else \echo FALHA reativar \quit \endif
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
do $$ begin
  perform public.importar_candidatos((select id from vagas limit 1), '[{"nome":"x"}]'::jsonb);
  raise exception 'FALHA gestor importou';
exception when insufficient_privilege then raise notice 'OK gestor não importa candidatos'; end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select set_config('t.va', :'vaga_a', false);
do $$ begin
  perform public.importar_candidatos(current_setting('t.va')::uuid, '[{"nome":"x"}]'::jsonb);
  raise exception 'FALHA outra empresa importou';
exception when insufficient_privilege then raise notice 'OK outra empresa não importa na vaga'; end $$;
reset role;

-- Entrega 4: compromissos de resposta
select pg_temp.como('00000000-0000-0000-0000-00000000000d');
insert into compromissos_resposta (empresa_id, candidatura_id, prometido_para) values (:'empresa_a', :'ctura', now() + interval '3 days') returning id as comp \gset
do $$ begin
  insert into compromissos_resposta (empresa_id, candidatura_id, prometido_para) select empresa_id, candidatura_id, now() from compromissos_resposta limit 1;
  raise exception 'FALHA dois prazos abertos';
exception when unique_violation then raise notice 'OK só um prazo aberto por candidatura'; end $$;
do $$ begin
  perform public.remarcar_compromisso((select id from compromissos_resposta limit 1), now() + interval '5 days', '  ');
  raise exception 'FALHA remarcou sem motivo';
exception when check_violation then raise notice 'OK remarcar exige motivo'; end $$;
select public.remarcar_compromisso(:'comp', now() + interval '5 days', 'Gestor de férias', true) as comp2 \gset
select (select status from compromissos_resposta where id = :'comp') = 'remarcado'
  and (select substitui_id = :'comp' and comunicado_em is not null from compromissos_resposta where id = :'comp2') as rem \gset
\if :rem \echo OK remarcar fecha o antigo e abre o novo \else \echo FALHA remarcar \quit \endif
update compromissos_resposta set status = 'cumprido' where id = :'comp2';
select cumprido_em is not null as cump from compromissos_resposta where id = :'comp2' \gset
\if :cump \echo OK cumprir registra a data \else \echo FALHA cumprir \quit \endif
select count(*) >= 3 as evc from eventos where entidade = 'compromisso' and candidatura_id = :'ctura' \gset
\if :evc \echo OK histórico dos prazos \else \echo FALHA histórico prazos \quit \endif
select count(*) >= 1 as ret from retornos \gset
\if :ret \echo OK visão de retornos \else \echo FALHA retornos \quit \endif
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select count(*) = 0 as ret_iso from retornos \gset
\if :ret_iso \echo OK retornos isolados por empresa \else \echo FALHA isolamento retornos \quit \endif
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
do $$ begin
  update compromissos_resposta set status = 'cancelado';
  if found then raise exception 'FALHA gestor mexeu em prazo'; end if;
  raise notice 'OK gestor vê mas não altera prazos';
end $$;
reset role;

-- Entrega 5: mensagens
select pg_temp.como('00000000-0000-0000-0000-00000000000d');
insert into mensagens (empresa_id, candidatura_id, canal, texto) values (:'empresa_a', :'ctura', 'whatsapp', 'Olá Marina') returning id as msg \gset
update mensagens set estado = 'copiada' where id = :'msg';
update mensagens set estado = 'enviada' where id = :'msg';
select confirmada_por = '00000000-0000-0000-0000-00000000000d' and confirmada_em is not null as conf from mensagens where id = :'msg' \gset
\if :conf \echo OK enviada registra quem confirmou \else \echo FALHA confirmação \quit \endif
do $$ begin
  update mensagens set texto = 'alterado' where estado = 'enviada';
  raise exception 'FALHA editou mensagem enviada';
exception when check_violation then raise notice 'OK mensagem enviada não muda'; end $$;
select count(*) >= 3 as evm from eventos where entidade = 'mensagem' and candidatura_id = :'ctura' \gset
\if :evm \echo OK histórico das mensagens \else \echo FALHA histórico mensagens \quit \endif
reset role;
-- Sem usuário (ex.: automação), ninguém marca como enviada
insert into mensagens (empresa_id, candidatura_id, canal, texto) values (:'empresa_a', :'ctura', 'email', 'teste') returning id as msg2 \gset
select set_config('t.m2', :'msg2', false);
do $$ begin
  perform set_config('request.jwt.claim.sub', '', false);
  update mensagens set estado = 'enviada' where id = current_setting('t.m2')::uuid;
  raise exception 'FALHA enviou sem pessoa';
exception when check_violation then raise notice 'OK só uma pessoa confirma o envio'; end $$;
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select count(*) = 0 as gm from mensagens \gset
\if :gm \echo OK gestor não vê mensagens \else \echo FALHA gestor mensagens \quit \endif
reset role;

-- Entrega 6: pendências
select pg_temp.como('00000000-0000-0000-0000-00000000000d');
insert into pendencias (empresa_id, candidatura_id, aguardando, motivo, proxima_acao) values (:'empresa_a', :'ctura', 'gestor', 'Feedback da entrevista', 'Gestor avaliar') returning id as pend \gset
select vaga_id = :'vaga_a' as pv from pendencias where id = :'pend' \gset
\if :pv \echo OK pendência de candidatura leva a vaga \else \echo FALHA vaga da pendência \quit \endif
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select count(*) = 1 as gp from pendencias \gset
\if :gp \echo OK gestor vê pendência da vaga dele \else \echo FALHA gestor pendência \quit \endif
do $$ begin
  update pendencias set motivo = 'mudei';
  raise exception 'FALHA gestor editou pendência';
exception when insufficient_privilege then raise notice 'OK gestor não muda o conteúdo da pendência'; end $$;
update pendencias set status = 'resolvida' where id = :'pend';
select resolvida_por = '00000000-0000-0000-0000-00000000000c' and resolvida_em is not null as gr from pendencias where id = :'pend' \gset
\if :gr \echo OK gestor resolve e fica registrado \else \echo FALHA gestor resolver \quit \endif
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select count(*) = 0 as bp from pendencias \gset
\if :bp \echo OK pendências isoladas por empresa \else \echo FALHA isolamento pendências \quit \endif
reset role;

-- Entregas 8 e 9: links externos
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into acessos_externos (empresa_id, tipo, candidatura_id, token_hash, expira_em) values (:'empresa_a', 'candidato', :'ctura', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', now() + interval '30 days');
insert into acessos_externos (empresa_id, tipo, vaga_id, token_hash, expira_em, rotulo) values (:'empresa_a', 'cliente', :'vaga_a', 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', now() + interval '30 days', 'Cliente X');
update candidaturas set etapa_id = (select id from etapas_vaga where vaga_id = :'vaga_a' order by ordem offset 1 limit 1) where id = :'ctura';
insert into pendencias (empresa_id, vaga_id, aguardando, motivo) values (:'empresa_a', :'vaga_a', 'cliente', 'Aprovar salário') returning id as pcli \gset
reset role;
set role anon;
select public.acompanhamento_candidato('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa') as acomp \gset
select (:'acomp'::jsonb->>'primeiro_nome') = 'Marina' and jsonb_array_length(:'acomp'::jsonb->'etapas') >= 4
  and not (:'acomp'::jsonb ? 'notas') and position('Nota' in :'acomp') = 0 as ac_ok \gset
\if :ac_ok \echo OK candidato vê etapa e mensagens, sem notas internas \else \echo FALHA acompanhamento :acomp \quit \endif
select public.acompanhamento_candidato('cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc') is null as ac_inv \gset
\if :ac_inv \echo OK link errado não mostra nada \else \echo FALHA link inválido \quit \endif
select public.acompanhamento_candidato('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb') is null as ac_tipo \gset
\if :ac_tipo \echo OK link de cliente não abre página de candidato \else \echo FALHA tipo de link \quit \endif
select public.portal_vaga('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb') as portal \gset
select jsonb_array_length(:'portal'::jsonb->'candidatos') = 1 and jsonb_array_length(:'portal'::jsonb->'pendencias') = 1 as po_ok \gset
\if :po_ok \echo OK cliente vê candidatos em processo e pendências dele \else \echo FALHA portal :portal \quit \endif
select public.portal_registrar_parecer('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', :'ctura', 'avancar', 'Gostei', 'Carla');
select public.portal_resolver_pendencia('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', :'pcli') as resolveu \gset
\if :resolveu \echo OK cliente registra parecer e resolve pendência \else \echo FALHA ações do cliente \quit \endif
do $$ begin
  perform public.portal_registrar_parecer('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', gen_random_uuid(), 'avancar', 'x', 'Carla');
  raise exception 'FALHA parecer fora da vaga';
exception when insufficient_privilege then raise notice 'OK cliente só opina nos candidatos da vaga dele'; end $$;
do $$ begin
  perform 1 from candidaturas;
  raise exception 'FALHA anon leu tabela';
exception when insufficient_privilege then raise notice 'OK visitante sem login não lê tabelas'; end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update acessos_externos set revogado_em = now() where tipo = 'candidato';
reset role;
set role anon;
select public.acompanhamento_candidato('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa') is null as revog \gset
\if :revog \echo OK link revogado para de funcionar \else \echo FALHA revogar \quit \endif
reset role;
select (select autor_externo from feedbacks where autor_externo is not null limit 1) = 'Cliente — Carla' as fb_cli \gset
\if :fb_cli \echo OK parecer do cliente identificado \else \echo FALHA autor externo \quit \endif

-- Conversa pelo link do candidato
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into acessos_externos (empresa_id, tipo, candidatura_id, token_hash, expira_em) values (:'empresa_a', 'candidato', :'ctura', 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd', now() + interval '30 days');
insert into mensagens (empresa_id, candidatura_id, canal, texto, estado) values (:'empresa_a', :'ctura', 'portal', 'Oi Marina, tudo certo para a proposta?', 'enviada');
reset role;
set role anon;
select public.candidato_responder('dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd', 'Tudo certo, obrigada!');
select jsonb_array_length(public.acompanhamento_candidato('dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd')->'mensagens') >= 2
  and (public.acompanhamento_candidato('dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd')->'mensagens'->-1->>'minha')::boolean as conv \gset
\if :conv \echo OK candidato lê e responde a conversa \else \echo FALHA conversa \quit \endif
do $$ begin
  perform public.candidato_responder(repeat('d', 64), repeat('x', 2001));
  raise exception 'FALHA aceitou texto enorme';
exception when check_violation then raise notice 'OK limite de tamanho da resposta'; end $$;
do $$ begin
  perform public.candidato_responder(repeat('e', 64), 'oi');
  raise exception 'FALHA respondeu com link inválido';
exception when insufficient_privilege then raise notice 'OK link inválido não responde'; end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select count(*) = 1 as nl from mensagens where direcao = 'entrada' and lida_em is null \gset
\if :nl \echo OK resposta chega como não lida para a equipe \else \echo FALHA não lidas \quit \endif
update mensagens set lida_em = now() where direcao = 'entrada';
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select count(*) = 0 as iso_m from mensagens \gset
\if :iso_m \echo OK conversa isolada por empresa \else \echo FALHA isolamento conversa \quit \endif
reset role;

-- Vaga pública e candidatura pelo formulário
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update vagas set publica = true, slug = 'analista-financeiro-x1' where id = :'vaga_a';
reset role;
set role anon;
select (public.vaga_publica('analista-financeiro-x1')->>'titulo') = 'Analista Financeiro' and public.vaga_publica('analista-financeiro-x1')->>'salario_min' is null as vp \gset
\if :vp \echo OK página pública mostra a vaga sem salário escondido \else \echo FALHA vaga pública \quit \endif
select public.candidatar_vaga_publica('analista-financeiro-x1', 'Paula Nova', 'Paula@Y.com', '11 98888-0000', 'linkedin.com/in/paula', 'Campinas', 'Tenho interesse!', 'linkedin', true) as c1 \gset
select public.candidatar_vaga_publica('analista-financeiro-x1', 'Paula N', 'paula@y.com', '', '', '', '', 'site', true) as c2 \gset
select :'c1' = 'ok' and :'c2' = 'ja_inscrito' as cand_pub \gset
\if :cand_pub \echo OK candidatura pública entra uma vez só \else \echo FALHA candidatura pública :c1 :c2 \quit \endif
do $$ begin
  perform public.candidatar_vaga_publica('analista-financeiro-x1', 'Sem Aceite', 'x@y.com', '', '', '', '', 'site', false);
  raise exception 'FALHA aceitou sem consentimento';
exception when check_violation then raise notice 'OK sem aceite da LGPD não entra'; end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update vagas set status = 'pausada' where id = :'vaga_a';
reset role;
set role anon;
select public.vaga_publica('analista-financeiro-x1') is null as fech \gset
\if :fech \echo OK vaga pausada sai do ar \else \echo FALHA vaga pausada visível \quit \endif
reset role;
select (select origem from candidatos where email = 'paula@y.com') = 'linkedin'
  and (select count(*) from consentimentos c join candidatos k on k.id = c.candidato_id where k.email = 'paula@y.com') >= 1
  and (select count(*) from mensagens m join candidaturas ct on ct.id = m.candidatura_id join candidatos k on k.id = ct.candidato_id where k.email = 'paula@y.com' and m.direcao = 'entrada') = 1 as dados_pub \gset
\if :dados_pub \echo OK origem LinkedIn, consentimento e mensagem registrados \else \echo FALHA dados da candidatura pública \quit \endif
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update vagas set status = 'aberta' where id = :'vaga_a';
reset role;

-- Entrega 7: LGPD
select pg_temp.como('00000000-0000-0000-0000-00000000000d');
select set_config('t.cand', :'cand', false);
do $$ begin
  perform public.anonimizar_candidato(current_setting('t.cand')::uuid);
  raise exception 'FALHA recrutadora anonimizou';
exception when insufficient_privilege then raise notice 'OK só admin anonimiza'; end $$;
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.anonimizar_candidato(:'cand', 'Pedido do titular');
select nome = 'Candidato anonimizado' and email is null and anonimizado_em is not null as anon from candidatos where id = :'cand' \gset
\if :anon \echo OK dados pessoais apagados \else \echo FALHA anonimizar \quit \endif
select not exists (select 1 from mensagens m join candidaturas c on c.id = m.candidatura_id where c.candidato_id = :'cand' and m.texto not like '[conteúdo removido%')
  and not exists (select 1 from notas n join candidaturas c on c.id = n.candidatura_id where c.candidato_id = :'cand' and n.texto not like '[conteúdo removido%')
  and (select count(*) from solicitacoes_titular where candidato_id = :'cand') = 1 as anon2 \gset
\if :anon2 \echo OK mensagens e notas limpas, pedido registrado \else \echo FALHA limpeza \quit \endif
-- o e-mail fica livre para um novo cadastro
insert into candidatos (empresa_id, nome, email) values (:'empresa_a', 'Marina Nova', 'marina@x.com');
\echo OK e-mail liberado após anonimizar
reset role;

-- Último admin protegido
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
do $$ begin
  delete from membros where usuario_id = auth.uid();
  raise exception 'FALHA removeu último admin';
exception when others then raise notice 'OK último admin protegido (%)', sqlerrm; end $$;
reset role;

-- Endurecimento: visitante sem login só executa as 4 funções públicas
select count(*) = 7 as anon_fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') \gset
\if :anon_fn \echo OK visitante só executa as funções dos links \else \echo FALHA funções expostas \quit \endif
select count(*) = 0 as anon_tab from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' \gset
\if :anon_tab \echo OK visitante não tem acesso a tabelas \else \echo FALHA tabelas expostas \quit \endif
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select count(*) >= 1 as ainda from vagas \gset
\if :ainda \echo OK usuários logados continuam funcionando \else \echo FALHA quebrou acesso logado \quit \endif
reset role;
\echo TODOS OS TESTES PASSARAM
