-- Retorno · RLS, funções de negócio e gatilhos de histórico

-- =========================================================================
-- Perfil automático ao criar usuário
-- =========================================================================
create or replace function public.criar_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, nome, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', ''), coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.criar_perfil();

-- =========================================================================
-- Criar workspace: empresa + admin + etapas + modelos padrão
-- =========================================================================
create or replace function public.criar_workspace(p_nome_empresa text, p_nome_usuario text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_empresa uuid;
begin
  if v_uid is null then raise exception 'nao_autenticado'; end if;
  if length(trim(coalesce(p_nome_empresa,''))) < 2 then raise exception 'nome_empresa_invalido'; end if;

  insert into public.empresas (nome) values (trim(p_nome_empresa)) returning id into v_empresa;
  insert into public.membros (empresa_id, usuario_id, papel) values (v_empresa, v_uid, 'admin');

  insert into public.perfis (id, nome, email)
  values (v_uid, trim(coalesce(p_nome_usuario,'')), coalesce((select email from auth.users where id = v_uid), ''))
  on conflict (id) do update set nome = case when excluded.nome <> '' then excluded.nome else public.perfis.nome end;

  insert into public.etapas_modelo (empresa_id, nome, ordem, tipo, prazo_retorno_dias) values
    (v_empresa, 'Inscrição', 1, 'ativo', 3),
    (v_empresa, 'Triagem', 2, 'ativo', 3),
    (v_empresa, 'Entrevista RH', 3, 'ativo', 3),
    (v_empresa, 'Entrevista gestor', 4, 'ativo', 5),
    (v_empresa, 'Proposta', 5, 'ativo', 2),
    (v_empresa, 'Contratado', 6, 'contratado', 3),
    (v_empresa, 'Não seguiu', 7, 'reprovado', 3);

  insert into public.modelos_mensagem (empresa_id, nome, descricao, assunto, corpo, padrao) values
    (v_empresa, 'Recebemos sua candidatura', 'Confirma o recebimento da inscrição.', 'Recebemos sua candidatura para {vaga}',
     E'Olá, {nome}!\n\nRecebemos sua candidatura para a vaga de {vaga} e já estamos analisando o seu perfil.\n\nVocê terá notícias até {prazo}.\n\nObrigada pelo interesse!', true),
    (v_empresa, 'Atualização do processo', 'Informa mudanças ou próximos passos.', 'Atualização sobre a vaga de {vaga}',
     E'Olá, {nome}!\n\nPassando para te atualizar: seu processo para {vaga} está na etapa de {etapa}.\n\nA próxima atualização será até {prazo}.', true),
    (v_empresa, 'Convite para entrevista', 'Convida a pessoa para uma entrevista.', 'Convite para entrevista · {vaga}',
     E'Olá, {nome}!\n\nGostaríamos de conversar com você sobre a vaga de {vaga}. Você teria disponibilidade nos próximos dias?', true),
    (v_empresa, 'Retorno após entrevista', 'Comunica o resultado da entrevista.', 'Retorno da entrevista · {vaga}',
     E'Olá, {nome}!\n\nObrigada pela conversa. Seu processo para {vaga} segue para a etapa de {etapa}. Próxima atualização até {prazo}.', true),
    (v_empresa, 'Encerramento', 'Informa o encerramento da participação no processo.', 'Sobre sua candidatura para {vaga}',
     E'Olá, {nome}.\n\nAgradecemos muito o tempo que você dedicou ao processo de {vaga}. Neste momento, seguimos com outro perfil.\n\nVamos manter seu currículo para próximas oportunidades.', true);

  return v_empresa;
end $$;

-- =========================================================================
-- Convites
-- =========================================================================
create or replace function public.aceitar_convite(p_token uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  c public.convites;
begin
  if v_uid is null then raise exception 'nao_autenticado'; end if;
  select email into v_email from auth.users where id = v_uid;
  select * into c from public.convites where token = p_token for update;
  if not found or c.cancelado_em is not null then raise exception 'convite_invalido'; end if;
  if c.aceito_em is not null then raise exception 'convite_ja_usado'; end if;
  if c.expira_em < now() then raise exception 'convite_expirado'; end if;
  if lower(c.email) <> lower(coalesce(v_email,'')) then raise exception 'convite_outro_email'; end if;

  insert into public.membros (empresa_id, usuario_id, papel) values (c.empresa_id, v_uid, c.papel)
    on conflict (empresa_id, usuario_id) do nothing;
  update public.convites set aceito_em = now() where id = c.id;
  return c.empresa_id;
end $$;

-- Convites pendentes para o e-mail do usuário logado (para mostrar no primeiro acesso)
create or replace function public.meus_convites()
returns table (token uuid, empresa_nome text, papel text, expira_em timestamptz)
language sql stable security definer set search_path = public as $$
  select c.token, e.nome, c.papel, c.expira_em
  from public.convites c join public.empresas e on e.id = c.empresa_id
  where lower(c.email) = lower((select email from auth.users where id = auth.uid()))
    and c.aceito_em is null and c.cancelado_em is null and c.expira_em > now()
$$;

-- Impede que a empresa fique sem administrador
create or replace function public.proteger_ultimo_admin()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_empresa uuid := coalesce(old.empresa_id, new.empresa_id);
begin
  if (tg_op = 'DELETE' and old.papel = 'admin') or (tg_op = 'UPDATE' and old.papel = 'admin' and new.papel <> 'admin') then
    if not exists (select 1 from public.membros where empresa_id = v_empresa and papel = 'admin' and usuario_id <> old.usuario_id)
       and exists (select 1 from public.empresas where id = v_empresa) then
      raise exception 'ultimo_admin';
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger membros_ultimo_admin before update or delete on public.membros
  for each row execute function public.proteger_ultimo_admin();

-- =========================================================================
-- Vagas: copiar etapas do modelo ao criar
-- =========================================================================
create or replace function public.copiar_etapas_vaga()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.etapas_vaga (empresa_id, vaga_id, nome, ordem, tipo, prazo_retorno_dias)
  select new.empresa_id, new.id, nome, ordem, tipo, prazo_retorno_dias
  from public.etapas_modelo where empresa_id = new.empresa_id order by ordem;
  return new;
end $$;
create trigger vagas_copiar_etapas after insert on public.vagas
  for each row execute function public.copiar_etapas_vaga();

-- Candidatura sem etapa entra na primeira etapa da vaga
create or replace function public.etapa_inicial()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.etapa_id is null then
    select id into new.etapa_id from public.etapas_vaga where vaga_id = new.vaga_id order by ordem limit 1;
  end if;
  return new;
end $$;
create trigger candidaturas_etapa_inicial before insert on public.candidaturas
  for each row execute function public.etapa_inicial();

-- =========================================================================
-- Histórico (eventos) automático
-- =========================================================================
create or replace function public.registrar_evento(p_empresa uuid, p_cand uuid, p_vaga uuid, p_entidade text, p_id uuid, p_acao text, p_dados jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.eventos (empresa_id, candidatura_id, vaga_id, entidade, entidade_id, acao, dados, ator_id)
  values (p_empresa, p_cand, p_vaga, p_entidade, p_id, p_acao, coalesce(p_dados,'{}'), auth.uid())
$$;

create or replace function public.hist_candidaturas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.registrar_evento(new.empresa_id, new.id, new.vaga_id, 'candidatura', new.id, 'criada', jsonb_build_object('etapa_id', new.etapa_id));
  elsif new.etapa_id is distinct from old.etapa_id then
    new.etapa_desde := now();
    perform public.registrar_evento(new.empresa_id, new.id, new.vaga_id, 'candidatura', new.id, 'etapa_alterada',
      jsonb_build_object('de', old.etapa_id, 'para', new.etapa_id,
        'de_nome', (select nome from public.etapas_vaga where id = old.etapa_id),
        'para_nome', (select nome from public.etapas_vaga where id = new.etapa_id)));
  elsif new.status is distinct from old.status then
    perform public.registrar_evento(new.empresa_id, new.id, new.vaga_id, 'candidatura', new.id, 'status_alterado',
      jsonb_build_object('de', old.status, 'para', new.status, 'motivo', new.motivo_saida));
  end if;
  return new;
end $$;
create trigger candidaturas_hist_ins after insert on public.candidaturas for each row execute function public.hist_candidaturas();
create trigger candidaturas_hist_upd before update on public.candidaturas for each row execute function public.hist_candidaturas();

create or replace function public.hist_mensagens()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.estado is distinct from (case when tg_op = 'UPDATE' then old.estado else null end) then
    perform public.registrar_evento(new.empresa_id, new.candidatura_id, null, 'mensagem', new.id, 'mensagem_' || new.estado,
      jsonb_build_object('canal', new.canal));
  end if;
  return new;
end $$;
create trigger mensagens_hist after insert or update on public.mensagens for each row execute function public.hist_mensagens();

create or replace function public.hist_compromissos()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.registrar_evento(new.empresa_id, new.candidatura_id, null, 'compromisso', new.id, 'prazo_definido',
      jsonb_build_object('prometido_para', new.prometido_para, 'motivo', new.motivo_remarcacao));
  elsif new.status is distinct from old.status then
    perform public.registrar_evento(new.empresa_id, new.candidatura_id, null, 'compromisso', new.id, 'prazo_' || new.status,
      jsonb_build_object('prometido_para', new.prometido_para));
  end if;
  return new;
end $$;
create trigger compromissos_hist after insert or update on public.compromissos_resposta for each row execute function public.hist_compromissos();

create or replace function public.hist_simples()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.registrar_evento(new.empresa_id, new.candidatura_id, null, tg_argv[0], new.id, tg_argv[1], '{}'::jsonb);
  return new;
end $$;
create trigger notas_hist after insert on public.notas for each row execute function public.hist_simples('nota', 'nota_adicionada');
create trigger feedbacks_hist after insert on public.feedbacks for each row execute function public.hist_simples('feedback', 'feedback_registrado');
create trigger entrevistas_hist after insert on public.entrevistas for each row execute function public.hist_simples('entrevista', 'entrevista_agendada');

-- =========================================================================
-- RLS
-- =========================================================================
alter table public.empresas enable row level security;
alter table public.perfis enable row level security;
alter table public.membros enable row level security;
alter table public.convites enable row level security;
alter table public.clientes enable row level security;
alter table public.etapas_modelo enable row level security;
alter table public.vagas enable row level security;
alter table public.etapas_vaga enable row level security;
alter table public.candidatos enable row level security;
alter table public.candidaturas enable row level security;
alter table public.compromissos_resposta enable row level security;
alter table public.pendencias enable row level security;
alter table public.mensagens enable row level security;
alter table public.modelos_mensagem enable row level security;
alter table public.entrevistas enable row level security;
alter table public.feedbacks enable row level security;
alter table public.notas enable row level security;
alter table public.tarefas enable row level security;
alter table public.eventos enable row level security;
alter table public.consentimentos enable row level security;
alter table public.solicitacoes_titular enable row level security;
alter table public.anexos enable row level security;
alter table public.acessos_externos enable row level security;

-- Empresas: membros leem; admin edita. Criação só via criar_workspace.
create policy empresas_ler on public.empresas for select using (public.e_membro(id));
create policy empresas_editar on public.empresas for update using (public.e_admin(id)) with check (public.e_admin(id));

-- Perfis: o próprio usuário e colegas de empresa
create policy perfis_ler on public.perfis for select using (
  id = auth.uid() or exists (
    select 1 from public.membros a join public.membros b on a.empresa_id = b.empresa_id
    where a.usuario_id = auth.uid() and b.usuario_id = perfis.id));
create policy perfis_editar on public.perfis for update using (id = auth.uid()) with check (id = auth.uid());

-- Membros
create policy membros_ler on public.membros for select using (public.e_membro(empresa_id));
create policy membros_admin_upd on public.membros for update using (public.e_admin(empresa_id)) with check (public.e_admin(empresa_id));
create policy membros_admin_del on public.membros for delete using (public.e_admin(empresa_id) or usuario_id = auth.uid());

-- Convites: só admin
create policy convites_admin on public.convites for all using (public.e_admin(empresa_id)) with check (public.e_admin(empresa_id));

-- Tabelas da equipe (admin + recrutador fazem tudo; gestor só lê o que é dele)
create policy clientes_equipe on public.clientes for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));
create policy etapas_modelo_ler on public.etapas_modelo for select using (public.e_membro(empresa_id));
create policy etapas_modelo_admin on public.etapas_modelo for all using (public.e_admin(empresa_id)) with check (public.e_admin(empresa_id));

create policy vagas_ler on public.vagas for select using (public.pode_ver_vaga(id));
create policy vagas_equipe on public.vagas for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));
create policy etapas_vaga_ler on public.etapas_vaga for select using (public.pode_ver_vaga(vaga_id));
create policy etapas_vaga_equipe on public.etapas_vaga for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));

