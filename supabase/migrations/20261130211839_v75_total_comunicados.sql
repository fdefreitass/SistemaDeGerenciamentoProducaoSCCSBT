create function scc_comunicacao_api.scc_comunicados_total() returns bigint language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 return (select count(*) from private.scc_comunicados);
end $$;
revoke all on function scc_comunicacao_api.scc_comunicados_total() from public,anon,authenticated;
grant execute on function scc_comunicacao_api.scc_comunicados_total() to authenticated;
create function public.scc_comunicados_total() returns bigint language sql stable security invoker set search_path='' as $$ select scc_comunicacao_api.scc_comunicados_total() $$;
revoke all on function public.scc_comunicados_total() from public,anon,authenticated;
grant execute on function public.scc_comunicados_total() to authenticated;
;