-- Página pública da vaga (divulgação no LinkedIn e onde mais quiser) com formulário de candidatura.

alter table public.vagas add column if not exists publica boolean not null default false;
alter table public.vagas add column if not exists slug text unique;
alter table public.vagas add column if not exists mostrar_salario boolean not null default false;
alter table public.vagas add column if not exists mostrar_cliente boolean not null default false;
alter table public.vagas add constraint vagas_slug_ok check (slug is null or slug ~ '^[a-z0-9-]{6,80}$') not valid;

-- Dados públicos de uma vaga publicada e aberta. Nada interno.
create or replace function public.vaga_publica(p_slug text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v record;
begin
  select vg.id, vg.titulo, vg.descricao, vg.criterios, vg.localizacao, vg.modelo_trabalho, vg.salario_min, vg.salario_max,
         vg.mostrar_salario, vg.mostrar_cliente, vg.aberta_em, e.nome as empresa, cl.nome as cliente
    into v
    from public.vagas vg join public.empresas e on e.id = vg.empresa_id left join public.clientes cl on cl.id = vg.cliente_id
    where vg.slug = p_slug and vg.publica and vg.status = 'aberta';
  if v.id is null then return null; end if;
  return jsonb_build_object(
    'titulo', v.titulo, 'descricao', v.descricao, 'requisitos', v.criterios, 'localizacao', v.localizacao, 'modelo', v.modelo_trabalho,
    'salario_min', case when v.mostrar_salario then v.salario_min end, 'salario_max', case when v.mostrar_salario then v.salario_max end,
    'empresa', v.empresa, 'cliente', case when v.mostrar_cliente then v.cliente end, 'aberta_em', v.aberta_em);
end $$;

-- Candidatura pelo formulário público. Reaproveita o cadastro pelo e-mail, registra o consentimento (LGPD)
-- e coloca a pessoa na primeira etapa. A resposta não revela se o e-mail já existia.
create or replace function public.candidatar_vaga_publica(
  p_slug text, p_nome text, p_email text, p_telefone text, p_linkedin text, p_cidade text, p_mensagem text, p_origem text, p_consentimento boolean)
returns text language plpgsql security definer set search_path = public as $$
declare v record; v_cand uuid; v_ct uuid; v_email text := lower(trim(coalesce(p_email, '')));
begin
  if not coalesce(p_consentimento, false) then raise exception 'consentimento_obrigatorio' using errcode = 'check_violation'; end if;
  if length(trim(coalesce(p_nome, ''))) < 2 or length(p_nome) > 160 then raise exception 'nome_invalido' using errcode = 'check_violation'; end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then raise exception 'email_invalido' using errcode = 'check_violation'; end if;
  select id, empresa_id into v from public.vagas where slug = p_slug and publica and status = 'aberta';
  if v.id is null then raise exception 'vaga_indisponivel' using errcode = 'no_data_found'; end if;
  if (select count(*) from public.candidaturas where vaga_id = v.id and criado_em > now() - interval '1 hour') >= 300 then
    raise exception 'muitas_candidaturas' using errcode = 'check_violation';
  end if;

  select id into v_cand from public.candidatos where empresa_id = v.empresa_id and lower(email) = v_email and anonimizado_em is null;
  if v_cand is null then
    insert into public.candidatos (empresa_id, nome, email, telefone, linkedin, cidade, origem)
    values (v.empresa_id, trim(p_nome), v_email, nullif(left(trim(coalesce(p_telefone, '')), 40), ''),
            nullif(left(trim(coalesce(p_linkedin, '')), 300), ''), nullif(left(trim(coalesce(p_cidade, '')), 120), ''),
            case when p_origem in ('linkedin','site','indicacao') then p_origem else 'site' end)
    returning id into v_cand;
  end if;
  insert into public.consentimentos (empresa_id, candidato_id, base_legal, texto_versao)
  values (v.empresa_id, v_cand, 'consentimento', 'formulario-publico-v1');

  insert into public.candidaturas (empresa_id, vaga_id, candidato_id) values (v.empresa_id, v.id, v_cand)
    on conflict (vaga_id, candidato_id) do nothing returning id into v_ct;
  if v_ct is null then return 'ja_inscrito'; end if;
  if coalesce(trim(p_mensagem), '') <> '' then
    insert into public.mensagens (empresa_id, candidatura_id, canal, texto, estado, direcao)
    values (v.empresa_id, v_ct, 'portal', left(trim(p_mensagem), 2000), 'enviada', 'entrada');
  end if;
  return 'ok';
end $$;

revoke all on function public.vaga_publica(text) from public;
revoke all on function public.candidatar_vaga_publica(text, text, text, text, text, text, text, text, boolean) from public;
grant execute on function public.vaga_publica(text) to anon, authenticated;
grant execute on function public.candidatar_vaga_publica(text, text, text, text, text, text, text, text, boolean) to anon, authenticated;
