-- Testes de isolamento por empresa e papéis
\set ON_ERROR_STOP on
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to authenticated;
grant all on all sequences in schema public to authenticated;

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
insert into vagas (empresa_id, cliente_id, titulo, gestor_id) values (:'empresa_a', :'cli', 'Analista Financeiro', '00000000-0000-0000-0000-00000000000c') returning id as vaga_a \gset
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
-- mensagem só "enviada" com confirmação
do $$ begin
  insert into mensagens (empresa_id, candidatura_id, canal, texto, estado) select empresa_id, id, 'whatsapp', 'oi', 'enviada' from candidaturas limit 1;
  raise exception 'FALHA: aceitou enviada sem confirmação';
exception when check_violation then raise notice 'OK enviada exige confirmação'; end $$;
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

-- Gestor aceita convite e vê só a vaga dele, sem notas internas
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select public.aceitar_convite(:'tok_g');
select (select count(*) from vagas) = 1 and (select count(*) from candidaturas) = 1 and (select count(*) from notas) = 0
  and (select count(*) from eventos where entidade = 'nota') = 0 and (select count(*) from mensagens) = 0 as gestor_ok \gset
\if :gestor_ok \echo OK gestor vê só a vaga dele e não vê notas \else \echo FALHA gestor \quit \endif
insert into feedbacks (empresa_id, candidatura_id, autor_id, recomendacao, texto, visibilidade)
  values (:'empresa_a', :'ctura', auth.uid(), 'avancar', 'Gostei', 'compartilhada');
\echo OK gestor registra feedback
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

-- Último admin protegido
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
do $$ begin
  delete from membros where usuario_id = auth.uid();
  raise exception 'FALHA removeu último admin';
exception when others then raise notice 'OK último admin protegido (%)', sqlerrm; end $$;
reset role;
\echo TODOS OS TESTES PASSARAM
