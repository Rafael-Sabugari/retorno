-- Entregas 8 e 9: links sem login para o candidato acompanhar o processo e para o cliente acompanhar a vaga.
-- O link carrega um segredo aleatório; o banco guarda só o hash (SHA-256) dele.
-- Páginas públicas só leem pelas funções abaixo, que devolvem apenas o permitido.

create index if not exists acessos_candidatura_idx on public.acessos_externos (candidatura_id) where revogado_em is null;
create index if not exists acessos_vaga_idx on public.acessos_externos (vaga_id) where revogado_em is null;

alter table public.feedbacks add column if not exists autor_externo text;
alter table public.feedbacks add constraint feedbacks_autor_externo_ok check (coalesce(length(autor_externo),0) <= 120) not valid;

-- Acesso válido (não revogado, não expirado) para um hash e tipo.
create or replace function public.acesso_por_hash(p_hash text, p_tipo text)
returns public.acessos_externos language plpgsql security definer set search_path = public as $$
declare a public.acessos_externos;
begin
  if p_hash is null or length(p_hash) <> 64 then return null; end if;
  select * into a from public.acessos_externos
    where token_hash = p_hash and tipo = p_tipo and revogado_em is null and expira_em > now();
  if a.id is not null then
    update public.acessos_externos set ultimo_acesso_em = now() where id = a.id;
  end if;
  return a;
end $$;

-- Página do candidato: etapa, situação, próximo retorno e mensagens que já recebeu. Nada interno.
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
    'etapas', coalesce((select jsonb_agg(jsonb_build_object('nome', ev.nome, 'atual', ev.id = c.etapa_id) order by ev.ordem)
                        from public.etapas_vaga ev where ev.vaga_id = c.vaga_id and ev.tipo = 'ativo'), '[]'::jsonb),
    'proximo_retorno', (select cr.prometido_para from public.compromissos_resposta cr
                        where cr.candidatura_id = c.id and cr.status = 'aberto' and cr.comunicado_em is not null limit 1),
    'mensagens', coalesce((select jsonb_agg(jsonb_build_object('texto', m.texto, 'em', m.confirmada_em, 'canal', m.canal) order by m.confirmada_em desc)
                           from public.mensagens m where m.candidatura_id = c.id and m.estado = 'enviada'), '[]'::jsonb)
  ) into r;
  return r;
end $$;

-- Portal do cliente para uma vaga: andamento, candidatos em processo (nome, etapa, cidade) e pendências que aguardam o cliente.
create or replace function public.portal_vaga(p_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.acessos_externos; v record;
begin
  a := public.acesso_por_hash(p_hash, 'cliente');
  if a.id is null then return null; end if;
  select vg.id, vg.titulo, vg.status, vg.localizacao, vg.modelo_trabalho, vg.criterios, vg.aberta_em, e.nome as empresa, cl.nome as cliente
    into v from public.vagas vg join public.empresas e on e.id = vg.empresa_id left join public.clientes cl on cl.id = vg.cliente_id
    where vg.id = a.vaga_id;
  if v.id is null then return null; end if;
  return jsonb_build_object(
    'rotulo', a.rotulo,
    'vaga', jsonb_build_object('titulo', v.titulo, 'status', v.status, 'localizacao', v.localizacao, 'modelo', v.modelo_trabalho,
                               'criterios', v.criterios, 'aberta_em', v.aberta_em, 'empresa', v.empresa, 'cliente', v.cliente),
    'etapas', coalesce((select jsonb_agg(jsonb_build_object('id', ev.id, 'nome', ev.nome, 'tipo', ev.tipo,
                         'qtd', (select count(*) from public.candidaturas ct where ct.etapa_id = ev.id)) order by ev.ordem)
                        from public.etapas_vaga ev where ev.vaga_id = v.id), '[]'::jsonb),
    'candidatos', coalesce((select jsonb_agg(jsonb_build_object(
                         'id', ct.id, 'nome', cand.nome, 'cidade', cand.cidade, 'etapa', ev.nome, 'status', ct.status, 'desde', ct.etapa_desde,
                         'pareceres', coalesce((select jsonb_agg(jsonb_build_object('recomendacao', f.recomendacao, 'texto', f.texto, 'autor', f.autor_externo, 'em', f.criado_em) order by f.criado_em desc)
                                                from public.feedbacks f where f.candidatura_id = ct.id and f.autor_externo is not null), '[]'::jsonb))
                         order by ev.ordem desc, ct.etapa_desde)
                        from public.candidaturas ct
                        join public.candidatos cand on cand.id = ct.candidato_id
                        left join public.etapas_vaga ev on ev.id = ct.etapa_id
                        where ct.vaga_id = v.id and ct.status in ('ativa','contratada') and cand.anonimizado_em is null
                          and ev.ordem > 1), '[]'::jsonb),
    'pendencias', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'motivo', p.motivo, 'proxima_acao', p.proxima_acao, 'prazo', p.prazo, 'criado_em', p.criado_em) order by p.criado_em)
                            from public.pendencias p where p.vaga_id = v.id and p.status = 'aberta' and p.aguardando = 'cliente'), '[]'::jsonb)
  );
