import { withSupabase } from '@supabase/server'

type Papel = 'admin' | 'editor' | 'leitor' | 'opec' | 'producao'
type Acao = 'alterar_papel' | 'excluir' | 'desativar' | 'reativar' | 'alterar_email'

const resposta = (dados: Record<string, unknown>, status = 200) =>
  Response.json(dados, { status, headers: { 'Cache-Control': 'no-store' } })

function papelValido(papel: unknown): papel is Papel {
  return papel === 'admin' || papel === 'editor' || papel === 'leitor' || papel === 'opec' || papel === 'producao'
}
function uuidValido(id: unknown): id is string {
  return typeof id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return resposta({ erro: 'Método não permitido.' }, 405)

    const administradorId = ctx.userClaims?.id
    if (!uuidValido(administradorId)) return resposta({ erro: 'Sessão inválida.' }, 401)

    const { data: administrador, error: erroAdministrador } = await ctx.supabaseAdmin
      .from('perfis').select('papel, ativo, troca_senha_pendente')
      .eq('id', administradorId).maybeSingle()

    if (erroAdministrador || administrador?.papel !== 'admin' ||
        administrador.ativo !== true || administrador.troca_senha_pendente !== false) {
      return resposta({ erro: 'Somente administradores ativos podem gerenciar contas.' }, 403)
    }

    const entrada: unknown = await req.json().catch(() => null)
    if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) {
      return resposta({ erro: 'Requisição inválida.' }, 400)
    }
    const dados = entrada as Record<string, unknown>
    const usuario_id = dados.usuario_id
    const acao = dados.acao
    if (!uuidValido(usuario_id) ||
        (acao !== 'alterar_papel' && acao !== 'excluir' && acao !== 'desativar' && acao !== 'reativar' && acao !== 'alterar_email')) {
      return resposta({ erro: 'Ação ou usuário inválido.' }, 400)
    }

    if (usuario_id === administradorId) {
      return resposta({ erro: 'Não é permitido alterar ou excluir a própria conta administrativa.' }, 403)
    }

    const { data: usuario, error: erroUsuario } = await ctx.supabaseAdmin
      .from('perfis')
      .select('id, nome, papel, ativo, troca_senha_pendente, excluido_em')
      .eq('id', usuario_id)
      .maybeSingle()

    if (erroUsuario || !usuario) return resposta({ erro: 'Conta não encontrada.' }, 404)

    if (usuario.excluido_em) {
      if (acao === 'excluir' && dados.confirmacao === usuario.nome) return resposta({ ok: true, mensagem: 'Conta já excluída; histórico preservado.', usuario_id })
      return resposta({ erro: 'Esta conta foi excluída definitivamente. Crie um novo acesso.' }, 409)
    }

    if (acao === 'alterar_email') {
      if (usuario.papel === 'admin') return resposta({ erro: 'E-mails de contas administrativas devem ser alterados pelo procedimento seguro de administração.' }, 403)
      const email = typeof dados.email === 'string' ? dados.email.trim().toLowerCase() : ''
      const anterior = typeof dados.email_anterior === 'string' ? dados.email_anterior.trim().toLowerCase() : ''
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /[\x00-\x1f\x7f]/.test(email) || dados.confirmacao !== 'ALTERAR EMAIL') {
        return resposta({ erro: 'Informe um e-mail válido e confirme a titularidade do novo endereço.' }, 400)
      }
      const { data: atual, error: erroAuth } = await ctx.supabaseAdmin.auth.admin.getUserById(usuario_id)
      if (erroAuth || !atual?.user) return resposta({ erro: 'Não foi possível consultar a conta de autenticação.' }, 409)
      const emailAtual = (atual.user.email ?? '').toLowerCase()
      if (emailAtual === email) return resposta({ ok:true, mensagem:'E-mail já atualizado.', email })
      if (emailAtual !== anterior) return resposta({ erro:'O endereço mudou em outra sessão. Atualize a lista.' },409)
      const { count, error: erroConvite } = await ctx.supabaseAdmin.from('convites_ativacao').select('usuario_id',{count:'exact',head:true}).eq('usuario_id',usuario_id).gt('expira_em',new Date().toISOString())
      if (erroConvite || (count ?? 0)>0) return resposta({ erro:'Não foi possível liberar a troca: revise o convite de ativação vigente antes de alterar o e-mail.' },409)
      // A API Auth valida unicidade e atualiza a identidade de login. A confirmação
      // administrativa é explícita, pois o endereço passa a receber recuperação de acesso.
      const { data: alterado, error } = await ctx.supabaseAdmin.auth.admin.updateUserById(usuario_id,{ email, email_confirm:true })
      if (error || alterado?.user?.email?.toLowerCase() !== email) {
        if (error?.code === 'email_exists' || error?.code === 'user_already_exists') return resposta({ erro:'Este e-mail já está cadastrado em outra conta.' },409)
        return resposta({ erro:'Não foi possível confirmar a troca do e-mail. Verifique se o endereço já está em uso e atualize a lista.' },409)
      }
      return resposta({ ok:true,mensagem:'E-mail de acesso atualizado. O colaborador deve usar o novo endereço no próximo login.',email })
    }

    // O último administrador ativo jamais pode perder o acesso. O banco possui
    // uma segunda camada de proteção por trigger (migração 06).
    if (usuario.papel === 'admin' &&
      (acao === 'excluir' || acao === 'desativar' ||
        (acao === 'alterar_papel' && dados.papel !== 'admin'))) {
      const { count, error } = await ctx.supabaseAdmin.from('perfis')
        .select('id', { count: 'exact', head: true })
        .eq('papel', 'admin').eq('ativo', true).eq('troca_senha_pendente', false)
      if (error || (count ?? 0) <= 1) {
        return resposta({ erro: 'Não é possível remover o último administrador ativo.' }, 409)
      }
    }

    if (acao === 'alterar_papel') {
      const papel = dados.papel
      if (!papelValido(papel) || papel === usuario.papel) {
        return resposta({ erro: 'Selecione um perfil de acesso diferente.' }, 400)
      }
      if (papel === 'admin' && (!usuario.ativo || usuario.troca_senha_pendente)) {
        return resposta({ erro: 'Ative e conclua o primeiro acesso antes de conceder administrador.' }, 409)
      }
      const confirmacao = papel === 'admin' ? 'CONCEDER ADMIN' : 'ALTERAR PERMISSAO'
      if (dados.confirmacao !== confirmacao) return resposta({ erro: 'Confirmação não recebida.' }, 400)

      const { data: atualizado, error } = await ctx.supabaseAdmin.from('perfis')
        .update({ papel })
        .eq('id', usuario_id)
        .eq('papel', usuario.papel)
        .select('id, papel')
        .maybeSingle()
      if (error || !atualizado) return resposta({ erro: 'A permissão não foi alterada. Recarregue a lista.' }, 409)
      return resposta({ ok: true, mensagem: 'Permissão atualizada.', usuario_id, papel: atualizado.papel })
    }

    if (acao === 'desativar' || acao === 'reativar') {
      if (dados.confirmacao !== (acao === 'desativar' ? 'DESATIVAR' : 'REATIVAR')) {
        return resposta({ erro: 'Confirmação necessária.' }, 400)
      }
      const ativo = acao === 'reativar'
      if (usuario.ativo === ativo) return resposta({ erro: 'O usuário já está nesta situação.' }, 409)
      const { data: atualizado, error } = await ctx.supabaseAdmin.from('perfis')
        .update({ ativo })
        .eq('id', usuario_id)
        .eq('ativo', !ativo)
        .select('id, ativo').maybeSingle()
      if (error || !atualizado) return resposta({ erro: 'Não foi possível atualizar a situação.' }, 409)
      return resposta({ ok: true, mensagem: ativo ? 'Conta reativada.' : 'Acesso da conta desativado.', usuario_id, ativo })
    }

    // EXCLUSÃO DEFINITIVA: sempre exigir nome exato digitado pelo administrador.
    if (acao === 'excluir') {
      if (dados.confirmacao !== usuario.nome) {
        return resposta({ erro: 'Digite o nome exato do usuário para confirmar a exclusão.' }, 400)
      }

      // Desabilitar o acesso antes da exclusão Auth. Mantemos o UUID de autoria
      // e os registros vinculados: a exclusão física destruiria a integridade.
      const { data: bloqueado, error: erroBloqueio } = await ctx.supabaseAdmin.from('perfis')
        .update({ ativo: false }).eq('id', usuario_id).eq('ativo', usuario.ativo)
        .eq('nome', usuario.nome).is('excluido_em', null).select('id').maybeSingle()
      if (erroBloqueio || !bloqueado) return resposta({ erro: 'Não foi possível bloquear a conta. Atualize a lista e tente novamente.' }, 409)

      // Exclusão irreversível do login no Auth, preservando a identidade técnica
      // utilizada pelos registros históricos. Não remover arquivos ou comentários.
      const { error: erroExclusao } = await ctx.supabaseAdmin.auth.admin.deleteUser(usuario_id, true)
      const { data: arquivado, error: erroArquivo } = await ctx.supabaseAdmin.from('perfis')
        .select('ativo, excluido_em').eq('id', usuario_id).maybeSingle()
      if (erroArquivo || !arquivado?.excluido_em || arquivado.ativo) {
        console.error('scc_exclusao_usuario', { codigo: erroExclusao?.code ?? 'arquivo_nao_confirmado' })
        return resposta({ erro: 'A conta está desativada, mas a exclusão do login não foi confirmada. Tente novamente. Nenhum histórico foi removido.' }, 409)
      }
      return resposta({ ok: true, mensagem: 'Conta excluída definitivamente do acesso. Histórico preservado.', usuario_id })
    }

    return resposta({ erro: 'Ação não suportada.' }, 400)
  }),
}
