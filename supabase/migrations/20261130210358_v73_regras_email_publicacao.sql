do $$ begin if exists(select 1 from private.email_config_scc where ativo) then raise exception 'Desative o envio automatico antes da migracao'; end if; end $$;
create table public.scc_regras_email (
 evento text primary key references public.scc_modelos_email(evento),
 habilitado boolean not null default false,
 publico text not null default 'evento' check (publico in ('evento','producao','opec','master','admin')),
 revisao_publicada integer check (revisao_publicada > 0),
 assunto_publicado text,
 mensagem_publicada text,
 botao_publicado text,
 publicado_em timestamptz,
 publicado_por uuid,
 revisao integer not null default 1 check (revisao>0),
 atualizado_em timestamptz not null default now(),
 constraint scc_regra_publicacao_completa check (
  (revisao_publicada is null and assunto_publicado is null and mensagem_publicada is null and botao_publicado is null and publicado_em is null and publicado_por is null and not habilitado)
  or (revisao_publicada is not null and assunto_publicado is not null and mensagem_publicada is not null and botao_publicado is not null and publicado_em is not null and publicado_por is not null
   and char_length(btrim(assunto_publicado)) between 3 and 180 and assunto_publicado !~ '[\r\n]'
   and char_length(btrim(mensagem_publicada)) between 3 and 4000
   and char_length(btrim(botao_publicado)) between 3 and 80 and botao_publicado !~ '[\r\n]'
   and regexp_replace(assunto_publicado || mensagem_publicada || botao_publicado,'\{\{(sistema|evento)\}\}','','g') !~ '[{}]')
 )
);
alter table public.scc_regras_email enable row level security;
revoke all on public.scc_regras_email from public,anon,authenticated;
grant select on public.scc_regras_email to authenticated;
grant update (habilitado,publico,revisao_publicada,assunto_publicado,mensagem_publicada,botao_publicado,publicado_em,publicado_por,revisao,atualizado_em) on public.scc_regras_email to authenticated;
create policy scc_regras_ler on public.scc_regras_email for select to authenticated using ((select private.papel_atual())='admin');
create policy scc_regras_editar on public.scc_regras_email for update to authenticated using ((select private.papel_atual())='admin') with check ((select private.papel_atual())='admin');
insert into public.scc_regras_email(evento) select evento from public.scc_modelos_email;
alter table private.email_fila_scc add column modelo_publicado jsonb;
create function private.scc_destinatario_regra(p_usuario uuid,p_publico text) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.perfis p left join public.hierarquia_perfis h on h.perfil_id=p.id
 where p.id=p_usuario and p.ativo and not p.troca_senha_pendente
 and (p_publico='evento' or (p_publico='admin' and p.papel='admin') or (p_publico in ('producao','opec','master') and h.setor=p_publico)))
$$;
revoke all on function private.scc_destinatario_regra(uuid,text) from public,anon,authenticated;
create or replace function private.enfileirar_email_scc() returns trigger language plpgsql security definer set search_path='' as $$
declare r public.scc_regras_email;
begin
 if not exists(select 1 from private.email_config_scc where id and ativo) then return new; end if;
 select * into r from public.scc_regras_email where evento=new.evento and habilitado and revisao_publicada is not null;
 if found and private.scc_destinatario_regra(new.usuario_id,r.publico) then
  insert into private.email_fila_scc(notificacao_id,modelo_publicado)
  values(new.id,jsonb_build_object('revisao',r.revisao_publicada,'assunto',r.assunto_publicado,'mensagem',r.mensagem_publicada,'botao',r.botao_publicado))
  on conflict(notificacao_id) do nothing;
 end if;
 return new;
exception when others then
 raise warning 'Falha ao enfileirar email SCC para notificacao %: %',new.id,sqlstate;
 return new;
end $$;

CREATE OR REPLACE FUNCTION private.reivindicar_email_scc()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare f private.email_fila_scc; n public.notificacoes_central; email text; lease uuid; 
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'Operação restrita' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(70163001);
 if not exists(select 1 from private.email_config_scc where id and ativo) then return null;end if;
 update private.email_fila_scc set estado='falha',erro='Prazo de envio ou tentativas esgotados' where estado in ('pendente','processando') and (estado='pendente' or lease_ate<=now()) and (criado_em<now()-interval '23 hours' or tentativas>=4);
 if (select count(*) from private.email_tentativas_scc where criado_em>=now()-interval '24 hours')>=90 or (select count(*) from private.email_tentativas_scc where criado_em>=now()-interval '31 days')>=2700 then return null;end if;
 update private.email_fila_scc set estado='falha',erro='Envio sem confirmação: revisar antes de reenviar',lease_id=null,lease_ate=null where estado='processando' and lease_ate<=now();
 select * into f from private.email_fila_scc where estado='pendente' and proxima_em<=now() order by criado_em,id limit 1 for update skip locked;
 if not found then return null;end if;
 select * into n from public.notificacoes_central where id=f.notificacao_id;
 if f.modelo_publicado is null or not exists(select 1 from public.scc_regras_email r where r.evento=n.evento and r.habilitado and r.revisao_publicada is not null and private.scc_destinatario_regra(n.usuario_id,r.publico)) then
 update private.email_fila_scc set estado='ignorado',erro='Regra desativada ou destinatario fora da regra' where id=f.id;
 return jsonb_build_object('ignorado',true);
 end if;
 select u.email into email from auth.users u join public.perfis p on p.id=u.id where u.id=n.usuario_id and p.ativo and not p.troca_senha_pendente and u.email_confirmed_at is not null;
 if email is null or (f.destinatario is not null and f.destinatario<>email) then
 update private.email_fila_scc set estado='ignorado',erro='Destinatário indisponível ou alterado' where id=f.id;
 return jsonb_build_object('ignorado',true);
 end if;
 lease:=gen_random_uuid();
 update private.email_fila_scc set estado='processando',tentativas=tentativas+1,primeira_tentativa=coalesce(primeira_tentativa,now()),lease_id=lease,lease_ate=now()+interval '2 minutes',destinatario=email where id=f.id;
 insert into private.email_tentativas_scc(fila_id) values(f.id);
 return jsonb_build_object('id',f.id,'lease',lease,'email',email,'evento',n.evento,'titulo',n.titulo,'tentativa',f.tentativas+1,'modelo',f.modelo_publicado);
end $function$
;
;