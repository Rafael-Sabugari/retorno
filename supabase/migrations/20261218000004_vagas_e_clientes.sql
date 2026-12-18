-- Entrega 2: clientes, vagas e etapas por vaga
-- Regras extras de integridade e histórico de vagas.

-- Nome de cliente único por empresa (sem diferenciar maiúsculas)
create unique index if not exists clientes_nome_unico on public.clientes (empresa_id, lower(trim(nome)));
create index if not exists vagas_empresa_status_idx on public.vagas (empresa_id, status, criado_em desc);
create index if not exists vagas_cliente_idx on public.vagas (cliente_id);
create index if not exists etapas_vaga_ordem_idx on public.etapas_vaga (vaga_id, ordem);

alter table public.etapas_vaga
  add constraint etapas_vaga_nome_ok check (length(trim(nome)) between 1 and 60) not valid,
  add constraint etapas_vaga_prazo_ok check (prazo_retorno_dias between 1 and 60) not valid;

-- Responsável e gestor precisam ser membros da mesma empresa, com o papel certo.
create or replace function public.validar_pessoas_vaga()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.responsavel_id is not null and not exists (
    select 1 from public.membros where empresa_id = new.empresa_id and usuario_id = new.responsavel_id and papel in ('admin','recrutador')) then
    raise exception 'responsavel_invalido' using errcode = 'check_violation';
  end if;
  if new.gestor_id is not null and not exists (
    select 1 from public.membros where empresa_id = new.empresa_id and usuario_id = new.gestor_id) then
    raise exception 'gestor_invalido' using errcode = 'check_violation';
  end if;
  if new.status = 'encerrada' and (tg_op = 'INSERT' or old.status <> 'encerrada') then
    new.encerrada_em := now();
  elsif new.status in ('aberta','pausada') then
    new.encerrada_em := null;
  end if;
  if tg_op = 'UPDATE' and old.status = 'rascunho' and new.status = 'aberta' then
    new.aberta_em := now();
  end if;
  return new;
end $$;

create trigger vagas_validar before insert or update on public.vagas
  for each row execute function public.validar_pessoas_vaga();

-- Histórico de vagas
create or replace function public.hist_vagas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.registrar_evento(new.empresa_id, null, new.id, 'vaga', new.id, 'criada', jsonb_build_object('titulo', new.titulo, 'status', new.status));
  else
    if new.status is distinct from old.status then
      perform public.registrar_evento(new.empresa_id, null, new.id, 'vaga', new.id, 'status_alterado', jsonb_build_object('de', old.status, 'para', new.status));
    end if;
    if (new.titulo, new.descricao, new.criterios, new.localizacao, new.modelo_trabalho, new.salario_min, new.salario_max,
        new.responsavel_id, new.gestor_id, new.gestor_nome, new.prioridade, new.cliente_id)
       is distinct from
       (old.titulo, old.descricao, old.criterios, old.localizacao, old.modelo_trabalho, old.salario_min, old.salario_max,
        old.responsavel_id, old.gestor_id, old.gestor_nome, old.prioridade, old.cliente_id) then
      perform public.registrar_evento(new.empresa_id, null, new.id, 'vaga', new.id, 'editada', '{}'::jsonb);
    end if;
  end if;
  return null;
end $$;

create trigger vagas_hist after insert or update on public.vagas
  for each row execute function public.hist_vagas();

-- Uma etapa com candidatos não pode ser removida (a FK já impede; aqui a mensagem fica clara).
create or replace function public.proteger_etapa_vaga()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.candidaturas where etapa_id = old.id) then
    raise exception 'etapa_com_candidatos' using errcode = 'foreign_key_violation';
  end if;
  return old;
end $$;

create trigger etapas_vaga_proteger before delete on public.etapas_vaga
  for each row execute function public.proteger_etapa_vaga();

-- Gestor lê os clientes das vagas em que é gestor (para ver o nome do cliente).
create policy clientes_gestor_ler on public.clientes for select using (
  exists (select 1 from public.vagas v where v.cliente_id = clientes.id and public.pode_ver_vaga(v.id)));

-- Gestor lê o histórico das vagas dele (eventos sem candidatura).
drop policy if exists eventos_ler on public.eventos;
create policy eventos_ler on public.eventos for select using (
  public.e_equipe(empresa_id)
  or (candidatura_id is not null and entidade <> 'nota' and public.pode_ver_candidatura(candidatura_id))
  or (candidatura_id is null and vaga_id is not null and entidade = 'vaga' and public.pode_ver_vaga(vaga_id)));

revoke all on function public.validar_pessoas_vaga() from public, anon, authenticated;
revoke all on function public.hist_vagas() from public, anon, authenticated;
revoke all on function public.proteger_etapa_vaga() from public, anon, authenticated;
