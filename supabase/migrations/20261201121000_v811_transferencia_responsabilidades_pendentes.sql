
create table private.scc_transferencias_tarefas (
 id bigint generated always as identity primary key,
 lote uuid not null,
 tarefa_id uuid not null,
 origem uuid not null,
 destino uuid not null,
 administrador uuid not null,
 nome_origem text not null,
 nome_destino text not null,
 era_responsavel boolean not null,
 era_participante boolean not null,
 criado_em timestamptz not null default now(),
 unique(lote,tarefa_id)
);
alter table private.scc_transferencias_tarefas enable row level security;
revoke all on private.scc_transferencias_tarefas from public,anon,authenticated;

create function private.scc_tarefas_transferiveis(p_origem uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'titulo',q.titulo,'etapa',q.etapa,'responsavel',q.responsavel,'participante',q.participante) order by q.id),'[]'::jsonb)
 from (
 select t.id,t.titulo,t.etapa,(t.responsavel_id is not distinct from p_origem) as responsavel,
 exists(select 1 from public.tarefa_participantes tp where tp.tarefa_id=t.id and tp.usuario_id=p_origem) as participante
 from public.tarefas_producao t join public.tarefa_etapas e on e.id=t.etapa
 where not e.concluida and (t.responsavel_id=p_origem or exists(select 1 from public.tarefa_participantes tp where tp.tarefa_id=t.id and tp.usuario_id=p_origem))
 ) q
$$;
revoke all on function private.scc_tarefas_transferiveis(uuid) from public,anon,authenticated;

create function scc_comunicacao_api.scc_admin_previa_transferencia(p_origem uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_origem is null or p_origem=auth.uid() or not exists(select 1 from public.perfis where id=p_origem and excluido_em is null) then raise exception 'Conta de origem indisponivel' using errcode='22023';end if;
 return private.scc_tarefas_transferiveis(p_origem);
end $$;
revoke all on function scc_comunicacao_api.scc_admin_previa_transferencia(uuid) from public,anon,authenticated;
grant execute on function scc_comunicacao_api.scc_admin_previa_transferencia(uuid) to authenticated;
create function public.scc_admin_previa_transferencia(p_origem uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select scc_comunicacao_api.scc_admin_previa_transferencia(p_origem) $$;
revoke all on function public.scc_admin_previa_transferencia(uuid) from public,anon,authenticated;
grant execute on function public.scc_admin_previa_transferencia(uuid) to authenticated;

create function scc_comunicacao_api.scc_admin_transferir_tarefas(p_origem uuid,p_destino uuid,p_previa jsonb,p_lote uuid) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $$
declare a uuid:=auth.uid(); origem public.perfis; destino public.perfis; atual jsonb; item jsonb; tid uuid; n integer; r integer:=0; part integer:=0;
begin
 if a is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_origem is null or p_destino is null or p_origem=a or p_origem=p_destino or p_lote is null or p_previa is null or jsonb_typeof(p_previa)<>'array' then raise exception 'Dados de transferencia invalidos' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(70163010);
 -- O mesmo identificador pode ser consultado novamente apos falha de rede, sem transferir duas vezes.
 if exists(select 1 from private.scc_transferencias_tarefas where lote=p_lote) then
  if exists(select 1 from private.scc_transferencias_tarefas where lote=p_lote and (origem<>p_origem or destino<>p_destino or administrador<>a)) then raise exception 'Identificador de operacao ja utilizado' using errcode='22023';end if;
  select count(*),count(*) filter(where era_responsavel),count(*) filter(where era_participante) into n,r,part from private.scc_transferencias_tarefas where lote=p_lote;
  return jsonb_build_object('tarefas',n,'responsaveis',r,'participacoes',part,'repetido',true);
 end if;
 perform 1 from public.perfis where id in (p_origem,p_destino) order by id for update;
 select * into origem from public.perfis where id=p_origem and excluido_em is null;
 if not found then raise exception 'Origem indisponivel' using errcode='22023';end if;
 select * into destino from public.perfis where id=p_destino and ativo and not troca_senha_pendente and excluido_em is null and papel in ('admin','producao');
 if not found then raise exception 'Destino deve ser colaborador ativo com acesso ao Kanban' using errcode='22023';end if;
 -- Serializa as mudancas de etapa, responsavel e participantes durante a operacao.
 lock table public.tarefa_etapas in share mode;
 lock table public.tarefas_producao,public.tarefa_participantes in share row exclusive mode;
 atual:=private.scc_tarefas_transferiveis(p_origem);
 if atual is distinct from p_previa then raise exception 'As tarefas mudaram desde a previa. Atualize e revise novamente.' using errcode='40001';end if;
 n:=jsonb_array_length(atual);
 if n=0 then raise exception 'Nao existem tarefas pendentes para transferir' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(atual) loop
  tid:=(item->>'id')::uuid;
  insert into private.scc_transferencias_tarefas(lote,tarefa_id,origem,destino,administrador,nome_origem,nome_destino,era_responsavel,era_participante)
  values(p_lote,tid,p_origem,p_destino,a,origem.nome,destino.nome,(item->>'responsavel')::boolean,(item->>'participante')::boolean);
  if (item->>'responsavel')::boolean then
   update public.tarefas_producao set responsavel_id=p_destino,responsavel=destino.nome,atualizado_em=now() where id=tid and responsavel_id=p_origem;
   r:=r+1;
  end if;
  if (item->>'participante')::boolean then
   insert into public.tarefa_participantes(tarefa_id,usuario_id) values(tid,p_destino) on conflict(tarefa_id,usuario_id) do nothing;
   delete from public.tarefa_participantes where tarefa_id=tid and usuario_id=p_origem;
   part:=part+1;
  end if;
  -- Trilha historica com nomes originais; nao altera autoria, comentarios, anexos ou tempos.
  insert into public.tarefa_atividades(tarefa_id,autor_id,tipo,detalhe) values(tid,a,'responsavel','Transferência administrativa de pendência: '||origem.nome||' → '||destino.nome);
 end loop;
 return jsonb_build_object('tarefas',n,'responsaveis',r,'participacoes',part,'repetido',false);
end $$;
revoke all on function scc_comunicacao_api.scc_admin_transferir_tarefas(uuid,uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function scc_comunicacao_api.scc_admin_transferir_tarefas(uuid,uuid,jsonb,uuid) to authenticated;
create function public.scc_admin_transferir_tarefas(p_origem uuid,p_destino uuid,p_previa jsonb,p_lote uuid) returns jsonb language sql security invoker set search_path='' as $$ select scc_comunicacao_api.scc_admin_transferir_tarefas(p_origem,p_destino,p_previa,p_lote) $$;
revoke all on function public.scc_admin_transferir_tarefas(uuid,uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.scc_admin_transferir_tarefas(uuid,uuid,jsonb,uuid) to authenticated;
;