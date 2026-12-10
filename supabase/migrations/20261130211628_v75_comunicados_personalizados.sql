alter table public.notificacoes_central add column canal_interno boolean not null default true;
alter policy central_ler on public.notificacoes_central using (canal_interno and usuario_id=(select auth.uid()) and (select private.papel_atual()) is not null);
alter policy central_marcar on public.notificacoes_central using (canal_interno and usuario_id=(select auth.uid()) and (select private.papel_atual()) is not null) with check (canal_interno and usuario_id=(select auth.uid()) and (select private.papel_atual()) is not null);
revoke update on public.notificacoes_central from authenticated;
grant update(lida_em) on public.notificacoes_central to authenticated;

create table private.scc_comunicados (
 id uuid primary key,
 autor uuid not null,
 titulo text not null check(char_length(btrim(titulo)) between 3 and 120 and titulo !~ '[\r\n]'),
 mensagem text not null check(char_length(btrim(mensagem)) between 3 and 2000),
 canal_interno boolean not null,
 canal_email boolean not null,
 destinatarios uuid[] not null check(cardinality(destinatarios) between 1 and 90),
 criado_em timestamptz not null default now(),
 check(canal_interno or canal_email)
);
alter table private.scc_comunicados enable row level security;
revoke all on private.scc_comunicados from public,anon,authenticated;
create index scc_comunicados_data on private.scc_comunicados(criado_em desc,id desc);

create function scc_comunicacao_api.scc_comunicados_painel() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare pessoas jsonb; historico jsonb;
begin
 if auth.uid() is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.nome,q.id),'[]'::jsonb) into pessoas from (
 select p.id,p.nome,p.papel::text as papel,h.setor,h.cargo,case when u.email_confirmed_at is not null and u.email is not null then u.email else null end as email
 from public.perfis p left join public.hierarquia_perfis h on h.perfil_id=p.id left join auth.users u on u.id=p.id
 where p.ativo and not p.troca_senha_pendente
 ) q;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.criado_em desc,q.id desc),'[]'::jsonb) into historico from (
 select c.id,c.titulo,c.mensagem,c.canal_interno,c.canal_email,c.criado_em,cardinality(c.destinatarios) as total,p.nome as autor,
 (select coalesce(jsonb_agg(coalesce(d.nome,'Colaborador removido') order by coalesce(d.nome,'Colaborador removido')),'[]'::jsonb) from unnest(c.destinatarios) as x(id) left join public.perfis d on d.id=x.id) as nomes,
 (select count(*) from public.notificacoes_central n where n.evento='comunicado_personalizado' and n.referencia_id=c.id and n.canal_interno and n.lida_em is not null) as lidas,
 (select count(*) from private.email_fila_scc f join public.notificacoes_central n on n.id=f.notificacao_id where n.evento='comunicado_personalizado' and n.referencia_id=c.id and f.estado='aceito') as aceitos
 from private.scc_comunicados c left join public.perfis p on p.id=c.autor order by c.criado_em desc,c.id desc limit 30
 ) q;
 return jsonb_build_object('pessoas',pessoas,'historico',historico,'global',coalesce((select ativo from private.email_config_scc where id),false));
end $$;
revoke all on function scc_comunicacao_api.scc_comunicados_painel() from public,anon,authenticated;
grant execute on function scc_comunicacao_api.scc_comunicados_painel() to authenticated;
create function public.scc_comunicados_painel() returns jsonb language sql stable security invoker set search_path='' as $$ select scc_comunicacao_api.scc_comunicados_painel() $$;
revoke all on function public.scc_comunicados_painel() from public,anon,authenticated;
grant execute on function public.scc_comunicados_painel() to authenticated;

