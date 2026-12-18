-- Entrega 4: compromissos de resposta ("quando o candidato terá notícias")

alter table public.compromissos_resposta
  add constraint compromissos_motivo_ok check (coalesce(length(motivo_remarcacao),0) <= 300) not valid;

-- Coerência dos campos conforme o status.
create or replace function public.ajustar_compromisso()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'cumprido' and new.cumprido_em is null then new.cumprido_em := now(); end if;
  if new.status <> 'cumprido' then new.cumprido_em := null; end if;
  if tg_op = 'INSERT' and new.criado_por is null then new.criado_por := auth.uid(); end if;
  return new;
end $$;
create trigger compromissos_ajustar before insert or update on public.compromissos_resposta
  for each row execute function public.ajustar_compromisso();

-- Histórico: também registra quando o prazo foi comunicado ao candidato.
create or replace function public.hist_compromissos()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.registrar_evento(new.empresa_id, new.candidatura_id, null, 'compromisso', new.id,
      case when new.substitui_id is null then 'prazo_definido' else 'prazo_remarcado' end,
      jsonb_build_object('prometido_para', new.prometido_para, 'motivo', new.motivo_remarcacao));
  else
    if new.status is distinct from old.status and new.status <> 'remarcado' then
      perform public.registrar_evento(new.empresa_id, new.candidatura_id, null, 'compromisso', new.id, 'prazo_' || new.status,
        jsonb_build_object('prometido_para', new.prometido_para));
    end if;
    if new.comunicado_em is not null and old.comunicado_em is null then
      perform public.registrar_evento(new.empresa_id, new.candidatura_id, null, 'compromisso', new.id, 'prazo_comunicado',
        jsonb_build_object('prometido_para', new.prometido_para));
    end if;
  end if;
  return new;
end $$;

-- Remarcar: fecha o compromisso atual e abre outro, guardando o motivo. Tudo ou nada.
create or replace function public.remarcar_compromisso(p_id uuid, p_nova timestamptz, p_motivo text, p_comunicado boolean default false)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v public.compromissos_resposta; v_novo uuid;
begin
  select * into v from public.compromissos_resposta where id = p_id and status = 'aberto' for update;
  if v.id is null then raise exception 'compromisso_nao_encontrado' using errcode = 'no_data_found'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'motivo_obrigatorio' using errcode = 'check_violation'; end if;
  update public.compromissos_resposta set status = 'remarcado' where id = p_id;
  insert into public.compromissos_resposta (empresa_id, candidatura_id, prometido_para, motivo_remarcacao, substitui_id, comunicado_em)
  values (v.empresa_id, v.candidatura_id, p_nova, left(trim(p_motivo), 300), p_id, case when p_comunicado then now() end)
  returning id into v_novo;
  return v_novo;
end $$;

revoke all on function public.ajustar_compromisso() from public, anon, authenticated;
revoke all on function public.remarcar_compromisso(uuid, timestamptz, text, boolean) from public, anon;
grant execute on function public.remarcar_compromisso(uuid, timestamptz, text, boolean) to authenticated;

-- Visão de retornos: candidaturas ativas com o compromisso aberto (ou nenhum).
create or replace view public.retornos with (security_invoker = true) as
select
  c.id as candidatura_id, c.empresa_id, c.vaga_id, c.etapa_id, c.etapa_desde, c.status,
  cand.nome as candidato_nome, v.titulo as vaga_titulo, v.responsavel_id, v.cliente_id,
  e.nome as etapa_nome, e.prazo_retorno_dias,
  cr.id as compromisso_id, cr.prometido_para, cr.comunicado_em
from public.candidaturas c
join public.candidatos cand on cand.id = c.candidato_id
join public.vagas v on v.id = c.vaga_id
left join public.etapas_vaga e on e.id = c.etapa_id
left join public.compromissos_resposta cr on cr.candidatura_id = c.id and cr.status = 'aberto'
where v.status in ('aberta','pausada')
  and (c.status = 'ativa' or cr.id is not null);

grant select on public.retornos to authenticated;