create policy candidatos_ler on public.candidatos for select using (
  public.e_equipe(empresa_id) or exists (select 1 from public.candidaturas c where c.candidato_id = candidatos.id and public.pode_ver_vaga(c.vaga_id)));
create policy candidatos_equipe on public.candidatos for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));

create policy candidaturas_ler on public.candidaturas for select using (public.pode_ver_vaga(vaga_id));
create policy candidaturas_equipe on public.candidaturas for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));

create policy compromissos_ler on public.compromissos_resposta for select using (public.pode_ver_candidatura(candidatura_id));
create policy compromissos_equipe on public.compromissos_resposta for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));

-- Pendências: gestor vê e resolve as que aguardam ele
create policy pendencias_ler on public.pendencias for select using (
  public.e_equipe(empresa_id) or (public.papel_em(empresa_id) = 'gestor' and (responsavel_id = auth.uid()
    or (vaga_id is not null and public.pode_ver_vaga(vaga_id)) or (candidatura_id is not null and public.pode_ver_candidatura(candidatura_id)))));
create policy pendencias_equipe on public.pendencias for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));
create policy pendencias_gestor_resolver on public.pendencias for update using (
  public.papel_em(empresa_id) = 'gestor' and aguardando = 'gestor' and (responsavel_id = auth.uid() or (vaga_id is not null and public.pode_ver_vaga(vaga_id))))
  with check (public.papel_em(empresa_id) = 'gestor');

