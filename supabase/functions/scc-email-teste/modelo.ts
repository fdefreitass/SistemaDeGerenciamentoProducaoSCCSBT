export const eventos: Record<string,string> = {"demanda_producao":"Demanda de produção","entrada_pendente":"Material enviado para aprovação","exclusao_pendente":"Solicitação de exclusão","material_aprovacao_pendente":"Material aguardando aprovação","material_adicionado":"Material adicionado à grade","material_alterado":"Material alterado","material_excluido":"Material excluído","material_pendente":"Material pendente","material_atribuido":"Material atribuído a você","solicitacao_decidida":"Decisão de solicitação","tarefa_atribuida":"Nova tarefa atribuída","tarefa_atividade":"Atualização de tarefa","tarefa_checklist":"Checklist da tarefa atualizado","tarefa_comentario":"Novo comentário na tarefa","tarefa_etapa":"Etapa da tarefa alterada","tarefa_mencao":"Você foi mencionado em uma tarefa","tarefa_participante":"Participantes da tarefa alterados","tarefa_prazo":"Prazo da tarefa alterado","tarefa_prioridade":"Prioridade da tarefa alterada","tarefa_responsavel":"Responsável da tarefa alterado","vigencia_proxima":"Material próximo do vencimento","vigencia_vencida":"Material com vigência vencida","aviso_interno":"Novo aviso interno"}
export type Evento = string
export type Modelo = { evento: Evento; assunto: string; mensagem: string; botao: string; revisao: number; atualizado_em: string }
const exemplos = { nome: 'Colaborador de teste', sistema: 'SCC Produção', evento: '', material: 'Material demonstrativo', programa: 'Programa de exemplo', prazo: '10/12/2026' }
export const variaveis = Object.keys(exemplos)
export const link = 'https://producaosccsbt.pages.dev/painel'
export const caixaTeste = 'drive.mktcorporativo@scc.com.br'
export function validar(m: Modelo) {
  if (m.assunto.trim().length < 3 || m.assunto.length > 180 || /[\r\n]/.test(m.assunto)) return 'Assunto: de 3 a 180 caracteres, em uma linha.'
  if (m.mensagem.trim().length < 3 || m.mensagem.length > 4000) return 'Mensagem: de 3 a 4000 caracteres.'
  if (m.botao.trim().length < 3 || m.botao.length > 80 || /[\r\n]/.test(m.botao)) return 'Botão: de 3 a 80 caracteres, em uma linha.'
  for (const texto of [m.assunto,m.mensagem,m.botao]) {
    const restante = texto.replace(/\{\{([a-z_]+)\}\}/g, (token, chave: string) => variaveis.includes(chave) ? '' : token)
    if (/[{}]/.test(restante)) return 'Há uma variável desconhecida ou malformada.'
  }
  return ''
}
const escapar = (s: string) => s.replace(/[&<>"']/g, c => (({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'} as Record<string,string>)[c] ?? c))
export function renderizarTeste(m: Modelo) {
  const valores: Record<string,string> = {...exemplos, evento: eventos[m.evento]??m.evento.replace(/_/g,' ')}
  const preencher = (t: string) => t.replace(/\{\{([a-z_]+)\}\}/g, (token, chave: string) => valores[chave] ?? token)
  const assunto = preencher(m.assunto), mensagem = preencher(m.mensagem), botao = preencher(m.botao)
  const html = '<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:0;background:#f0f0f0;font-family:Arial,sans-serif;color:#202020"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border:1px solid #ddd;border-radius:12px;overflow:hidden"><tr><td style="background:#1f1f1f;padding:26px 28px;border-bottom:4px solid #e2fa00"><div style="font-size:24px;font-weight:bold;color:#fff">SCC <span style="color:#e2fa00">Produção.</span></div><div style="font-size:11px;letter-spacing:1px;color:#ccc;margin-top:8px">CENTRAL DE NOTIFICAÇÕES · TESTE</div></td></tr><tr><td style="padding:28px;overflow-wrap:anywhere"><h1 style="font-size:23px;line-height:1.3;margin:0 0 16px">'+escapar(assunto)+'</h1><p style="font-size:15px;line-height:1.65;color:#555">'+escapar(mensagem).replace(/\r?\n/g,'<br>')+'</p><table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="background:#e2fa00;border-radius:8px"><a href="'+link+'" style="display:inline-block;padding:14px 20px;text-decoration:none;color:#111;font-weight:bold;font-size:14px">'+escapar(botao)+'</a></td></tr></table><p style="border-top:1px solid #ddd;padding-top:20px;margin-top:28px;font-size:12px;color:#666;line-height:1.5">Mensagem de teste do SCC Produção, com dados demonstrativos. Nenhuma ação operacional foi realizada.</p></td></tr></table></td></tr></table></body></html>'
  return { assunto: 'SCC Produção | [TESTE] '+assunto, html, plain: '[TESTE] '+assunto+'\n\n'+mensagem+'\n\n'+botao+': '+link+'\n\nDados demonstrativos.' }
}
