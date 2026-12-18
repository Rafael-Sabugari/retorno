-- Endurecimento (revisão de segurança): visitante sem login só executa as funções dos links públicos.
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema public from anon, public;
revoke execute on function public.acesso_por_hash(text, text) from authenticated;
grant execute on function public.acompanhamento_candidato(text) to anon;
grant execute on function public.portal_vaga(text) to anon;
grant execute on function public.portal_registrar_parecer(text, uuid, text, text, text) to anon;
grant execute on function public.portal_resolver_pendencia(text, uuid) to anon;
alter default privileges in schema public revoke execute on functions from anon, public;

-- Visitante sem login não lê nenhuma tabela ou visão diretamente.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