create function scc_comunicacao_api.scc_publicar_comunicado(p_id uuid,p_titulo text,p_mensagem text,p_interno boolean,p_email boolean,p_destinatarios uuid[],p_emails jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); ids uuid[]; c private.scc_comunicados; n integer; destinatario record;
begin
 if a is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_id is null or p_titulo is null or p_mensagem is null or p_interno is null or p_email is null or not (p_interno or p_email) or char_length(btrim(p_titulo)) not between 3 and 120 or p_titulo ~ '[\r\n]' or char_length(btrim(p_mensagem)) not between 3 and 2000 or p_destinatarios is null or cardinality(p_destinatarios) not between 1 and 90 or array_position(p_destinatarios,null) is not null then raise exception 'Dados invalidos' using errcode='22023';end if;
 select array_agg(distinct x order by x) into ids from unnest(p_destinatarios) x;
 if cardinality(ids)<>cardinality(p_destinatarios) then raise exception 'Destinatarios duplicados' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(70163003);
 select * into c from private.scc_comunicados where id=p_id;
 if found then
  if c.autor<>a or c.titulo<>btrim(p_titulo) or c.mensagem<>btrim(p_mensagem) or c.canal_interno<>p_interno or c.canal_email<>p_email or c.destinatarios<>ids then raise exception 'Identificador ja utilizado' using errcode='22023';end if;
  return jsonb_build_object('id',c.id,'total',cardinality(ids),'repetido',true);
 end if;
 if p_email and not exists(select 1 from private.email_config_scc where id and ativo) then raise exception 'Envio de email global desativado. Nenhum comunicado publicado.' using errcode='55000';end if;
 -- Confirma o mesmo conjunto e os mesmos enderecos visualizados pelo administrador.
 select count(*) into n from public.perfis p where p.id=any(ids) and p.ativo and not p.troca_senha_pendente;
 if n<>cardinality(ids) then raise exception 'Destinatarios alterados. Atualize a selecao.' using errcode='22023';end if;
 if p_email and (p_emails is null or jsonb_typeof(p_emails)<>'object' or exists(
 select 1 from unnest(ids) x left join auth.users u on u.id=x where u.email_confirmed_at is null or u.email is null or (p_emails->>x::text) is distinct from u.email
 )) then raise exception 'Email de destinatario indisponivel ou alterado. Atualize a selecao.' using errcode='22023';end if;
 insert into private.scc_comunicados(id,autor,titulo,mensagem,canal_interno,canal_email,destinatarios) values(p_id,a,btrim(p_titulo),btrim(p_mensagem),p_interno,p_email,ids);
 for destinatario in select p.id,u.email from public.perfis p left join auth.users u on u.id=p.id where p.id=any(ids) loop
  -- Para email exclusivo, registro interno de referencia invisivel ao sino via RLS.
  insert into public.notificacoes_central(usuario_id,categoria,evento,titulo,mensagem,referencia_id,destino,chave,canal_interno)
  values(destinatario.id,'individual','comunicado_personalizado',btrim(p_titulo),btrim(p_mensagem),p_id,'geral','comunicado:'||p_id::text,p_interno);
  if p_email then
   insert into private.email_fila_scc(notificacao_id,destinatario,modelo_publicado)
   select n.id,destinatario.email,jsonb_build_object('revisao',1,'assunto',btrim(p_titulo),'mensagem',btrim(p_mensagem),'botao','Acessar SCC Produção')
   from public.notificacoes_central n where n.usuario_id=destinatario.id and n.chave='comunicado:'||p_id::text;
  end if;
 end loop;
 return jsonb_build_object('id',p_id,'total',cardinality(ids),'repetido',false);
end $$;
revoke all on function scc_comunicacao_api.scc_publicar_comunicado(uuid,text,text,boolean,boolean,uuid[],jsonb) from public,anon,authenticated;
grant execute on function scc_comunicacao_api.scc_publicar_comunicado(uuid,text,text,boolean,boolean,uuid[],jsonb) to authenticated;
create function public.scc_publicar_comunicado(p_id uuid,p_titulo text,p_mensagem text,p_interno boolean,p_email boolean,p_destinatarios uuid[],p_emails jsonb) returns jsonb language sql security invoker set search_path='' as $$ select scc_comunicacao_api.scc_publicar_comunicado(p_id,p_titulo,p_mensagem,p_interno,p_email,p_destinatarios,p_emails) $$;
revoke all on function public.scc_publicar_comunicado(uuid,text,text,boolean,boolean,uuid[],jsonb) from public,anon,authenticated;
grant execute on function public.scc_publicar_comunicado(uuid,text,text,boolean,boolean,uuid[],jsonb) to authenticated;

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
 if f.modelo_publicado is null or (n.evento='comunicado_personalizado' and not exists(select 1 from private.scc_comunicados c where c.id=n.referencia_id and c.canal_email and n.usuario_id=any(c.destinatarios))) or (n.evento<>'comunicado_personalizado' and not exists(select 1 from public.scc_regras_email r where r.evento=n.evento and r.habilitado and r.revisao_publicada is not null and private.scc_destinatario_regra(n.usuario_id,r.publico))) then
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