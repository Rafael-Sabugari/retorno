-- Entrega 3: candidatos, candidaturas e importação

-- Um e-mail por candidato em cada empresa (ignorando maiúsculas); anonimizados não contam.
create unique index if not exists candidatos_email_unico on public.candidatos (empresa_id, lower(email))
  where email is not null and anonimizado_em is null;
create index if not exists candidatos_nome_idx on public.candidatos (empresa_id, lower(nome));
create index if not exists candidaturas_vaga_idx on public.candidaturas (vaga_id, etapa_id);
create index if not exists candidaturas_candidato_idx on public.candidaturas (candidato_id);

alter table public.candidatos
  add constraint candidatos_email_ok check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$') not valid,
  add constraint candidatos_campos_ok check (coalesce(length(telefone),0) <= 40 and coalesce(length(linkedin),0) <= 300 and coalesce(length(cidade),0) <= 120) not valid;
alter table public.candidaturas
  add constraint candidaturas_motivo_ok check (coalesce(length(motivo_saida),0) <= 500) not valid;

-- Ao mudar de etapa, o status acompanha o tipo da etapa (contratação/encerramento/ativa).
-- Histórico registra etapa e status, mesmo quando mudam juntos.
create or replace function public.hist_candidaturas()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_tipo text;
begin
  if tg_op = 'INSERT' then
    perform public.registrar_evento(new.empresa_id, new.id, new.vaga_id, 'candidatura', new.id, 'criada',
      jsonb_build_object('etapa_id', new.etapa_id, 'etapa_nome', (select nome from public.etapas_vaga where id = new.etapa_id)));
    return new;
  end if;
  if new.etapa_id is distinct from old.etapa_id then
    new.etapa_desde := now();
    select tipo into v_tipo from public.etapas_vaga where id = new.etapa_id;
    new.status := case v_tipo
      when 'contratado' then 'contratada'
      when 'reprovado' then case when new.status = 'desistiu' then 'desistiu' else 'reprovada' end
      else 'ativa' end;
    if new.status = 'ativa' then new.motivo_saida := null; end if;
    perform public.registrar_evento(new.empresa_id, new.id, new.vaga_id, 'candidatura', new.id, 'etapa_alterada',
      jsonb_build_object('de', old.etapa_id, 'para', new.etapa_id,
        'de_nome', (select nome from public.etapas_vaga where id = old.etapa_id),
        'para_nome', (select nome from public.etapas_vaga where id = new.etapa_id)));
  end if;
  if new.status is distinct from old.status then
    perform public.registrar_evento(new.empresa_id, new.id, new.vaga_id, 'candidatura', new.id, 'status_alterado',
      jsonb_build_object('de', old.status, 'para', new.status, 'motivo', new.motivo_saida));
  end if;
  return new;
end $$;

-- Etapa precisa ser da mesma vaga (a FK composta já garante) — nada a fazer aqui.

-- Importação em lote: roda com as permissões de quem chama (RLS vale normalmente).
-- p_linhas: [{nome, email, telefone, linkedin, cidade}]
create or replace function public.importar_candidatos(p_vaga uuid, p_linhas jsonb, p_base_legal text default 'consentimento', p_origem text default 'importacao')
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  v_empresa uuid;
  l jsonb;
  v_cand uuid;
  v_email text;
  v_criados int := 0; v_existentes int := 0; v_vinculados int := 0; v_ja_na_vaga int := 0; v_invalidos int := 0;
begin
  select empresa_id into v_empresa from public.vagas where id = p_vaga;
  if v_empresa is null or not public.e_equipe(v_empresa) then
    raise exception 'sem_permissao' using errcode = 'insufficient_privilege';
  end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 500 then
    raise exception 'lote_invalido' using errcode = 'check_violation';
  end if;
  for l in select * from jsonb_array_elements(p_linhas) loop
    if coalesce(trim(l->>'nome'), '') = '' or length(trim(l->>'nome')) > 160 then
      v_invalidos := v_invalidos + 1; continue;
    end if;
    v_email := nullif(lower(trim(coalesce(l->>'email', ''))), '');
    if v_email is not null and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      v_invalidos := v_invalidos + 1; continue;
    end if;
    v_cand := null;
    if v_email is not null then
      select id into v_cand from public.candidatos
        where empresa_id = v_empresa and lower(email) = v_email and anonimizado_em is null;
    end if;
    if v_cand is null then
      insert into public.candidatos (empresa_id, nome, email, telefone, linkedin, cidade, origem, criado_por)
      values (v_empresa, trim(l->>'nome'), v_email,
        nullif(left(trim(coalesce(l->>'telefone','')), 40), ''), nullif(left(trim(coalesce(l->>'linkedin','')), 300), ''),
        nullif(left(trim(coalesce(l->>'cidade','')), 120), ''), left(p_origem, 40), auth.uid())
      returning id into v_cand;
      insert into public.consentimentos (empresa_id, candidato_id, base_legal) values (v_empresa, v_cand, p_base_legal);
      v_criados := v_criados + 1;
    else
      v_existentes := v_existentes + 1;
    end if;
    insert into public.candidaturas (empresa_id, vaga_id, candidato_id) values (v_empresa, p_vaga, v_cand)
      on conflict (vaga_id, candidato_id) do nothing;
    if found then v_vinculados := v_vinculados + 1; else v_ja_na_vaga := v_ja_na_vaga + 1; end if;
  end loop;
  return jsonb_build_object('criados', v_criados, 'existentes', v_existentes, 'vinculados', v_vinculados,
    'ja_na_vaga', v_ja_na_vaga, 'invalidos', v_invalidos);
end $$;

revoke all on function public.importar_candidatos(uuid, jsonb, text, text) from public, anon;
grant execute on function public.importar_candidatos(uuid, jsonb, text, text) to authenticated;