create policy mensagens_ler on public.mensagens for select using (public.e_equipe(empresa_id));
create policy mensagens_equipe on public.mensagens for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));

create policy modelos_ler on public.modelos_mensagem for select using (public.e_membro(empresa_id));
create policy modelos_equipe on public.modelos_mensagem for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));

create policy entrevistas_ler on public.entrevistas for select using (public.pode_ver_candidatura(candidatura_id));
create policy entrevistas_equipe on public.entrevistas for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));

-- Feedbacks: gestor lê os compartilhados + os próprios e registra nas vagas dele
create policy feedbacks_ler on public.feedbacks for select using (
  public.e_equipe(empresa_id) or (public.pode_ver_candidatura(candidatura_id) and (visibilidade = 'compartilhada' or autor_id = auth.uid())));
create policy feedbacks_equipe on public.feedbacks for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));
create policy feedbacks_gestor_criar on public.feedbacks for insert with check (
  public.papel_em(empresa_id) = 'gestor' and autor_id = auth.uid() and public.pode_ver_candidatura(candidatura_id));

-- Notas internas: nunca para gestor
create policy notas_equipe on public.notas for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));

create policy tarefas_ler on public.tarefas for select using (public.e_equipe(empresa_id) or responsavel_id = auth.uid());
create policy tarefas_equipe on public.tarefas for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));

-- Eventos: só leitura (inserção vem dos gatilhos); gestor vê histórico das vagas dele, sem notas
create policy eventos_ler on public.eventos for select using (
  public.e_equipe(empresa_id) or (candidatura_id is not null and entidade <> 'nota' and public.pode_ver_candidatura(candidatura_id)));

create policy consentimentos_equipe on public.consentimentos for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));
create policy solicitacoes_admin on public.solicitacoes_titular for all using (public.e_admin(empresa_id)) with check (public.e_admin(empresa_id));
create policy anexos_equipe on public.anexos for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));
create policy acessos_equipe on public.acessos_externos for all using (public.e_equipe(empresa_id)) with check (public.e_equipe(empresa_id));

-- Funções expostas
revoke all on function public.criar_workspace(text, text) from public, anon;
grant execute on function public.criar_workspace(text, text) to authenticated;
revoke all on function public.aceitar_convite(uuid) from public, anon;
grant execute on function public.aceitar_convite(uuid) to authenticated;
revoke all on function public.meus_convites() from public, anon;
grant execute on function public.meus_convites() to authenticated;
revoke all on function public.registrar_evento(uuid, uuid, uuid, text, uuid, text, jsonb) from public, anon, authenticated;
