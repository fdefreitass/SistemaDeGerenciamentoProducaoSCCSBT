create table private.scc_email_auditoria (
 id bigint generated always as identity primary key,
 fila_id uuid not null,
 acao text not null,
 estado text not null,
 tentativas integer not null,
 evento text,
 administrador uuid,
 detalhe text,
 criado_em timestamptz not null default now()
);
alter table private.scc_email_auditoria enable row level security;
revoke all on private.scc_email_auditoria from public,anon,authenticated;
create index scc_email_auditoria_fila on private.scc_email_auditoria(fila_id,criado_em desc);
create index scc_email_auditoria_data on private.scc_email_auditoria(criado_em desc,id desc);
alter table public.scc_modelos_email_testes add column estado text not null default 'reservado' check(estado in ('reservado','aceito','falha','incerto'));
alter table public.scc_modelos_email_testes add column finalizado_em timestamptz;
alter table public.scc_modelos_email_testes add column detalhe text check(char_length(detalhe)<=150);
grant update (estado,finalizado_em,detalhe) on public.scc_modelos_email_testes to service_role;
create function private.scc_auditar_fila() returns trigger language plpgsql security definer set search_path='' as $$
declare f private.email_fila_scc; a text;
begin
 if tg_op='DELETE' then f:=old;a:='removido';
 elsif tg_op='INSERT' then f:=new;a:='enfileirado';
 else
  if new.estado is not distinct from old.estado and new.tentativas is not distinct from old.tentativas and new.erro is not distinct from old.erro then return new;end if;
  f:=new;a:='estado';
 end if;
 insert into private.scc_email_auditoria(fila_id,acao,estado,tentativas,evento,detalhe)
 values(f.id,a,f.estado,f.tentativas,(select n.evento from public.notificacoes_central n where n.id=f.notificacao_id),left(f.erro,150));
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
revoke all on function private.scc_auditar_fila() from public,anon,authenticated;
create trigger scc_email_auditar after insert or update or delete on private.email_fila_scc for each row execute function private.scc_auditar_fila();
insert into private.scc_email_auditoria(fila_id,acao,estado,tentativas,evento,detalhe)
select f.id,'registro_anterior',f.estado,f.tentativas,n.evento,left(f.erro,150) from private.email_fila_scc f left join public.notificacoes_central n on n.id=f.notificacao_id;

create function private.scc_email_painel(p_estado text,p_offset integer,p_limite integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare resumo jsonb; registros jsonb; trilha jsonb; testes jsonb; total bigint; limite integer;
begin
 if auth.uid() is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_estado is null or p_estado not in ('todos','pendente','processando','aceito','falha','ignorado') or p_offset is null or p_offset<0 or p_offset>100000 or p_limite is null or p_limite<0 or p_limite>50 then raise exception 'Filtro invalido' using errcode='22023';end if;
 limite:=p_limite;
 select jsonb_build_object(
 'global',coalesce((select ativo from private.email_config_scc where id),false),
 'regras_ativas',(select count(*) from public.scc_regras_email where habilitado),
 'pendente',count(*) filter(where estado='pendente'),
 'processando',count(*) filter(where estado='processando'),
 'aceito',count(*) filter(where estado='aceito'),
 'aceito_mes',count(*) filter(where estado='aceito' and aceito_em>=date_trunc('month',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
 'falha',count(*) filter(where estado='falha'),
 'ignorado',count(*) filter(where estado='ignorado'),
 'tentativas_24h',(select count(*) from private.email_tentativas_scc where criado_em>=now()-interval '24 hours'),
 'tentativas_31d',(select count(*) from private.email_tentativas_scc where criado_em>=now()-interval '31 days'),
 'testes_24h',(select count(*) from public.scc_modelos_email_testes where criado_em>=now()-interval '24 hours'),
 'testes_31d',(select count(*) from public.scc_modelos_email_testes where criado_em>=now()-interval '31 days'),
 'limite_24h',90,'limite_31d',2700,
 'consultado_em',now()) into resumo from private.email_fila_scc;
 select count(*) into total from private.email_fila_scc f where p_estado='todos' or f.estado=p_estado;
 if limite=0 then return jsonb_build_object('resumo',resumo,'total',total,'registros','[]'::jsonb,'trilha','[]'::jsonb,'testes','[]'::jsonb);end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.criado_em desc,q.id desc),'[]'::jsonb) into registros from (
 select f.id,f.estado,f.tentativas,f.criado_em,f.proxima_em,f.aceito_em,f.destinatario,left(f.erro,150) as erro,n.evento,p.nome as colaborador,
 f.modelo_publicado->>'revisao' as revisao_modelo,
 exists(select 1 from private.scc_email_auditoria a where a.fila_id=f.id and a.acao='revisado') as revisado
 from private.email_fila_scc f left join public.notificacoes_central n on n.id=f.notificacao_id left join public.perfis p on p.id=n.usuario_id
 where p_estado='todos' or f.estado=p_estado order by f.criado_em desc,f.id desc limit limite offset p_offset
 ) q;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.criado_em desc,q.id desc),'[]'::jsonb) into trilha from (
 select a.id,a.fila_id,a.acao,a.estado,a.tentativas,a.evento,a.detalhe,a.criado_em,p.nome as administrador
 from private.scc_email_auditoria a left join public.perfis p on p.id=a.administrador order by a.criado_em desc,a.id desc limit 50
 ) q;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.criado_em desc),'[]'::jsonb) into testes from (
 select t.janela,t.evento,t.estado,t.criado_em,t.finalizado_em,t.detalhe,p.nome as administrador
 from public.scc_modelos_email_testes t left join public.perfis p on p.id=t.administrador order by t.criado_em desc limit 30
 ) q;
 return jsonb_build_object('resumo',resumo,'total',total,'registros',registros,'trilha',trilha,'testes',testes);
