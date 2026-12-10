alter table public.scc_modelos_email drop constraint scc_modelos_email_evento_check;
alter table public.scc_modelos_email add constraint scc_modelos_email_evento_check check(evento ~ '^[a-z][a-z0-9_]{1,79}$' and evento<>'comunicado_personalizado');
alter table public.scc_regras_email add column interno boolean not null default true;
grant update(interno) on public.scc_regras_email to authenticated;
insert into public.scc_modelos_email(evento,assunto,mensagem,botao) values
('demanda_producao','Demanda de produção','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('entrada_pendente','Material enviado para aprovação','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('exclusao_pendente','Solicitação de exclusão','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('material_aprovacao_pendente','Material aguardando aprovação','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('material_adicionado','Material adicionado à grade','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('material_alterado','Material alterado','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('material_excluido','Material excluído','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('material_pendente','Material pendente','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('material_atribuido','Material atribuído a você','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('solicitacao_decidida','Decisão de solicitação','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('tarefa_atribuida','Nova tarefa atribuída','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('tarefa_atividade','Atualização de tarefa','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('tarefa_checklist','Checklist da tarefa atualizado','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('tarefa_comentario','Novo comentário na tarefa','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('tarefa_etapa','Etapa da tarefa alterada','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('tarefa_mencao','Você foi mencionado em uma tarefa','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('tarefa_participante','Participantes da tarefa alterados','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('tarefa_prazo','Prazo da tarefa alterado','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('tarefa_prioridade','Prioridade da tarefa alterada','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('tarefa_responsavel','Responsável da tarefa alterado','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('vigencia_proxima','Material próximo do vencimento','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('vigencia_vencida','Material com vigência vencida','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção'),
('aviso_interno','Novo aviso interno','Você recebeu uma atualização no SCC Produção. Acesse sua conta para conferir os detalhes.','Acessar SCC Produção')
on conflict(evento) do nothing;
insert into public.scc_regras_email(evento,habilitado,interno,publico,revisao_publicada,assunto_publicado,mensagem_publicada,botao_publicado,publicado_em,publicado_por)
select m.evento,true,true,'evento',m.revisao,m.assunto,m.mensagem,m.botao,now(),(select id from public.perfis where papel='admin' and ativo order by id limit 1) from public.scc_modelos_email m
on conflict(evento) do nothing;
-- Configuracoes globais e excecoes nao alteram permissoes de acesso.
create table public.scc_comunicacao_global(id boolean primary key default true check(id),interno boolean not null default true);
insert into public.scc_comunicacao_global(id) values(true);
alter table public.scc_comunicacao_global enable row level security;
revoke all on public.scc_comunicacao_global from public,anon,authenticated;
grant select on public.scc_comunicacao_global to authenticated;
create policy scc_global_ler on public.scc_comunicacao_global for select to authenticated using ((select private.papel_atual())='admin');

create table public.scc_comunicacao_excecoes(
 evento text not null references public.scc_modelos_email(evento) on delete cascade,
 escopo text not null check(escopo in ('setor','cargo','individual')),
 alvo text not null check(char_length(alvo) between 1 and 100),
 interno boolean not null,
 email boolean not null,
 primary key(evento,escopo,alvo)
);
alter table public.scc_comunicacao_excecoes enable row level security;
revoke all on public.scc_comunicacao_excecoes from public,anon,authenticated;
grant select,insert,update,delete on public.scc_comunicacao_excecoes to authenticated;
create policy scc_excecao_admin on public.scc_comunicacao_excecoes for all to authenticated using ((select private.papel_atual())='admin') with check ((select private.papel_atual())='admin');

create table public.scc_aprovadores_comunicacao(
 id boolean primary key default true check(id),
 responsaveis uuid[] not null check(cardinality(responsaveis)<=5 and array_position(responsaveis,null) is null)
);
alter table public.scc_aprovadores_comunicacao enable row level security;
revoke all on public.scc_aprovadores_comunicacao from public,anon,authenticated;
grant select on public.scc_aprovadores_comunicacao to authenticated;
create policy scc_aprovadores_ler on public.scc_aprovadores_comunicacao for select to authenticated using ((select private.papel_atual())='admin');
insert into public.scc_aprovadores_comunicacao(id,responsaveis)
values(true,array(select p.id from public.perfis p join public.hierarquia_perfis h on h.perfil_id=p.id where p.ativo and not p.troca_senha_pendente and h.setor='opec' and private.acesso_individual(p.id,'grade.aprovar') order by p.id limit 5));

create function private.scc_aprovador_elegivel(u uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.perfis p join public.hierarquia_perfis h on h.perfil_id=p.id where p.id=u and p.ativo and not p.troca_senha_pendente and h.setor='opec' and private.acesso_individual(p.id,'grade.aprovar'))
$$;
revoke all on function private.scc_aprovador_elegivel(uuid) from public,anon,authenticated;
create function private.scc_aprovador_destino(u uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select (private.scc_aprovador_elegivel(u) and u=any(coalesce((select responsaveis from public.scc_aprovadores_comunicacao where id),'{}'::uuid[])))
 or (not exists(select 1 from public.scc_aprovadores_comunicacao c cross join lateral unnest(c.responsaveis) x where c.id and private.scc_aprovador_elegivel(x)) and exists(select 1 from public.perfis p where p.id=u and p.papel='admin' and p.ativo and not p.troca_senha_pendente and private.acesso_individual(p.id,'grade.aprovar')))
$$;
revoke all on function private.scc_aprovador_destino(uuid) from public,anon,authenticated;

create function scc_comunicacao_api.scc_governanca_painel() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 return jsonb_build_object('interno',coalesce((select interno from public.scc_comunicacao_global where id),true),'email',coalesce((select ativo from private.email_config_scc where id),false),
 'aprovadores',coalesce((select to_jsonb(responsaveis) from public.scc_aprovadores_comunicacao where id),'[]'::jsonb),
 'pessoas',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'nome',p.nome,'setor',h.setor,'cargo',h.cargo,'elegivel',private.scc_aprovador_elegivel(p.id)) order by p.nome) from public.perfis p left join public.hierarquia_perfis h on h.perfil_id=p.id where p.ativo and not p.troca_senha_pendente),'[]'::jsonb));
end $$;
revoke all on function scc_comunicacao_api.scc_governanca_painel() from public,anon,authenticated;
grant execute on function scc_comunicacao_api.scc_governanca_painel() to authenticated;
create function public.scc_governanca_painel() returns jsonb language sql stable security invoker set search_path='' as $$ select scc_comunicacao_api.scc_governanca_painel() $$;
revoke all on function public.scc_governanca_painel() from public,anon,authenticated;
grant execute on function public.scc_governanca_painel() to authenticated;

create function scc_comunicacao_api.scc_governanca_global(p_interno boolean,p_email boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_interno is null or p_email is null then raise exception 'Canais invalidos';end if;
 perform pg_catalog.pg_advisory_xact_lock(70163001);
 update public.scc_comunicacao_global set interno=p_interno where id;
 update private.email_config_scc set ativo=p_email where id;
 if not p_email then update private.email_fila_scc set estado='ignorado',erro='Canal global desativado' where estado='pendente';end if;
end $$;
revoke all on function scc_comunicacao_api.scc_governanca_global(boolean,boolean) from public,anon,authenticated;
grant execute on function scc_comunicacao_api.scc_governanca_global(boolean,boolean) to authenticated;
create function public.scc_governanca_global(p_interno boolean,p_email boolean) returns void language sql security invoker set search_path='' as $$ select scc_comunicacao_api.scc_governanca_global(p_interno,p_email) $$;
revoke all on function public.scc_governanca_global(boolean,boolean) from public,anon,authenticated;
grant execute on function public.scc_governanca_global(boolean,boolean) to authenticated;

create function scc_comunicacao_api.scc_governanca_aprovadores(p_ids uuid[]) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_ids is null or cardinality(p_ids) not between 1 and 5 or cardinality(p_ids)<>(select count(distinct x) from unnest(p_ids) x) or exists(select 1 from unnest(p_ids) x where not private.scc_aprovador_elegivel(x)) then raise exception 'Selecione de um a cinco aprovadores OPEC ativos e autorizados' using errcode='22023';end if;
 update public.scc_aprovadores_comunicacao set responsaveis=p_ids where id;
end $$;
revoke all on function scc_comunicacao_api.scc_governanca_aprovadores(uuid[]) from public,anon,authenticated;
grant execute on function scc_comunicacao_api.scc_governanca_aprovadores(uuid[]) to authenticated;
create function public.scc_governanca_aprovadores(p_ids uuid[]) returns void language sql security invoker set search_path='' as $$ select scc_comunicacao_api.scc_governanca_aprovadores(p_ids) $$;
revoke all on function public.scc_governanca_aprovadores(uuid[]) from public,anon,authenticated;
grant execute on function public.scc_governanca_aprovadores(uuid[]) to authenticated;

create function private.scc_canal_efetivo(p_usuario uuid,p_evento text,p_canal text) returns boolean language plpgsql stable security invoker set search_path='' as $$
declare r public.scc_regras_email; e public.scc_comunicacao_excecoes; h public.hierarquia_perfis;
begin
 if not exists(select 1 from public.perfis p where p.id=p_usuario and p.ativo and not p.troca_senha_pendente) then return false;end if;
 if p_canal='interno' and not coalesce((select interno from public.scc_comunicacao_global where id),true) then return false;end if;
 if p_canal='email' and not coalesce((select ativo from private.email_config_scc where id),false) then return false;end if;
 if p_evento='comunicado_personalizado' then return true;end if;
 if p_evento in ('entrada_pendente','material_aprovacao_pendente') and not private.scc_aprovador_destino(p_usuario) then return false;end if;
 select * into r from public.scc_regras_email where evento=p_evento;
 if p_canal='email' and r.evento is not null and not private.scc_destinatario_regra(p_usuario,r.publico) then return false;end if;
 select * into h from public.hierarquia_perfis where perfil_id=p_usuario;
 select * into e from public.scc_comunicacao_excecoes x where x.evento=p_evento and ((x.escopo='individual' and x.alvo=p_usuario::text) or (x.escopo='cargo' and x.alvo=h.cargo) or (x.escopo='setor' and x.alvo=h.setor)) order by case x.escopo when 'individual' then 3 when 'cargo' then 2 else 1 end desc limit 1;
 if found then return case when p_canal='interno' then e.interno else e.email end;end if;
 return case when p_canal='interno' then coalesce(r.interno,true) else coalesce(r.habilitado,true) end;
end $$;
revoke all on function private.scc_canal_efetivo(uuid,text,text) from public,anon,authenticated;

create function private.scc_definir_canal_interno() returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.canal_interno:=new.canal_interno and private.scc_canal_efetivo(new.usuario_id,new.evento,'interno');
 return new;
end $$;
revoke all on function private.scc_definir_canal_interno() from public,anon,authenticated;
create trigger scc_canal_interno before insert on public.notificacoes_central for each row execute function private.scc_definir_canal_interno();

create or replace function private.enfileirar_email_scc() returns trigger language plpgsql security definer set search_path='' as $$
declare r public.scc_regras_email; a uuid; endereco text;
begin
 if new.evento='comunicado_personalizado' then return new;end if;
 if new.evento ~ '^[a-z][a-z0-9_]{1,79}$' then
  insert into public.scc_modelos_email(evento,assunto,mensagem,botao) values(new.evento,'Atualização no SCC Produção','Você recebeu uma atualização operacional. Acesse o sistema para conferir os detalhes.','Acessar SCC Produção') on conflict(evento) do nothing;
  select coalesce((select id from public.perfis where papel='admin' and ativo order by id limit 1),(select publicado_por from public.scc_regras_email where publicado_por is not null limit 1)) into a;
  if a is not null then
   insert into public.scc_regras_email(evento,habilitado,interno,publico,revisao_publicada,assunto_publicado,mensagem_publicada,botao_publicado,publicado_em,publicado_por)
   select m.evento,true,true,'evento',m.revisao,m.assunto,m.mensagem,m.botao,now(),a from public.scc_modelos_email m where m.evento=new.evento on conflict(evento) do nothing;
  end if;
 end if;
 if not private.scc_canal_efetivo(new.usuario_id,new.evento,'email') then return new;end if;
 select * into r from public.scc_regras_email where evento=new.evento;
 select u.email into endereco from auth.users u where u.id=new.usuario_id and u.email_confirmed_at is not null;
 if endereco is null then
  insert into private.email_fila_scc(notificacao_id,estado,erro) values(new.id,'ignorado','Destinatário sem e-mail confirmado') on conflict(notificacao_id) do nothing;
 else
  insert into private.email_fila_scc(notificacao_id,destinatario,modelo_publicado)
  values(new.id,endereco,jsonb_build_object('revisao',coalesce(r.revisao_publicada,1),'assunto',coalesce(r.assunto_publicado,'Atualização no SCC Produção'),'mensagem',coalesce(r.mensagem_publicada,'Você recebeu uma atualização operacional. Acesse o sistema para conferir os detalhes.'),'botao',coalesce(r.botao_publicado,'Acessar SCC Produção')))
  on conflict(notificacao_id) do nothing;
 end if;
 return new;
exception when others then
 raise warning 'Falha ao enfileirar email SCC para notificacao %: %',new.id,sqlstate;return new;
end $$;

create or replace function private.central_enviar(alvo text,categoria text,evento text,titulo text,mensagem text,referencia uuid,destino text,chave text,individual uuid default null::uuid) returns void language sql security definer set search_path='' as $$
 insert into public.notificacoes_central(usuario_id,categoria,evento,titulo,mensagem,referencia_id,destino,chave)
 select p.id,$2,$3,$4,$5,$6,$7,$8 from public.perfis p left join public.hierarquia_perfis h on h.perfil_id=p.id
 where p.ativo and not p.troca_senha_pendente and case
 when $3 in ('entrada_pendente','material_aprovacao_pendente') then private.scc_aprovador_destino(p.id)
 when $1='todos' then true
 when $1='producao' then h.setor='producao'
 when $1='opec' then h.setor='opec' and h.cargo='coordenador'
 when $1='coordenacao' then h.cargo in ('adm_desenvolvedor','coordenador')
 when $1='revisores' then private.acesso_individual(p.id,'grade.aprovar')
 when $1='individual' then p.id=$9 else false end
 on conflict(usuario_id,chave) do nothing
$$;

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
 if f.modelo_publicado is null or (n.evento='comunicado_personalizado' and not exists(select 1 from private.scc_comunicados c where c.id=n.referencia_id and c.canal_email and n.usuario_id=any(c.destinatarios))) or (n.evento<>'comunicado_personalizado' and not private.scc_canal_efetivo(n.usuario_id,n.evento,'email')) then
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

CREATE OR REPLACE FUNCTION private.central_material()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m public.materiais; contexto text; chave text; mudou boolean:=false; status_label text;
begin
 if tg_op='DELETE' then m:=old; else m:=new; end if;
 contexto:=coalesce((select nome from public.secoes where id=m.secao_id),'Seção')||' · '||coalesce(m.codigo,'Sem código')||' · '||m.titulo;
 chave:='material:'||m.id||':'||gen_random_uuid();
 if tg_op='DELETE' then
   perform private.central_enviar('opec','aprovacao','material_excluido','Material excluído',contexto,m.id,'geral',chave||':excluido');
   return old;
 end if;
 if tg_op='INSERT' then mudou:=true;
 else mudou:=old.status_producao is distinct from new.status_producao or (old.status_grade = 'removido' and new.status_grade is distinct from old.status_grade); end if;
 if mudou and m.status_producao in ('precisa_gravar','precisa_atualizar') and m.status_grade is distinct from 'removido'::public.status_grade then
   status_label:=case when m.status_producao='precisa_gravar' then 'Produção necessária' else 'Atualização necessária' end;
   perform private.central_enviar('producao','setor','demanda_producao',status_label,contexto,m.id,'grade',chave||':producao');
 end if;
 if m.status_producao='aguardando_aprovacao' and (tg_op='INSERT' or old.status_producao is distinct from new.status_producao) then
   perform private.central_enviar('revisores','aprovacao','material_aprovacao_pendente','Material aguardando aprovação',contexto,m.id,'grade',chave||':aprovacao');
 elsif tg_op='INSERT' then
   perform private.central_enviar('opec','setor','material_adicionado',case when m.status_producao='aguardando_aprovacao' then 'Material aguardando aprovação' when m.status_producao='pronto_para_envio' then 'Material pronto para envio' else 'Material adicionado à grade' end,contexto,m.id,'grade',chave||':opec');
 elsif (old.titulo,old.codigo,old.secao_id,old.duracao_segundos,old.link_externo,old.status_grade,old.status_producao,old.vigencia_inicio,old.vigencia_fim,old.observacoes) is distinct from (new.titulo,new.codigo,new.secao_id,new.duracao_segundos,new.link_externo,new.status_grade,new.status_producao,new.vigencia_inicio,new.vigencia_fim,new.observacoes) then
   perform private.central_enviar('opec','setor','material_alterado',case when old.status_producao is distinct from new.status_producao and new.status_producao='aguardando_aprovacao' then 'Material aguardando aprovação' when old.status_producao is distinct from new.status_producao and new.status_producao='pronto_para_envio' then 'Material pronto para envio' else 'Material alterado' end,contexto,m.id,'grade',chave||':opec');
 end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION scc_comunicacao_api.scc_publicar_comunicado(p_id uuid, p_titulo text, p_mensagem text, p_interno boolean, p_email boolean, p_destinatarios uuid[], p_emails jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 if p_interno and not coalesce((select interno from public.scc_comunicacao_global where id),true) then raise exception 'Canal interno global desativado. Nenhum comunicado publicado.' using errcode='55000';end if;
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
end $function$
;
;