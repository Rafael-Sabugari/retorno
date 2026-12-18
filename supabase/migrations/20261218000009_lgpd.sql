-- Entrega 7: direitos do titular (LGPD) — anonimização

-- Mensagens finalizadas não mudam, exceto durante a anonimização.
create or replace function public.regras_mensagem()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por := coalesce(new.criado_por, auth.uid());
    if new.estado = 'enviada' then
      new.confirmada_por := auth.uid(); new.confirmada_em := now();
    end if;
    return new;
  end if;
  if coalesce(current_setting('retorno.anonimizando', true), '') = '1' then return new; end if;
  if old.estado in ('enviada', 'descartada') and (new.estado <> old.estado or new.texto <> old.texto or new.canal <> old.canal) then
    raise exception 'mensagem_finalizada' using errcode = 'check_violation';
  end if;
  if new.estado = 'enviada' and old.estado <> 'enviada' then
    if auth.uid() is null then raise exception 'confirmacao_humana' using errcode = 'check_violation'; end if;
    new.confirmada_por := auth.uid(); new.confirmada_em := now();
  end if;
  return new;
end $$;

-- Apaga os dados pessoais e mantém só números agregados (etapas, datas). Irreversível. Só admin.
create or replace function public.anonimizar_candidato(p_candidato uuid, p_motivo text default '')
returns void language plpgsql security definer set search_path = public as $$
declare v_empresa uuid;
begin
  select empresa_id into v_empresa from public.candidatos where id = p_candidato and anonimizado_em is null;
  if v_empresa is null then raise exception 'candidato_nao_encontrado' using errcode = 'no_data_found'; end if;
  if not public.e_admin(v_empresa) then raise exception 'so_admin' using errcode = 'insufficient_privilege'; end if;

  perform set_config('retorno.anonimizando', '1', true);
  update public.candidatos set nome = 'Candidato anonimizado', email = null, telefone = null, linkedin = null, cidade = null,
    anonimizado_em = now() where id = p_candidato;
  update public.mensagens set texto = '[conteúdo removido — LGPD]', assunto = null
    where candidatura_id in (select id from public.candidaturas where candidato_id = p_candidato);
  update public.notas set texto = '[conteúdo removido — LGPD]'
    where candidatura_id in (select id from public.candidaturas where candidato_id = p_candidato);
  update public.feedbacks set texto = ''
    where candidatura_id in (select id from public.candidaturas where candidato_id = p_candidato);
  update public.candidaturas set motivo_saida = null where candidato_id = p_candidato;
  update public.eventos set dados = dados - 'motivo'
    where candidatura_id in (select id from public.candidaturas where candidato_id = p_candidato);
  delete from public.anexos where candidato_id = p_candidato;
  update public.consentimentos set revogado_em = coalesce(revogado_em, now()) where candidato_id = p_candidato;
  insert into public.solicitacoes_titular (empresa_id, candidato_id, tipo, status, observacao, concluida_em)
    values (v_empresa, p_candidato, 'exclusao', 'concluida', left(coalesce(p_motivo, ''), 500), now());
  perform set_config('retorno.anonimizando', '', true);
end $$;

revoke all on function public.anonimizar_candidato(uuid, text) from public, anon;
grant execute on function public.anonimizar_candidato(uuid, text) to authenticated;
