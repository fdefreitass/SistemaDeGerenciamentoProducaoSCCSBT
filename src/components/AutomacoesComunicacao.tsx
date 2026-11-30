import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Bell, Mail, LockKeyhole, RefreshCw, Save, FileCheck2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { eventos, type Modelo } from '../../supabase/functions/scc-email-teste/modelo'

type Regra = { evento: Modelo['evento']; habilitado: boolean; publico: string; revisao_publicada: number|null; assunto_publicado: string|null; mensagem_publicada: string|null; botao_publicado: string|null; publicado_em: string|null; revisao: number }
const campos='evento,habilitado,publico,revisao_publicada,assunto_publicado,mensagem_publicada,botao_publicado,publicado_em,revisao'
const publicos={evento:'Destinatários originais do evento',producao:'Somente Produção',opec:'Somente OPEC',master:'Somente Master',admin:'Somente administradores'}
const outros=[['demanda_producao','Demanda de produção'],['entrada_pendente','Entrada pendente'],['material_adicionado','Material adicionado'],['material_alterado','Material alterado'],['material_excluido','Material excluído'],['material_pendente','Material pendente'],['tarefa_checklist','Checklist da tarefa'],['tarefa_comentario','Comentário na tarefa'],['tarefa_etapa','Etapa da tarefa'],['tarefa_participante','Participante da tarefa'],['tarefa_prazo','Prazo da tarefa'],['tarefa_prioridade','Prioridade da tarefa'],['tarefa_responsavel','Responsável da tarefa']]
const botao='inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-white/75 hover:bg-white/10 disabled:opacity-40'
function permitido(m:Modelo){return [m.assunto,m.mensagem,m.botao].every(t=>!/[{}]/.test(t.replace(/\{\{(sistema|evento)\}\}/g,'')))}
export default function AutomacoesComunicacao(){
 const {perfil}=useAuth()
 const [regras,setRegras]=useState<Regra[]>([])
 const [modelos,setModelos]=useState<Modelo[]>([])
 const [editadas,setEditadas]=useState<Record<string,{habilitado:boolean;publico:string}>>({})
 const [carregando,setCarregando]=useState(true)
 const [ocupado,setOcupado]=useState(false)
 const [erro,setErro]=useState('')
 const [feedback,setFeedback]=useState('')
 const [confirmar,setConfirmar]=useState<string|null>(null)
 const admin=perfil?.ativo&&perfil.papel==='admin'&&perfil.troca_senha_pendente===false
 async function carregar(){
  if(!supabase||!admin)return
  setCarregando(true);setErro('');setFeedback('');setConfirmar(null)
  try{
   const [r,m]=await Promise.all([supabase.from('scc_regras_email').select(campos).order('evento'),supabase.from('scc_modelos_email').select('evento,assunto,mensagem,botao,revisao,atualizado_em').order('evento')])
   if(r.error||m.error||r.data?.length!==4||m.data?.length!==4)throw Error('Regras ou modelos indisponíveis.')
   setRegras(r.data as Regra[]);setModelos(m.data as Modelo[]);setEditadas({})
  }catch{setErro('Não foi possível consultar as automações.');setRegras([]);setModelos([])}
  finally{setCarregando(false)}
 }
 useEffect(()=>{void carregar()},[perfil?.id])
 function alterar(r:Regra,v:Partial<{habilitado:boolean;publico:string}>){
  setEditadas(e=>({...e,[r.evento]:{...(e[r.evento]??{habilitado:r.habilitado,publico:r.publico}),...v}}));setErro('');setFeedback('');setConfirmar(null)
 }
 async function salvar(r:Regra,publicar:boolean){
  if(!supabase||!admin||!perfil?.id||ocupado)return
  const ed=editadas[r.evento]??{habilitado:r.habilitado,publico:r.publico}
  const m=modelos.find(a=>a.evento===r.evento)
  if(publicar&&(!m||!permitido(m)))return
  if(publicar&&confirmar!==r.evento){setConfirmar(r.evento);setErro('');setFeedback('');return}
  if(ed.habilitado&&!r.revisao_publicada&&!publicar){setErro('Publique um modelo antes de habilitar esta regra.');return}
  setOcupado(true);setConfirmar(null);setErro('');setFeedback('')
  try{
   const valores={habilitado:ed.habilitado,publico:ed.publico,revisao:r.revisao+1,atualizado_em:new Date().toISOString()}
   let publicacao={}
   if(publicar&&m){
    const {data:atual,error}=await supabase.from('scc_modelos_email').select('evento,assunto,mensagem,botao,revisao,atualizado_em').eq('evento',m.evento).eq('revisao',m.revisao).maybeSingle()
    if(error||!atual||!permitido(atual as Modelo))throw Error('O rascunho mudou. Atualize a tela antes de publicar.')
    const modelo=atual as Modelo
    publicacao={revisao_publicada:modelo.revisao,assunto_publicado:modelo.assunto,mensagem_publicada:modelo.mensagem,botao_publicado:modelo.botao,publicado_em:new Date().toISOString(),publicado_por:perfil.id}
   }
   const {data,error}=await supabase.from('scc_regras_email').update({...valores,...publicacao}).eq('evento',r.evento).eq('revisao',r.revisao).select(campos).maybeSingle()
   if(error||!data)throw Error('Não foi possível salvar. A regra pode ter sido alterada; atualize e tente novamente.')
   setRegras(rs=>rs.map(a=>a.evento===r.evento?data as Regra:a))
   setEditadas(ed=>{const copia={...ed};delete copia[r.evento];return copia})
   setFeedback(publicar?'Modelo publicado para uso futuro. Nenhum e-mail enviado.':'Regra salva. A trava geral de envio permanece separada.')
  }catch(e){setErro(e instanceof Error?e.message:'Falha ao salvar.')}
  finally{setOcupado(false)}
 }
 if(!admin)return null
 return <section className="mt-4 rounded-2xl border border-white/10 bg-[#1f1f1f] p-4 sm:p-6">
  <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-extrabold scc-ux-section-title">Automações de comunicação</h2><p className="mt-2 text-xs leading-5 text-white/55">Configure eventos, público e versão publicada. A regra é aplicada quando a notificação original é criada.</p></div><button type="button" disabled={ocupado||carregando} onClick={()=>void carregar()} className={botao}><RefreshCw size={15}/> Atualizar</button></div>
  <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#e2fa00]/20 bg-[#e2fa00]/5 p-4"><LockKeyhole size={19} className="shrink-0 text-[#e2fa00]"/><div><p className="text-sm font-bold">Envio geral protegido</p><p className="mt-1 text-xs leading-5 text-white/65">Esta página não libera o envio automático. A autorização global e a auditoria são independentes. As notificações internas existentes permanecem ativas para preservar o fluxo operacional.</p></div></div>
  {carregando?<p className="py-8 text-sm text-white/50">Carregando regras…</p>:<div className="mt-4 space-y-3">
   {regras.map(r=>{
    const ed=editadas[r.evento]??r
    const m=modelos.find(a=>a.evento===r.evento)
    const sujo=ed.habilitado!==r.habilitado||ed.publico!==r.publico
    const podePublicar=Boolean(m&&permitido(m)&&m.revisao!==r.revisao_publicada)
    return <article key={r.evento} className="rounded-xl border border-white/10 bg-[#101010] p-4">
     <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">{eventos[r.evento]}</h3><span className="rounded-lg bg-white/5 px-2.5 py-1 text-[11px] text-white/60">{r.habilitado?'Regra habilitada':'Regra desativada'}</span></div>
     <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <div className="flex items-center gap-2 text-xs text-white/70"><Bell size={17} className="text-[#e2fa00]"/> Notificação interna · mantida ativa</div>
      <label className="flex items-center gap-2 text-xs text-white/80"><Mail size={17}/><input type="checkbox" checked={ed.habilitado} disabled={ocupado||!r.revisao_publicada} onChange={e=>alterar(r,{habilitado:e.target.checked})} className="accent-[#e2fa00]"/> Habilitar regra de e-mail</label>
      <label className="block text-xs text-white/65 sm:col-span-2">Público elegível<select value={ed.publico} disabled={ocupado} onChange={e=>alterar(r,{publico:e.target.value})} className="mt-2 w-full rounded-xl border border-white/15 bg-[#1f1f1f] px-3 py-3 text-sm text-white">{Object.entries(publicos).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><span className="mt-1 block text-white/45">Somente restringe os destinatários já definidos pelo evento. Nunca adiciona pessoas externas ao fluxo.</span></label>
     </div>
     <div className="mt-4 rounded-xl border border-white/10 p-3"><p className="flex items-center gap-2 text-xs font-bold"><FileCheck2 size={15}/> Modelo publicado: {r.revisao_publicada===null?'Nenhum':'Revisão '+r.revisao_publicada}</p><p className="mt-1 text-xs text-white/50">Rascunho atual: revisão {m?.revisao??'—'}</p>{r.assunto_publicado&&<p className="mt-2 break-words text-sm">{r.assunto_publicado}</p>}{m&&!permitido(m)&&<p className="mt-2 text-xs text-amber-300">Este rascunho usa dados demonstrativos não autorizados para e-mails operacionais. Utilize apenas as variáveis sistema e evento.</p>}
      {confirmar===r.evento&&<p role="status" className="mt-2 text-xs text-amber-200">Publicar a revisão {m?.revisao} e salvar o público selecionado? Isso não envia mensagens.</p>}
      <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={ocupado||!podePublicar} onClick={()=>void salvar(r,true)} className={botao}>{confirmar===r.evento?'Confirmar publicação':'Publicar rascunho'}</button>{confirmar===r.evento&&<button type="button" onClick={()=>setConfirmar(null)} className={botao}>Cancelar</button>}<Link to="/comunicacao?aba=modelos" className={botao}>Editar modelo</Link></div>
     </div>
     <button type="button" disabled={ocupado||!sujo} onClick={()=>void salvar(r,false)} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#e2fa00] px-4 py-3 text-xs font-bold text-black disabled:opacity-40"><Save size={15}/> Salvar regra</button>
    </article>
   })}
  </div>}
  {erro&&<p role="alert" className="mt-4 rounded-xl bg-red-400/10 p-3 text-sm text-red-200">{erro}</p>}
  {feedback&&<p role="status" className="mt-4 rounded-xl bg-emerald-400/10 p-3 text-sm text-emerald-300">{feedback}</p>}
  <details className="mt-5 rounded-xl border border-white/10 bg-[#101010] p-4"><summary className="cursor-pointer text-sm font-bold">Outros 13 eventos internos</summary><p className="mt-2 text-xs text-white/55">Continuam no sino. Não possuem modelo nem rota de e-mail nesta etapa.</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{outros.map(([id,nome])=><div key={id} className="flex items-center gap-2 rounded-lg bg-white/5 p-2 text-xs text-white/65"><Bell size={14}/>{nome}</div>)}</div></details>
 </section>
}