end $$;
revoke all on function private.scc_email_painel(text,integer,integer) from public,anon,authenticated;
grant execute on function private.scc_email_painel(text,integer,integer) to authenticated;
create function public.scc_email_painel(p_estado text default 'todos',p_offset integer default 0,p_limite integer default 25) returns jsonb language sql stable security invoker set search_path='' as $$ select private.scc_email_painel(p_estado,p_offset,p_limite) $$;
revoke all on function public.scc_email_painel(text,integer,integer) from public,anon,authenticated;
grant execute on function public.scc_email_painel(text,integer,integer) to authenticated;

create function private.scc_email_acao(p_id uuid,p_acao text) returns boolean language plpgsql security definer set search_path='' as $$
declare f private.email_fila_scc; e text; a uuid:=auth.uid();
begin
 if a is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_acao is null or p_acao not in ('cancelar','revisar') then raise exception 'Acao invalida' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(70163001);
 select * into f from private.email_fila_scc where id=p_id for update;
 if not found then return false;end if;
 select evento into e from public.notificacoes_central where id=f.notificacao_id;
 if p_acao='cancelar' then
  if f.estado<>'pendente' then return false;end if;
  update private.email_fila_scc set estado='ignorado',erro='Cancelado por administrador',lease_id=null,lease_ate=null where id=f.id;
  insert into private.scc_email_auditoria(fila_id,acao,estado,tentativas,evento,administrador,detalhe)
  values(f.id,'cancelado','ignorado',f.tentativas,e,a,'Cancelado antes de nova tentativa');
 else
  if f.estado<>'falha' or exists(select 1 from private.scc_email_auditoria where fila_id=f.id and acao='revisado') then return false;end if;
  insert into private.scc_email_auditoria(fila_id,acao,estado,tentativas,evento,administrador,detalhe)
  values(f.id,'revisado',f.estado,f.tentativas,e,a,'Falha revisada manualmente; nao confirma entrega nem reenvia');
 end if;
 return true;
end $$;
revoke all on function private.scc_email_acao(uuid,text) from public,anon,authenticated;
grant execute on function private.scc_email_acao(uuid,text) to authenticated;
create function public.scc_email_acao(p_id uuid,p_acao text) returns boolean language sql security invoker set search_path='' as $$ select private.scc_email_acao(p_id,p_acao) $$;
revoke all on function public.scc_email_acao(uuid,text) from public,anon,authenticated;
grant execute on function public.scc_email_acao(uuid,text) to authenticated;
;