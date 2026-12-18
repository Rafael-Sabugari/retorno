-- Retorno · esquema inicial
-- Isolamento por empresa: toda tabela de negócio tem empresa_id, chave estrangeira
-- composta (id, empresa_id) com o pai e RLS baseada em pertencimento.

create extension if not exists pgcrypto;

-- =========================================================================
-- Empresas, perfis, membros e convites
-- =========================================================================
create table public.empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  plano text not null default 'gratuito',
  retencao_meses int not null default 24 check (retencao_meses between 1 and 120),
  modo_consultoria boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  email text not null default '',
  criado_em timestamptz not null default now()
);

create table public.membros (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  papel text not null check (papel in ('admin','recrutador','gestor')),
  criado_em timestamptz not null default now(),
  primary key (empresa_id, usuario_id)
);
create index membros_usuario_idx on public.membros(usuario_id);

create table public.convites (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  papel text not null check (papel in ('admin','recrutador','gestor')),
  token uuid not null unique default gen_random_uuid(),
  convidado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '7 days',
  aceito_em timestamptz,
  cancelado_em timestamptz
);
create unique index convites_pendente_unico on public.convites(empresa_id, lower(email))
  where aceito_em is null and cancelado_em is null;

-- =========================================================================
-- Funções de acesso (security definer para não recursar nas políticas)
-- =========================================================================
create or replace function public.papel_em(p_empresa uuid)
returns text language sql stable security definer set search_path = public as $$
  select papel from public.membros where empresa_id = p_empresa and usuario_id = auth.uid()
$$;

create or replace function public.e_membro(p_empresa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.membros where empresa_id = p_empresa and usuario_id = auth.uid())
$$;

-- recrutador ou admin: operação completa do dia a dia
create or replace function public.e_equipe(p_empresa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.papel_em(p_empresa) in ('admin','recrutador'), false)
$$;

create or replace function public.e_admin(p_empresa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.papel_em(p_empresa) = 'admin', false)
$$;

-- =========================================================================
-- Clientes, etapas, vagas
-- =========================================================================
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 160),
  contato_nome text,
  contato_email text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (id, empresa_id)
);

create table public.etapas_modelo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 60),
  ordem int not null,
  tipo text not null default 'ativo' check (tipo in ('ativo','contratado','reprovado')),
  prazo_retorno_dias int not null default 3 check (prazo_retorno_dias between 1 and 60),
  unique (id, empresa_id)
);

create table public.vagas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  cliente_id uuid,
  titulo text not null check (length(trim(titulo)) between 2 and 160),
  descricao text not null default '',
  criterios text[] not null default '{}',
  localizacao text not null default '',
  modelo_trabalho text not null default 'remoto' check (modelo_trabalho in ('remoto','hibrido','presencial')),
  salario_min numeric(12,2) check (salario_min is null or salario_min >= 0),
  salario_max numeric(12,2) check (salario_max is null or salario_max >= 0),
  responsavel_id uuid references auth.users(id) on delete set null,
  gestor_id uuid references auth.users(id) on delete set null,
  gestor_nome text,
  prioridade text not null default 'media' check (prioridade in ('alta','media','baixa')),
  status text not null default 'aberta' check (status in ('rascunho','aberta','pausada','encerrada','arquivada')),
  aberta_em timestamptz not null default now(),
  encerrada_em timestamptz,
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (id, empresa_id),
  check (salario_min is null or salario_max is null or salario_min <= salario_max),
  foreign key (cliente_id, empresa_id) references public.clientes(id, empresa_id)
);
create index vagas_empresa_idx on public.vagas(empresa_id, status);

create table public.etapas_vaga (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  vaga_id uuid not null,
  nome text not null,
  ordem int not null,
  tipo text not null default 'ativo' check (tipo in ('ativo','contratado','reprovado')),
  prazo_retorno_dias int not null default 3,
  unique (id, empresa_id),
  unique (id, vaga_id),
  foreign key (vaga_id, empresa_id) references public.vagas(id, empresa_id) on delete cascade
);
create index etapas_vaga_idx on public.etapas_vaga(vaga_id, ordem);

-- =========================================================================
-- Candidatos e candidaturas
-- =========================================================================
create table public.candidatos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 160),
  email text,
  telefone text,
  linkedin text,
  cidade text,
  origem text not null default 'manual',
  anonimizado_em timestamptz,
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (id, empresa_id)
);
create index candidatos_empresa_idx on public.candidatos(empresa_id, nome);
create unique index candidatos_email_unico on public.candidatos(empresa_id, lower(email)) where email is not null and anonimizado_em is null;

