-- Conversa privada recrutador ↔ candidato pelo link de acompanhamento.
-- Recrutador escreve pelo Retorno (canal "portal"); o candidato lê e responde na página dele.

alter table public.mensagens add column if not exists direcao text not null default 'saida' check (direcao in ('saida','entrada'));
alter table public.mensagens add column if not exists lida_em timestamptz;
create index if not exists mensagens_nao_lidas_idx on public.mensagens (empresa_id, criado_em desc) where direcao = 'entrada' and lida_em is null;

-- Canal "portal" e regra de confirmação: mensagens recebidas do candidato não têm confirmação da equipe.
do $$
declare c record;
begin
  for c in select conname from pg_constraint where conrelid = 'public.mensagens'::regclass and contype = 'c'
           and (pg_get_constraintdef(oid) like '%canal%' or pg_get_constraintdef(oid) like '%confirmada_por%') loop
    execute format('alter table public.mensagens drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.mensagens
  add constraint mensagens_canal_ok check (canal in ('whatsapp','email','telefone','linkedin','pessoalmente','outro','portal')),
  add constraint mensagens_confirmacao_ok check (estado <> 'enviada' or direcao = 'entrada' or (confirmada_por is not null and confirmada_em is not null)),
  add constraint mensagens_entrada_ok check (direcao = 'saida' or (canal = 'portal' and estado = 'enviada'));

-- Segredo do link guardado cifrado (só o servidor do Retorno decifra, para montar o aviso pelo WhatsApp).
alter table public.acessos_externos add column if not exists token_cifrado text;

-- Regras de estado: mensagens recebidas não passam pela confirmação humana da equipe.
create or replace function public.regras_mensagem()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.direcao = 'entrada' then return new; end if;
    new.criado_por := coalesce(new.criado_por, auth.uid());
    if new.estado = 'enviada' then
      new.confirmada_por := auth.uid(); new.confirmada_em := now();
    end if;
    return new;
  end if;
  if coalesce(current_setting('retorno.anonimizando', true), '') = '1' then return new; end if;
  if old.estado in ('enviada', 'descartada') and (new.estado <> old.estado or new.texto <> old.texto or new.canal <> old.canal or new.direcao <> old.direcao) then
    raise exception 'mensagem_finalizada' using errcode = 'check_violation';
  end if;
  if new.estado = 'enviada' and old.estado <> 'enviada' then
    if auth.uid() is null then raise exception 'confirmacao_humana' using errcode = 'check_violation'; end if;
    new.confirmada_por := auth.uid(); new.confirmada_em := now();
  end if;
  return new;
end $$;

create or replace function public.hist_mensagens()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.direcao = 'entrada' then
    perform public.registrar_evento(new.empresa_id, new.candidatura_id, null, 'mensagem', new.id, 'mensagem_recebida', jsonb_build_object('canal', 'portal'));
  elsif new.estado is distinct from (case when tg_op = 'UPDATE' then old.estado else null end) then
    perform public.registrar_evento(new.empresa_id, new.candidatura_id, null, 'mensagem', new.id, 'mensagem_' || new.estado,
      jsonb_build_object('canal', new.canal));
  end if;
  return new;
end $$;

-- Página do candidato: agora traz a conversa completa (enviadas pela equipe + respostas dele), em ordem.
create or replace function public.acompanhamento_candidato(p_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.acessos_externos; c record; r jsonb;
begin
  a := public.acesso_por_hash(p_hash, 'candidato');
  if a.id is null then return null; end if;
  select ct.id, ct.status, ct.etapa_id, ct.vaga_id, cand.nome, cand.anonimizado_em, v.titulo, v.status as vaga_status,
         e.nome as empresa, cl.nome as cliente
    into c
    from public.candidaturas ct
    join public.candidatos cand on cand.id = ct.candidato_id
    join public.vagas v on v.id = ct.vaga_id
    join public.empresas e on e.id = ct.empresa_id
    left join public.clientes cl on cl.id = v.cliente_id
    where ct.id = a.candidatura_id;
  if c.id is null or c.anonimizado_em is not null then return null; end if;
  select jsonb_build_object(
    'primeiro_nome', split_part(c.nome, ' ', 1),
    'vaga', c.titulo,
    'empresa', c.empresa,
    'cliente', c.cliente,
    'status', c.status,
    'vaga_encerrada', c.vaga_status in ('encerrada','arquivada'),
    'pode_responder', c.anonimizado_em is null and c.vaga_status not in ('arquivada'),
    'etapas', coalesce((select jsonb_agg(jsonb_build_object('nome', ev.nome, 'atual', ev.id = c.etapa_id) order by ev.ordem)
                        from public.etapas_vaga ev where ev.vaga_id = c.vaga_id and ev.tipo = 'ativo'), '[]'::jsonb),
    'proximo_retorno', (select cr.prometido_para from public.compromissos_resposta cr
                        where cr.candidatura_id = c.id and cr.status = 'aberto' and cr.comunicado_em is not null limit 1),
    'mensagens', coalesce((select jsonb_agg(jsonb_build_object(
                              'texto', m.texto, 'em', coalesce(m.confirmada_em, m.criado_em), 'canal', m.canal, 'minha', m.direcao = 'entrada',
                              'autor', case when m.direcao = 'saida' then split_part(coalesce((select p.nome from public.perfis p where p.id = m.confirmada_por), ''), ' ', 1) end)
                            order by coalesce(m.confirmada_em, m.criado_em))
                           from public.mensagens m where m.candidatura_id = c.id and m.estado = 'enviada'), '[]'::jsonb)
  ) into r;
  return r;
end $$;

-- Candidato responde pela página dele. Limites contra abuso: tamanho e quantidade por hora.
create or replace function public.candidato_responder(p_hash text, p_texto text)
returns boolean language plpgsql security definer set search_path = public as $$
declare a public.acessos_externos; v_emp uuid; v_status text;
begin
  a := public.acesso_por_hash(p_hash, 'candidato');
  if a.id is null then raise exception 'link_invalido' using errcode = 'insufficient_privilege'; end if;
  if coalesce(trim(p_texto), '') = '' or length(p_texto) > 2000 then raise exception 'texto_invalido' using errcode = 'check_violation'; end if;
  select ct.empresa_id, v.status into v_emp, v_status from public.candidaturas ct join public.vagas v on v.id = ct.vaga_id where ct.id = a.candidatura_id;
  if v_status = 'arquivada' then raise exception 'conversa_encerrada' using errcode = 'check_violation'; end if;
  if (select count(*) from public.mensagens where candidatura_id = a.candidatura_id and direcao = 'entrada' and criado_em > now() - interval '1 hour') >= 15 then
    raise exception 'muitas_mensagens' using errcode = 'check_violation';
  end if;
  insert into public.mensagens (empresa_id, candidatura_id, canal, texto, estado, direcao)
  values (v_emp, a.candidatura_id, 'portal', trim(p_texto), 'enviada', 'entrada');
  return true;
end $$;

revoke all on function public.candidato_responder(text, text) from public;
grant execute on function public.candidato_responder(text, text) to anon, authenticated;
revoke execute on function public.regras_mensagem() from anon, public;
revoke execute on function public.hist_mensagens() from anon, public;
