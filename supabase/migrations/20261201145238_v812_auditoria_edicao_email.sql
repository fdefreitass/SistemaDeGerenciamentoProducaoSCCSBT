create table private.scc_historico_emails_usuario (
 id bigint generated always as identity primary key,
 usuario_id uuid not null,
 email_anterior text,
 email_novo text not null,
 criado_em timestamptz not null default now()
);
alter table private.scc_historico_emails_usuario enable row level security;
revoke all on private.scc_historico_emails_usuario from public,anon,authenticated;
create function private.scc_auditar_email_usuario() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.email is distinct from new.email and new.email is not null and old.deleted_at is null and new.deleted_at is null and exists(select 1 from public.perfis where id=new.id) then
  insert into private.scc_historico_emails_usuario(usuario_id,email_anterior,email_novo) values(new.id,old.email,new.email);
 end if;
 return new;
end $$;
revoke all on function private.scc_auditar_email_usuario() from public,anon,authenticated;
create trigger scc_auditar_email_usuario after update of email on auth.users for each row execute function private.scc_auditar_email_usuario();;