create table public.candidaturas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  vaga_id uuid not null,
  candidato_id uuid not null,
  etapa_id uuid,
  etapa_desde timestamptz not null default now(),
  status text not null default 'ativa' check (status in ('ativa','contratada','reprovada','desistiu')),
  motivo_saida text,
  pretensao numeric(12,2),
  avaliacao smallint check (avaliacao between 1 and 5),
  criado_em timestamptz not null default now(),
  unique (id, empresa_id),
  unique (vaga_id, candidato_id),
  foreign key (vaga_id, empresa_id) references public.vagas(id, empresa_id) on delete cascade,
  foreign key (candidato_id, empresa_id) references public.candidatos(id, empresa_id) on delete cascade,
  foreign key (etapa_id, vaga_id) references public.etapas_vaga(id, vaga_id)
);
create index candidaturas_vaga_idx on public.candidaturas(vaga_id, status);

-- Pode o usuário atual ver esta vaga? Equipe vê tudo; gestor só as vagas em que é gestor.
create or replace function public.pode_ver_vaga(p_vaga uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.vagas v
    where v.id = p_vaga
      and (public.e_equipe(v.empresa_id) or (public.papel_em(v.empresa_id) = 'gestor' and v.gestor_id = auth.uid()))
  )
$$;

create or replace function public.pode_ver_candidatura(p_cand uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.candidaturas c where c.id = p_cand and public.pode_ver_vaga(c.vaga_id))
$$;

-- =========================================================================
-- Compromissos, pendências, mensagens
-- =========================================================================
create table public.compromissos_resposta (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  candidatura_id uuid not null,
  prometido_para timestamptz not null,
  comunicado_em timestamptz,
  status text not null default 'aberto' check (status in ('aberto','cumprido','remarcado','cancelado')),
  cumprido_em timestamptz,
  motivo_remarcacao text,
  substitui_id uuid references public.compromissos_resposta(id) on delete set null,
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (candidatura_id, empresa_id) references public.candidaturas(id, empresa_id) on delete cascade
);
create unique index compromisso_aberto_unico on public.compromissos_resposta(candidatura_id) where status = 'aberto';
create index compromissos_prazo_idx on public.compromissos_resposta(empresa_id, status, prometido_para);

create table public.pendencias (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  candidatura_id uuid,
  vaga_id uuid,
  aguardando text not null check (aguardando in ('recrutadora','gestor','cliente','candidato')),
  responsavel_id uuid references auth.users(id) on delete set null,
  motivo text not null check (length(trim(motivo)) between 2 and 300),
  proxima_acao text not null default '',
  prazo timestamptz,
  status text not null default 'aberta' check (status in ('aberta','resolvida','cancelada')),
  resolvida_em timestamptz,
  resolvida_por uuid references auth.users(id) on delete set null,
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (candidatura_id, empresa_id) references public.candidaturas(id, empresa_id) on delete cascade,
  foreign key (vaga_id, empresa_id) references public.vagas(id, empresa_id) on delete cascade,
  check (candidatura_id is not null or vaga_id is not null)
);
create index pendencias_abertas_idx on public.pendencias(empresa_id, status, aguardando, prazo);

create table public.mensagens (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  candidatura_id uuid not null,
  canal text not null check (canal in ('whatsapp','email','telefone','linkedin','pessoalmente','outro')),
  assunto text,
  texto text not null,
  estado text not null default 'preparada' check (estado in ('preparada','copiada','aberta','enviada','descartada')),
  modelo_id uuid,
  confirmada_por uuid references auth.users(id) on delete set null,
  confirmada_em timestamptz,
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (candidatura_id, empresa_id) references public.candidaturas(id, empresa_id) on delete cascade,
  -- só é "enviada" com confirmação humana registrada
  check (estado <> 'enviada' or (confirmada_por is not null and confirmada_em is not null))
);
create index mensagens_cand_idx on public.mensagens(candidatura_id, criado_em desc);

create table public.modelos_mensagem (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 80),
  descricao text not null default '',
  assunto text not null default '',
  corpo text not null,
  padrao boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (id, empresa_id)
);

-- =========================================================================
-- Entrevistas, feedbacks, notas, tarefas
-- =========================================================================
create table public.entrevistas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  candidatura_id uuid not null,
  inicio timestamptz not null,
  fim timestamptz not null,
  formato text not null default 'online' check (formato in ('online','presencial','telefone')),
  local_ou_link text not null default '',
  entrevistador_id uuid references auth.users(id) on delete set null,
  entrevistador_nome text,
  status text not null default 'agendada' check (status in ('agendada','realizada','cancelada','nao_compareceu')),
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (id, empresa_id),
  check (fim > inicio),
  foreign key (candidatura_id, empresa_id) references public.candidaturas(id, empresa_id) on delete cascade
);

