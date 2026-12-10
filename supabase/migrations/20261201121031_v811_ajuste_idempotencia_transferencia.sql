CREATE OR REPLACE FUNCTION scc_comunicacao_api.scc_admin_transferir_tarefas(p_origem uuid, p_destino uuid, p_previa jsonb, p_lote uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '5s'
AS $function$
declare a uuid:=auth.uid(); origem public.perfis; destino public.perfis; atual jsonb; item jsonb; tid uuid; n integer; r integer:=0; part integer:=0;
begin
 if a is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_origem is null or p_destino is null or p_origem=a or p_origem=p_destino or p_lote is null or p_previa is null or jsonb_typeof(p_previa)<>'array' then raise exception 'Dados de transferencia invalidos' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(70163010);
 -- O mesmo identificador pode ser consultado novamente apos falha de rede, sem transferir duas vezes.
 if exists(select 1 from private.scc_transferencias_tarefas where lote=p_lote) then
  if exists(select 1 from private.scc_transferencias_tarefas x where x.lote=p_lote and (x.origem<>p_origem or x.destino<>p_destino or x.administrador<>a)) then raise exception 'Identificador de operacao ja utilizado' using errcode='22023';end if;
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
end $function$
;;