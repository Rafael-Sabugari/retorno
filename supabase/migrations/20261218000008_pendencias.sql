-- Entrega 6: pendências por responsável

alter table public.pendencias
  add constraint pendencias_proxima_ok check (length(proxima_acao) <= 300) not valid;
create index if not exists pendencias_candidatura_idx on public.pendencias (candidatura_id) where status = 'aberta';
create index if not exists pendencias_vaga_idx on public.pendencias (vaga_id) where status = 'aberta';

create or replace function public.regras_pendencia()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Pendência de candidatura sempre leva a vaga junto (para o gestor da vaga enxergar e resolver).
  if new.candidatura_id is not null then
    select vaga_id into new.vaga_id from public.candidaturas where id = new.candidatura_id and empresa_id = new.empresa_id;
  end if;
  if new.responsavel_id is not null and not exists (
    select 1 from public.membros where empresa_id = new.empresa_id and usuario_id = new.responsavel_id) then
    raise exception 'responsavel_invalido' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' then
    new.criado_por := coalesce(new.criado_por, auth.uid());
    new.status := 'aberta'; new.resolvida_em := null; new.resolvida_por := null;
    return new;
  end if;
  -- Gestor só muda a situação (resolver), nunca o conteúdo.
  if public.papel_em(new.empresa_id) = 'gestor' and
     (new.motivo, new.proxima_acao, new.aguardando, new.responsavel_id, new.prazo, new.candidatura_id, new.vaga_id)
     is distinct from (old.motivo, old.proxima_acao, old.aguardando, old.responsavel_id, old.prazo, old.candidatura_id, old.vaga_id) then
    raise exception 'gestor_so_resolve' using errcode = 'insufficient_privilege';
  end if;
  if new.status <> 'aberta' and old.status = 'aberta' then
    new.resolvida_em := now(); new.resolvida_por := auth.uid();
  elsif new.status = 'aberta' then
    new.resolvida_em := null; new.resolvida_por := null;
  end if;
  return new;
end $$;
create trigger pendencias_regras before insert or update on public.pendencias
  for each row execute function public.regras_pendencia();

create or replace function public.hist_pendencias()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.registrar_evento(new.empresa_id, new.candidatura_id, new.vaga_id, 'pendencia', new.id, 'pendencia_criada',
      jsonb_build_object('aguardando', new.aguardando, 'motivo', new.motivo));
  elsif new.status is distinct from old.status then
    perform public.registrar_evento(new.empresa_id, new.candidatura_id, new.vaga_id, 'pendencia', new.id, 'pendencia_' || new.status,
      jsonb_build_object('aguardando', new.aguardando, 'motivo', new.motivo));
  end if;
  return null;
end $$;
create trigger pendencias_hist after insert or update on public.pendencias
  for each row execute function public.hist_pendencias();

revoke all on function public.regras_pendencia() from public, anon, authenticated;
revoke all on function public.hist_pendencias() from public, anon, authenticated;
