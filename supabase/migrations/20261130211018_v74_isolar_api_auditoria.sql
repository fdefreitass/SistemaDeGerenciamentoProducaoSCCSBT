create schema scc_comunicacao_api;
revoke all on schema scc_comunicacao_api from public,anon,authenticated;
grant usage on schema scc_comunicacao_api to authenticated;
alter function private.scc_email_painel(text,integer,integer) set schema scc_comunicacao_api;
alter function private.scc_email_acao(uuid,text) set schema scc_comunicacao_api;
create or replace function public.scc_email_painel(p_estado text default 'todos',p_offset integer default 0,p_limite integer default 25) returns jsonb language sql stable security invoker set search_path='' as $$ select scc_comunicacao_api.scc_email_painel(p_estado,p_offset,p_limite) $$;
create or replace function public.scc_email_acao(p_id uuid,p_acao text) returns boolean language sql security invoker set search_path='' as $$ select scc_comunicacao_api.scc_email_acao(p_id,p_acao) $$;;