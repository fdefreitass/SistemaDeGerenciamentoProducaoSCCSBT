create function scc_comunicacao_api.scc_admin_vinculos_usuario(p_usuario uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare resultado jsonb;
begin
 if auth.uid() is null or private.papel_atual() is distinct from 'admin' then raise exception 'Acesso restrito' using errcode='42501';end if;
 if not exists(select 1 from public.perfis p where p.id=p_usuario and p.excluido_em is null) then raise exception 'Conta indisponivel' using errcode='22023';end if;
 with tarefas as (
 select t.id,t.criado_por,t.responsavel_id,coalesce(e.concluida,false) as concluida,
 exists(select 1 from public.tarefa_participantes tp where tp.tarefa_id=t.id and tp.usuario_id=p_usuario) as participante
 from public.tarefas_producao t left join public.tarefa_etapas e on e.id=t.etapa
 where t.criado_por=p_usuario or t.responsavel_id=p_usuario or exists(select 1 from public.tarefa_participantes tp where tp.tarefa_id=t.id and tp.usuario_id=p_usuario)
 or exists(select 1 from public.tarefa_comentarios c where c.tarefa_id=t.id and c.autor_id=p_usuario)
 or exists(select 1 from public.tarefa_atividades a where a.tarefa_id=t.id and a.autor_id=p_usuario)
 or exists(select 1 from public.tarefa_anexos a where a.tarefa_id=t.id and a.autor_id=p_usuario)
 or exists(select 1 from public.tarefa_tempos a where a.tarefa_id=t.id and a.usuario_id=p_usuario)
 ), materiais as (
 select m.id,m.criado_por,exists(select 1 from public.material_responsaveis r where r.material_id=m.id and r.usuario_id=p_usuario) as responsavel
 from public.materiais m where m.criado_por=p_usuario or exists(select 1 from public.material_responsaveis r where r.material_id=m.id and r.usuario_id=p_usuario)
 )
 select jsonb_build_object(
 'tarefas',(select count(*) from tarefas),
 'tarefas_criadas',(select count(*) from tarefas where criado_por=p_usuario),
 'tarefas_concluidas',(select count(*) from tarefas where concluida),
 'tarefas_abertas',(select count(*) from tarefas where not concluida and (responsavel_id=p_usuario or participante)),
 'materiais',(select count(*) from materiais),
 'materiais_criados',(select count(*) from materiais where criado_por=p_usuario),
 'materiais_atribuidos',(select count(*) from materiais where responsavel),
 'comentarios',(select count(*) from public.tarefa_comentarios where autor_id=p_usuario),
 'atividades_tarefa',(select count(*) from public.tarefa_atividades where autor_id=p_usuario),
 'anexos',(select count(*) from public.tarefa_anexos where autor_id=p_usuario),
 'tempos',(select count(*) from public.tarefa_tempos where usuario_id=p_usuario),
 'atividades_producao',(select count(*) from public.atividades_producao a where a.criado_por=p_usuario or exists(select 1 from public.atividade_producao_participantes ap where ap.atividade_id=a.id and ap.usuario_id=p_usuario)),
 'historico_materiais',(select count(*) from public.historico_materiais where usuario_id=p_usuario),
 'solicitacoes',(select count(*) from public.solicitacoes_grade where solicitante_id=p_usuario or revisado_por=p_usuario),
 'revisoes',(select count(*) from public.revisoes_solicitacao_grade where autor_id=p_usuario or revisado_por=p_usuario),
 'secoes',(select count(*) from public.secoes where criado_por=p_usuario),
 'padronizacoes',(select count(*) from public.padronizacoes where criado_por=p_usuario),
 'historico_padronizacoes',(select count(*) from public.padronizacoes_historico where alterado_por=p_usuario),
 'uploads',(select count(*) from public.envios_drive where usuario_id=p_usuario),
 'notificacoes_central',(select count(*) from public.notificacoes_central where usuario_id=p_usuario),
 'notificacoes_tarefa',(select count(*) from public.tarefa_notificacoes where usuario_id=p_usuario)
 ) into resultado;
 return resultado;
end $$;
revoke all on function scc_comunicacao_api.scc_admin_vinculos_usuario(uuid) from public,anon,authenticated;
grant execute on function scc_comunicacao_api.scc_admin_vinculos_usuario(uuid) to authenticated;
create function public.scc_admin_vinculos_usuario(p_usuario uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select scc_comunicacao_api.scc_admin_vinculos_usuario(p_usuario) $$;
revoke all on function public.scc_admin_vinculos_usuario(uuid) from public,anon,authenticated;
grant execute on function public.scc_admin_vinculos_usuario(uuid) to authenticated;;