import { obterSupabase } from '../lib/supabase'
import type { Material, Secao } from '../types/materiais'

export async function listarDados() {
  const client = obterSupabase()
  const [resultadoSecoes, resultadoMateriais] = await Promise.all([
    client.from('secoes').select('id, nome').order('nome'),
    client.from('materiais')
      .select('id, secao_id, codigo, titulo, duracao_segundos, status_grade, status_producao, link_externo, observacoes, vigencia_inicio, vigencia_fim')
      .order('codigo'),
  ])
  if (resultadoSecoes.error) throw resultadoSecoes.error
  if (resultadoMateriais.error) throw resultadoMateriais.error
  return {
    secoes: (resultadoSecoes.data ?? []) as Secao[],
    materiais: (resultadoMateriais.data ?? []) as Material[],
  }
}

export async function criarSecao(nome: string): Promise<Secao> {
  const { data, error } = await obterSupabase()
    .from('secoes').insert({ nome }).select('id, nome').single()
  if (error) throw error
  return data as Secao
}

export async function criarMaterial(
  novo: Pick<Material, 'secao_id' | 'codigo' | 'titulo' | 'duracao_segundos' | 'link_externo'> &
    Partial<Pick<Material, 'status_grade' | 'status_producao' | 'observacoes' | 'vigencia_inicio' | 'vigencia_fim'>>
): Promise<Material> {
  const { data, error } = await obterSupabase()
    .from('materiais').insert(novo)
    .select('id, secao_id, codigo, titulo, duracao_segundos, status_grade, status_producao, link_externo, observacoes, vigencia_inicio, vigencia_fim')
    .single()
  if (error) throw error
  return data as Material
}

export async function atualizarMaterial(
  id: string,
  alteracoes: Partial<Pick<Material, 'secao_id' | 'codigo' | 'titulo' | 'duracao_segundos' | 'status_grade' | 'status_producao' | 'link_externo' | 'observacoes' | 'vigencia_inicio' | 'vigencia_fim'>>
): Promise<Material> {
  const { data, error } = await obterSupabase()
      .from('materiais').update(alteracoes).eq('id', id)
    .select('id, secao_id, codigo, titulo, duracao_segundos, status_grade, status_producao, link_externo, observacoes, vigencia_inicio, vigencia_fim').single()
  if (error) throw error
  if (!data) throw new Error('Material não localizado ou operação não permitida.')
  return data as Material
}

// Nome é atualizado somente quando permitido pelas políticas RLS de seções.
export async function renomearSecao(id: string, nome: string): Promise<Secao> {
  const { data, error } = await obterSupabase()
    .from('secoes').update({ nome }).eq('id', id).select('id, nome').single()
  if (error) throw error
  return data as Secao
}

/** Exclusão permanente permitida somente a administradores pela RLS do banco.
 * Requer a migração 20261109_02_edicao_exclusao_materiais.sql.
 * Histórico é mantido mesmo após a exclusão do registro principal.
 */
export async function excluirMaterial(id: string): Promise<void> {
  const { data, error } = await obterSupabase().from('materiais')
    .delete().eq('id', id).select('id').single()
  if (error) throw error
  if (!data) throw new Error('Exclusão não permitida ou material inexistente.')
}

/**
 * Remove uma seção com segurança. Se existirem materiais, eles são movidos
 * na MESMA transação para a seção de destino. Códigos repetidos impedem tudo.
 * O servidor valida administrador ativo, não confiamos só no frontend.
 */
export async function removerSecaoSegura(secaoId: string, destinoId?: string): Promise<number> {
  const { data, error } = await obterSupabase().rpc('remover_secao_segura', {
    p_secao_id: secaoId,
    p_destino_id: destinoId ?? null,
  })
  if (error) throw error
  if (typeof data !== 'number') throw new Error('O servidor não confirmou a exclusão.')
  return data
}