create table public.feedbacks (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  candidatura_id uuid not null,
  entrevista_id uuid,
  autor_id uuid references auth.users(id) on delete set null,
  recomendacao text not null check (recomendacao in ('avancar','seguir_avaliando','nao_avancar')),
  texto text not null default '',
  visibilidade text not null default 'interna' check (visibilidade in ('interna','compartilhada')),
  criado_em timestamptz not null default now(),
  foreign key (candidatura_id, empresa_id) references public.candidaturas(id, empresa_id) on delete cascade,
  foreign key (entrevista_id, empresa_id) references public.entrevistas(id, empresa_id) on delete set null (entrevista_id)
);

create table public.notas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  candidatura_id uuid not null,
  autor_id uuid references auth.users(id) on delete set null,
  texto text not null check (length(trim(texto)) between 1 and 5000),
  criado_em timestamptz not null default now(),
  foreign key (candidatura_id, empresa_id) references public.candidaturas(id, empresa_id) on delete cascade
);

create table public.tarefas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  titulo text not null check (length(trim(titulo)) between 1 and 200),
  tipo text not null default 'pessoal' check (tipo in ('follow_up','reuniao_gestor','avaliacao','prazo_retorno','entrevista','pessoal')),
  prazo timestamptz not null,
  lembrete_min int check (lembrete_min is null or lembrete_min >= 0),
  candidatura_id uuid,
  vaga_id uuid,
  responsavel_id uuid references auth.users(id) on delete set null,
  notas text not null default '',
  concluida_em timestamptz,
  concluida_por text check (concluida_por in ('usuario','automacao')),
  origem text not null default 'manual' check (origem in ('manual','automacao')),
  chave_automacao text,
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (candidatura_id, empresa_id) references public.candidaturas(id, empresa_id) on delete cascade,
  foreign key (vaga_id, empresa_id) references public.vagas(id, empresa_id) on delete cascade
);
create unique index tarefas_automacao_aberta on public.tarefas(empresa_id, chave_automacao) where concluida_em is null and chave_automacao is not null;

-- =========================================================================
-- Histórico, LGPD, anexos, acessos externos
-- =========================================================================
create table public.eventos (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  candidatura_id uuid,
  vaga_id uuid,
  entidade text not null,
  entidade_id uuid,
  acao text not null,
  dados jsonb not null default '{}',
  ator_id uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now()
);
create index eventos_cand_idx on public.eventos(candidatura_id, criado_em desc);
create index eventos_empresa_idx on public.eventos(empresa_id, criado_em desc);

create table public.consentimentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  candidato_id uuid not null,
  base_legal text not null check (base_legal in ('consentimento','execucao_contrato','legitimo_interesse')),
  texto_versao text not null default 'v1',
  concedido_em timestamptz not null default now(),
  revogado_em timestamptz,
  foreign key (candidato_id, empresa_id) references public.candidatos(id, empresa_id) on delete cascade
);

create table public.solicitacoes_titular (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  candidato_id uuid not null,
  tipo text not null check (tipo in ('exportacao','exclusao','correcao')),
  status text not null default 'aberta' check (status in ('aberta','concluida','recusada')),
  observacao text not null default '',
  criado_em timestamptz not null default now(),
  concluida_em timestamptz,
  foreign key (candidato_id, empresa_id) references public.candidatos(id, empresa_id) on delete cascade
);

create table public.anexos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  candidato_id uuid not null,
  nome_arquivo text not null,
  caminho text not null unique,
  tipo_mime text not null,
  tamanho_bytes bigint not null check (tamanho_bytes between 1 and 20971520),
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (candidato_id, empresa_id) references public.candidatos(id, empresa_id) on delete cascade
);

-- Links sem conta (cliente, gestor externo, candidato). Guardamos só o hash do token.
create table public.acessos_externos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  tipo text not null check (tipo in ('cliente','gestor','candidato')),
  vaga_id uuid,
  candidatura_id uuid,
  token_hash text not null unique,
  rotulo text not null default '',
  expira_em timestamptz not null,
  revogado_em timestamptz,
  ultimo_acesso_em timestamptz,
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (vaga_id, empresa_id) references public.vagas(id, empresa_id) on delete cascade,
  foreign key (candidatura_id, empresa_id) references public.candidaturas(id, empresa_id) on delete cascade,
  check ((tipo = 'candidato' and candidatura_id is not null) or (tipo in ('cliente','gestor') and vaga_id is not null))
);
