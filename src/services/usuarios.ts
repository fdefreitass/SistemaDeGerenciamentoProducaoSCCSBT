
import { obterSupabase } from '../lib/supabase'
import type { Papel } from '../types/materiais'

export type UsuarioResumo = {
  id: string
  nome: string
  email: string | null
  papel: Papel
  ativo: boolean
  criado_em: string
  troca_senha_pendente: boolean
}

export async function listarUsuarios(): Promise<UsuarioResumo[]> {
  const { data, error } = await obterSupabase()
    .rpc('scc_admin_listar_usuarios')

  if (error) {
    throw new Error('Não foi possível consultar os usuários.')
  }

  if (!Array.isArray(data)) throw new Error('Lista de usuários indisponível.')
  return data as UsuarioResumo[]
}


export async function redefinirSenhaUsuario(usuarioId: string): Promise<string> {
  const { data, error } = await obterSupabase().functions.invoke<{
    ok?: boolean
    erro?: string
    senha_provisoria?: string
  }>('redefinir-senha-usuario', {
    body: { usuario_id: usuarioId },
  })
  if (error || !data?.ok || !data.senha_provisoria) {
    const status = error?.context instanceof Response ? error.context.status : 0
    throw new Error(
      status === 403 ? 'Ação não autorizada. A redefinição de contas administrativas é proibida.' :
      status === 404 ? 'Colaborador não encontrado.' :
      'Não foi possível redefinir a senha. Verifique a função administrativa.'
    )
  }
  return data.senha_provisoria
}

export type AcaoGerenciamento = 'alterar_papel' | 'excluir' | 'desativar' | 'reativar'

export async function gerenciarUsuario(
  usuarioId: string,
  acao: AcaoGerenciamento,
  confirmacao: string,
  papel?: Papel,
): Promise<{ mensagem: string }> {
  const { data, error } = await obterSupabase().functions.invoke<{
    ok?: boolean
    erro?: string
    mensagem?: string
  }>('gerenciar-usuario', {
    body: { usuario_id: usuarioId, acao, confirmacao, ...(papel ? { papel } : {}) },
  })

  if (error || !data?.ok) {
    let mensagem = data?.erro
    if (error?.context instanceof Response) {
      try {
        const corpo: unknown = await error.context.clone().json()
        if (corpo && typeof corpo === 'object' && 'erro' in corpo &&
          typeof (corpo as { erro: unknown }).erro === 'string') {
          mensagem = (corpo as { erro: string }).erro
        }
      } catch {
        // Não assumir que todas as respostas de erro são JSON.
      }
    }
    throw new Error(mensagem || 'A operação não pôde ser concluída. Verifique sua autorização e tente novamente.')
  }
  return { mensagem: data.mensagem ?? 'Operação concluída.' }
}

export async function renomearUsuario(usuarioId: string, anterior: string, nome: string): Promise<string> {
  const {data,error}=await obterSupabase().rpc('scc_admin_renomear_usuario',{p_usuario:usuarioId,p_anterior:anterior,p_nome:nome.trim()})
  if(error || typeof data!=='string') throw new Error(error?.message || 'Não foi possível atualizar o nome.')
  return data
}

export const camposVinculos = ['tarefas','tarefas_criadas','tarefas_concluidas','tarefas_abertas','materiais','materiais_criados','materiais_atribuidos','comentarios','atividades_tarefa','anexos','tempos','atividades_producao','historico_materiais','solicitacoes','revisoes','secoes','padronizacoes','historico_padronizacoes','uploads','notificacoes_central','notificacoes_tarefa'] as const
export type VinculosUsuario = Record<typeof camposVinculos[number],number>
export async function consultarVinculosUsuario(usuarioId:string):Promise<VinculosUsuario>{
 const {data,error}=await obterSupabase().rpc('scc_admin_vinculos_usuario',{p_usuario:usuarioId})
 if(error||!data||typeof data!=='object'||camposVinculos.some(c=>typeof data[c]!=='number'||!Number.isSafeInteger(data[c])||data[c]<0))throw new Error('Não foi possível consultar os vínculos. Atualize a análise antes de excluir.')
 return data as VinculosUsuario
}

export type TarefaTransferivel={id:string;titulo:string;etapa:string;responsavel:boolean;participante:boolean}
export type ResultadoTransferencia={tarefas:number;responsaveis:number;participacoes:number;repetido:boolean}
export async function consultarTransferenciaUsuario(origem:string):Promise<TarefaTransferivel[]>{
 const {data,error}=await obterSupabase().rpc('scc_admin_previa_transferencia',{p_origem:origem})
 if(error||!Array.isArray(data)||data.some(t=>!t||typeof t.id!=='string'||typeof t.titulo!=='string'||typeof t.etapa!=='string'||typeof t.responsavel!=='boolean'||typeof t.participante!=='boolean'))throw new Error('Não foi possível carregar as tarefas pendentes.')
 return data as TarefaTransferivel[]
}
export async function transferirPendenciasUsuario(origem:string,destino:string,previa:TarefaTransferivel[],lote:string):Promise<ResultadoTransferencia>{
 const {data,error}=await obterSupabase().rpc('scc_admin_transferir_tarefas',{p_origem:origem,p_destino:destino,p_previa:previa,p_lote:lote})
 if(error||!data||typeof data.tarefas!=='number')throw new Error(error?.message||'Resultado não confirmado. Repita a mesma operação para consultar sem duplicar.')
 return data as ResultadoTransferencia
}

export async function alterarEmailUsuario(usuarioId:string,anterior:string|null,email:string):Promise<string>{
 const {data,error}=await obterSupabase().functions.invoke<{ok?:boolean;erro?:string;email?:string}>('gerenciar-usuario',{body:{usuario_id:usuarioId,acao:'alterar_email',email_anterior:anterior??'',email:email.trim().toLowerCase(),confirmacao:'ALTERAR EMAIL'}})
 if(error||!data?.ok||typeof data.email!=='string'){
  let mensagem=data?.erro
  if(error?.context instanceof Response){try{const corpo=await error.context.clone().json();if(typeof corpo?.erro==='string')mensagem=corpo.erro}catch{/* resposta não JSON */}}
  throw new Error(mensagem||'Não foi possível confirmar a troca do e-mail. Atualize a lista antes de tentar novamente.')
 }
 return data.email
}