end $$;

-- Cliente registra parecer sobre um candidato da vaga do link.
create or replace function public.portal_registrar_parecer(p_hash text, p_candidatura uuid, p_recomendacao text, p_texto text, p_nome text)
returns boolean language plpgsql security definer set search_path = public as $$
declare a public.acessos_externos; v_emp uuid;
begin
  a := public.acesso_por_hash(p_hash, 'cliente');
  if a.id is null then raise exception 'link_invalido' using errcode = 'insufficient_privilege'; end if;
  select empresa_id into v_emp from public.candidaturas where id = p_candidatura and vaga_id = a.vaga_id and status in ('ativa','contratada');
  if v_emp is null then raise exception 'candidato_fora_da_vaga' using errcode = 'insufficient_privilege'; end if;
  if p_recomendacao not in ('avancar','seguir_avaliando','nao_avancar') then raise exception 'recomendacao_invalida' using errcode = 'check_violation'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'nome_obrigatorio' using errcode = 'check_violation'; end if;
  if (select count(*) from public.feedbacks f join public.candidaturas ct on ct.id = f.candidatura_id
      where ct.vaga_id = a.vaga_id and f.autor_externo is not null and f.criado_em > now() - interval '1 hour') >= 40 then
    raise exception 'muitos_pareceres' using errcode = 'check_violation';
  end if;
  insert into public.feedbacks (empresa_id, candidatura_id, recomendacao, texto, visibilidade, autor_externo)
  values (v_emp, p_candidatura, p_recomendacao, left(coalesce(p_texto, ''), 3000), 'compartilhada', left('Cliente — ' || trim(p_nome), 120));
  return true;
end $$;

-- Cliente marca como resolvida uma pendência que aguardava por ele.
create or replace function public.portal_resolver_pendencia(p_hash text, p_pendencia uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare a public.acessos_externos;
begin
  a := public.acesso_por_hash(p_hash, 'cliente');
  if a.id is null then raise exception 'link_invalido' using errcode = 'insufficient_privilege'; end if;
  update public.pendencias set status = 'resolvida'
    where id = p_pendencia and vaga_id = a.vaga_id and aguardando = 'cliente' and status = 'aberta';
  return found;
end $$;

revoke all on function public.acesso_por_hash(text, text) from public, anon, authenticated;
revoke all on function public.acompanhamento_candidato(text) from public;
revoke all on function public.portal_vaga(text) from public;
revoke all on function public.portal_registrar_parecer(text, uuid, text, text, text) from public;
revoke all on function public.portal_resolver_pendencia(text, uuid) from public;
grant execute on function public.acompanhamento_candidato(text) to anon, authenticated;
grant execute on function public.portal_vaga(text) to anon, authenticated;
grant execute on function public.portal_registrar_parecer(text, uuid, text, text, text) to anon, authenticated;
grant execute on function public.portal_resolver_pendencia(text, uuid) to anon, authenticated;
