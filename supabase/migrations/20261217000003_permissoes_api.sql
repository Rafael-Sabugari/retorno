-- O projeto foi criado sem conceder acesso automático às tabelas novas.
-- Liberamos explicitamente só para usuários logados; quem decide o que cada um vê é a RLS.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on all tables in schema public from anon;

alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;

-- Histórico é só leitura para a API: inserções vêm dos gatilhos.
revoke insert, update, delete on public.eventos from authenticated;
