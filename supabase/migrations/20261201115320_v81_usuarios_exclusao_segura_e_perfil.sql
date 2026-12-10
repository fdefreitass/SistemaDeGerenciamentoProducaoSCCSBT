alter table public.perfis add column excluido_em timestamptz;
update public.perfis p set ativo=false,excluido_em=u.deleted_at from auth.users u where u.id=p.id and u.deleted_at is not null;
alter table public.perfis add constraint perfis_excluido_inativo check(excluido_em is null or not ativo);
create function private.scc_proteger_perfil_excluido() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.excluido_em is not null and (new.excluido_em is distinct from old.excluido_em or new.ativo) then
  raise exception 'Conta excluida definitivamente. Crie uma nova conta.' using errcode='23514';
 end if;
 if new.ativo and exists(select 1 from auth.users u where u.id=new.id and u.deleted_at is not null) then
  raise exception 'Conta excluida definitivamente. Crie uma nova conta.' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function private.scc_proteger_perfil_excluido() from public,anon,authenticated;
create trigger scc_proteger_perfil_excluido before update of ativo,excluido_em on public.perfis for each row execute function private.scc_proteger_perfil_excluido();

create function private.scc_arquivar_perfil_auth() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.deleted_at is null and new.deleted_at is not null then
  update public.perfis set ativo=false,excluido_em=new.deleted_at where id=new.id and excluido_em is null;
 end if;
 return new;
end $$;
revoke all on function private.scc_arquivar_perfil_auth() from public,anon,authenticated;
create trigger scc_arquivar_perfil_auth after update of deleted_at on auth.users for each row execute function private.scc_arquivar_perfil_auth();

create table private.scc_historico_nomes_usuario(
 id bigint generated always as identity primary key,
 usuario_id uuid not null,
 administrador_id uuid not null,
 nome_anterior text not null,
 nome_novo text not null,
 criado_em timestamptz not null default now()
);
alter table private.scc_historico_nomes_usuario enable row level security;
revoke all on private.scc_historico_nomes_usuario from public,anon,authenticated;

create function scc_comunicacao_api.scc_admin_listar_usuarios() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'nome',p.nome,'email',u.email,'papel',p.papel,'ativo',p.ativo,'criado_em',p.criado_em,'troca_senha_pendente',p.troca_senha_pendente) order by p.criado_em desc,p.id) from public.perfis p join auth.users u on u.id=p.id where p.excluido_em is null and u.deleted_at is null),'[]'::jsonb);
end $$;
revoke all on function scc_comunicacao_api.scc_admin_listar_usuarios() from public,anon,authenticated;
grant execute on function scc_comunicacao_api.scc_admin_listar_usuarios() to authenticated;
create function public.scc_admin_listar_usuarios() returns jsonb language sql stable security invoker set search_path='' as $$ select scc_comunicacao_api.scc_admin_listar_usuarios() $$;
revoke all on function public.scc_admin_listar_usuarios() from public,anon,authenticated;
grant execute on function public.scc_admin_listar_usuarios() to authenticated;

create function scc_comunicacao_api.scc_admin_renomear_usuario(p_usuario uuid,p_anterior text,p_nome text) returns text language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); anterior text;
begin
 if a is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_nome is null or char_length(btrim(p_nome)) not between 2 and 100 or p_nome ~ '[[:cntrl:]]' then raise exception 'Informe um nome de 2 a 100 caracteres.' using errcode='22023';end if;
 select p.nome into anterior from public.perfis p join auth.users u on u.id=p.id where p.id=p_usuario and p.excluido_em is null and u.deleted_at is null for update of p;
 if not found then raise exception 'Conta indisponivel.' using errcode='22023';end if;
 if anterior is distinct from p_anterior then raise exception 'Nome alterado por outra sessao. Atualize a lista.' using errcode='40001';end if;
 if anterior=btrim(p_nome) then return anterior;end if;
 update public.perfis set nome=btrim(p_nome) where id=p_usuario;
 insert into private.scc_historico_nomes_usuario(usuario_id,administrador_id,nome_anterior,nome_novo) values(p_usuario,a,anterior,btrim(p_nome));
 return btrim(p_nome);
end $$;
revoke all on function scc_comunicacao_api.scc_admin_renomear_usuario(uuid,text,text) from public,anon,authenticated;
grant execute on function scc_comunicacao_api.scc_admin_renomear_usuario(uuid,text,text) to authenticated;
create function public.scc_admin_renomear_usuario(p_usuario uuid,p_anterior text,p_nome text) returns text language sql security invoker set search_path='' as $$ select scc_comunicacao_api.scc_admin_renomear_usuario(p_usuario,p_anterior,p_nome) $$;
revoke all on function public.scc_admin_renomear_usuario(uuid,text,text) from public,anon,authenticated;
grant execute on function public.scc_admin_renomear_usuario(uuid,text,text) to authenticated;
;