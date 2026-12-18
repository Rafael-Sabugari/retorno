-- Entrega 5: mensagens com confirmação humana e modelos

alter table public.mensagens
  add constraint mensagens_texto_ok check (length(trim(texto)) between 1 and 5000) not valid,
  add constraint mensagens_assunto_ok check (coalesce(length(assunto),0) <= 200) not valid,
  add constraint mensagens_modelo_fk foreign key (modelo_id, empresa_id) references public.modelos_mensagem(id, empresa_id) on delete set null (modelo_id) not valid;
alter table public.modelos_mensagem
  add constraint modelos_corpo_ok check (length(trim(corpo)) between 1 and 5000) not valid,
  add constraint modelos_assunto_ok check (length(assunto) <= 200) not valid;
create index if not exists mensagens_candidatura_idx on public.mensagens (candidatura_id, criado_em desc);

-- Regras de estado:
-- preparada → copiada/aberta/enviada/descartada; copiada ↔ aberta; enviada e descartada são finais.
-- "enviada" só por uma pessoa: o banco registra quem confirmou e quando.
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
  if old.estado in ('enviada', 'descartada') and (new.estado <> old.estado or new.texto <> old.texto or new.canal <> old.canal) then
    raise exception 'mensagem_finalizada' using errcode = 'check_violation';
  end if;
  if new.estado = 'enviada' and old.estado <> 'enviada' then
    if auth.uid() is null then raise exception 'confirmacao_humana' using errcode = 'check_violation'; end if;
    new.confirmada_por := auth.uid(); new.confirmada_em := now();
  end if;
  return new;
end $$;
create trigger mensagens_regras before insert or update on public.mensagens
  for each row execute function public.regras_mensagem();

revoke all on function public.regras_mensagem() from public, anon, authenticated;
