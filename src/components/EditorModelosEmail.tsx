import { useEffect, useRef, useState } from 'react'
import { Mail, Save, RefreshCw, Eye } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { eventos, variaveis, caixaTeste, renderizarTeste, validar, type Modelo } from '../../supabase/functions/scc-email-teste/modelo'
const campo='mt-2 w-full rounded-xl border border-white/15 bg-[#101010] px-3 py-3 text-sm text-white outline-none focus:border-[#e2fa00]'
const botao='inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-white/75 hover:bg-white/10 disabled:opacity-40'
const campos='evento,assunto,mensagem,botao,revisao,atualizado_em'
export default function EditorModelosEmail() {
 const [lista,setLista]=useState<Modelo[]>([])
 const [rascunho,setRascunho]=useState<Modelo|null>(null)
 const [carregando,setCarregando]=useState(true)
 const [ocupado,setOcupado]=useState(false)
 const [erro,setErro]=useState('')
 const [feedback,setFeedback]=useState('')
 const [confirmar,setConfirmar]=useState(false)
 const [mobile,setMobile]=useState(false)
 const ativo=useRef(true)
 const original=lista.find(m=>m.evento===rascunho?.evento)
 const alterado=Boolean(rascunho&&original&&(['assunto','mensagem','botao'] as const).some(k=>rascunho[k]!==original[k]))
 const invalido=rascunho?validar(rascunho):''
 async function carregar(){
  if(!supabase)return
  setCarregando(true);setErro('');setFeedback('');setConfirmar(false)
  try{
   const {data,error}=await supabase.from('scc_modelos_email').select(campos).order('evento')
   if(error||!data?.length)throw Error('Sem modelos disponíveis')
   if(!ativo.current)return
   const modelos=data as Modelo[]
   setLista(modelos);setRascunho(modelos[0])
  }catch{if(ativo.current){setLista([]);setRascunho(null);setErro('Não foi possível carregar os modelos. Confira sua permissão e tente novamente.')}}
  finally{if(ativo.current)setCarregando(false)}
 }
 useEffect(()=>{ativo.current=true;void carregar();return()=>{ativo.current=false}},[])
 function editar(k:'assunto'|'mensagem'|'botao',v:string){setRascunho(m=>m?{...m,[k]:v}:m);setConfirmar(false);setFeedback('');setErro('')}
 async function salvar(){
  if(!supabase||!rascunho||!original||invalido||!alterado||ocupado)return
  setOcupado(true);setErro('');setFeedback('');setConfirmar(false)
  try{
   const {data,error}=await supabase.from('scc_modelos_email').update({assunto:rascunho.assunto.trim(),mensagem:rascunho.mensagem.trim(),botao:rascunho.botao.trim(),revisao:original.revisao+1,atualizado_em:new Date().toISOString()}).eq('evento',original.evento).eq('revisao',original.revisao).select(campos).maybeSingle()
   if(error||!data)throw Error('Não foi possível salvar. O modelo pode ter sido alterado por outro administrador; descarte as alterações e recarregue antes de repetir.')
   if(!ativo.current)return
   const m=data as Modelo
   setLista(l=>l.map(a=>a.evento===m.evento?m:a));setRascunho(m);setFeedback('Rascunho salvo. Nenhum disparo automático foi alterado.')
  }catch(e){if(ativo.current)setErro(e instanceof Error?e.message:'Falha ao salvar.')}
  finally{if(ativo.current)setOcupado(false)}
 }
 async function testar(){
  if(!supabase||!rascunho||alterado||invalido||ocupado)return
  if(!confirmar){setConfirmar(true);setErro('');setFeedback('');return}
  setOcupado(true);setConfirmar(false);setErro('');setFeedback('')
  try{
   const {data,error}=await supabase.functions.invoke('scc-email-teste',{body:{evento:rascunho.evento,revisao:rascunho.revisao,confirmar:true}})
   if(error||data?.aceito!==true){
    let msg='Teste não confirmado. Confira a caixa institucional antes de repetir.'
    if(error?.context instanceof Response){const json=await error.context.json().catch(()=>null);if(typeof json?.error==='string')msg=json.error}
    throw Error(msg)
   }
   if(ativo.current)setFeedback(data.auditado===false?'Gmail aceitou o teste, mas o registro de auditoria não foi confirmado. Confira a caixa institucional.':'Gmail aceitou o e-mail de teste. Confira a caixa institucional.')
  }catch(e){if(ativo.current)setErro(e instanceof Error?e.message:'Teste não confirmado.')}
  finally{if(ativo.current)setOcupado(false)}
 }
 const preview=rascunho?renderizarTeste(rascunho):null
 return <section className="mt-4 rounded-2xl border border-white/10 bg-[#1f1f1f] p-4 sm:p-6">
  <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-extrabold scc-ux-section-title">Modelos de mensagens</h2><p className="mt-2 text-xs leading-5 text-white/55">Edite rascunhos para os eventos operacionais cadastrados. Publique a versão desejada na aba Automações. Os disparos continuam protegidos pela autorização global.</p></div><button type="button" disabled={ocupado||carregando||alterado} onClick={()=>void carregar()} className={botao}><RefreshCw size={15}/> Atualizar</button></div>
  {carregando?<p className="py-8 text-sm text-white/50">Carregando modelos…</p>:rascunho&&preview?<div className="mt-5 grid min-w-0 gap-5 xl:grid-cols-2">
   <div className="min-w-0 space-y-4">
    <label className="block text-xs font-semibold text-white/70">Evento<select className={campo} value={rascunho.evento} disabled={ocupado||alterado} onChange={e=>{setRascunho(lista.find(m=>m.evento===e.target.value)??null);setConfirmar(false);setFeedback('');setErro('')}}>{lista.map(m=><option key={m.evento} value={m.evento}>{eventos[m.evento]??m.evento.replace(/_/g,' ')}</option>)}</select></label>
    <p className="text-[11px] text-white/50">Rascunho · revisão {rascunho.revisao}{alterado?' · Alterações não salvas':''}</p>
    <label className="block text-xs font-semibold text-white/70">Assunto<input value={rascunho.assunto} maxLength={180} disabled={ocupado} onChange={e=>editar('assunto',e.target.value)} className={campo}/></label>
    <label className="block text-xs font-semibold text-white/70">Corpo da mensagem<textarea value={rascunho.mensagem} maxLength={4000} rows={7} disabled={ocupado} onChange={e=>editar('mensagem',e.target.value)} className={campo}/><span className="mt-1 block text-right text-white/45">{rascunho.mensagem.length}/4000</span></label>
    <div><p className="text-xs text-white/60">Variáveis · sistema e evento podem ser publicados; as demais servem apenas ao teste</p><div className="mt-2 flex flex-wrap gap-2">{variaveis.map(v=><button key={v} type="button" disabled={ocupado||rascunho.mensagem.length+v.length+5>4000} onClick={()=>editar('mensagem',rascunho.mensagem+' {{'+v+'}}')} className={botao}>{'{{'+v+'}}'}</button>)}</div></div>
    <label className="block text-xs font-semibold text-white/70">Texto do botão<input value={rascunho.botao} maxLength={80} disabled={ocupado} onChange={e=>editar('botao',e.target.value)} className={campo}/><span className="mt-1 block text-white/45">Destino fixo: painel do SCC Produção.</span></label>
    {invalido&&<p role="alert" className="text-xs text-amber-300">{invalido}</p>}
    <div className="flex flex-wrap gap-2"><button type="button" disabled={ocupado||!alterado||Boolean(invalido)} onClick={()=>void salvar()} className="inline-flex items-center gap-2 rounded-xl bg-[#e2fa00] px-4 py-3 text-sm font-bold text-black disabled:opacity-40"><Save size={16}/> Salvar rascunho</button><button type="button" disabled={ocupado||!alterado} onClick={()=>{if(original){setRascunho(original);setConfirmar(false);setErro('');setFeedback('')}}} className={botao}>Descartar alterações</button></div>
    <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><p className="flex items-center gap-2 text-sm font-bold"><Mail size={17}/> Envio de teste</p><p className="mt-2 break-all text-xs leading-5 text-white/55">Destino exclusivo: {caixaTeste}. Apenas o rascunho salvo, com dados fictícios. Uma tentativa por janela de cinco minutos.</p>
     {confirmar&&<p role="status" className="mt-3 text-xs text-amber-200">Confirma enviar este teste para a caixa institucional?</p>}
     <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={ocupado||alterado||Boolean(invalido)} onClick={()=>void testar()} className={botao}>{ocupado?'Processando…':confirmar?'Confirmar envio de teste':'Enviar teste'}</button>{confirmar&&<button type="button" onClick={()=>setConfirmar(false)} className={botao}>Cancelar</button>}</div>
    </div>
   </div>
   <div className="min-w-0"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-bold"><Eye size={17}/> Prévia do e-mail de teste</h3><button type="button" onClick={()=>setMobile(v=>!v)} className={botao}>{mobile?'Ver desktop':'Ver celular'}</button></div><p className="mb-3 break-words text-xs text-white/65">{preview.assunto}</p><div className="rounded-xl bg-[#101010] p-2"><iframe title="Prévia do e-mail com dados de demonstração" sandbox="" srcDoc={preview.html} className="mx-auto block w-full rounded-lg bg-[#f0f0f0]" style={{height:640,maxWidth:mobile?375:undefined}}/></div><p className="mt-2 text-[11px] text-white/45">Dados ilustrativos; a aparência final pode variar conforme o aplicativo de e-mail.</p></div>
  </div>:null}
  {erro&&<p role="alert" className="mt-4 rounded-xl bg-red-400/10 p-3 text-sm text-red-200">{erro}</p>}
  {feedback&&<p role="status" className="mt-4 rounded-xl bg-emerald-400/10 p-3 text-sm text-emerald-300">{feedback}</p>}
 </section>
}
