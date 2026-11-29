import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Bell, X, Check, Search, RefreshCw, Megaphone, Users, UserRound, Clock, FileCheck2, ArrowUpRight } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import { supabase } from '../lib/supabase'

type Categoria='geral'|'setor'|'individual'|'aprovacao'|'vigencia'
type Notificacao={id:string;categoria:Categoria;evento:string;titulo:string;mensagem:string;referencia_id:string|null;destino:string;criado_em:string;lida_em:string|null}
const categorias:Record<Categoria,{nome:string;cor:string;Icone:typeof Bell}>={
 geral:{nome:'Geral',cor:'#a78bfa',Icone:Megaphone},
 setor:{nome:'Setor',cor:'#60a5fa',Icone:Users},
 individual:{nome:'Individual',cor:'#34d399',Icone:UserRound},
 aprovacao:{nome:'Aprovação',cor:'#fbbf24',Icone:FileCheck2},
 vigencia:{nome:'Vigência',cor:'#f87171',Icone:Clock}
}
const campos='id,categoria,evento,titulo,mensagem,referencia_id,destino,criado_em,lida_em'
const classeBotao='rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/75 hover:bg-white/10 disabled:opacity-40'
const campo='w-full rounded-xl border border-white/15 bg-[#101010] p-3 text-sm text-white outline-none focus:border-[#e2fa00]'
const pagina=40
type PopUp={notificacao?:Notificacao; quantidade:number; inicial:boolean}
function quando(data:string){
 const diferenca=Math.max(0,Date.now()-new Date(data).getTime())
 const min=Math.floor(diferenca/60000)
 if(min<1)return 'Agora'
 if(min<60)return 'Há '+min+' min'
 const h=Math.floor(min/60)
 if(h<24)return 'Há '+h+' h'
 return new Date(data).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})
}
export default function CentralNotificacoes({usuarioId,podePublicar}:{usuarioId:string;podePublicar:boolean}){
 const navegar=useNavigate()
 const [aberta,setAberta]=useState(false)
 const [popUp,setPopUp]=useState<PopUp|null>(null)
 const painelAberto=useRef(false)
 const resumoExibido=useRef(false)
 const [lista,setLista]=useState<Notificacao[]>([])
 const [total,setTotal]=useState(0)
 const [categoria,setCategoria]=useState<Categoria|'todas'>('todas')
 const [soNaoLidas,setSoNaoLidas]=useState(false)
 const [busca,setBusca]=useState('')
 const [limite,setLimite]=useState(pagina)
 const [carregando,setCarregando]=useState(false)
 const [ocupado,setOcupado]=useState(false)
 const [erro,setErro]=useState('')
 const [compor,setCompor]=useState(false)
 const [titulo,setTitulo]=useState('')
 const [mensagem,setMensagem]=useState('')
 const [alvo,setAlvo]=useState('todos')
 const [publicado,setPublicado]=useState(false)
 const [avisoSelecionado,setAvisoSelecionado]=useState<Notificacao|null>(null)
 const requisicao=useRef(0)
 const botaoRef=useRef<HTMLButtonElement>(null)
 const painelRef=useRef<HTMLElement>(null)
 const carregar=useCallback(async()=>{
  const db=supabase;if(!db)return
  const seq=++requisicao.current
  let q=db.from('notificacoes_central').select(campos).eq('usuario_id',usuarioId)
  if(categoria!=='todas')q=q.eq('categoria',categoria)
  if(soNaoLidas)q=q.is('lida_em',null)
  const termo=busca.trim()
  if(termo)q=q.or('titulo.ilike.%'+termo.replace(/[,().%_*\\]/g,' ')+'%,mensagem.ilike.%'+termo.replace(/[,().%_*\\]/g,' ')+'%')
  const [r,c]=await Promise.all([q.order('criado_em',{ascending:false}).order('id',{ascending:false}).limit(limite),db.from('notificacoes_central').select('id',{count:'exact',head:true}).eq('usuario_id',usuarioId).is('lida_em',null)])
  if(seq!==requisicao.current)return
  if(r.error||c.error){setErro('Não foi possível atualizar as notificações.');return}
  setLista((r.data??[]) as Notificacao[]);setTotal(c.count??0);setErro('')
 },[usuarioId,categoria,soNaoLidas,busca,limite])
 const carregarRef=useRef(carregar)
 useEffect(()=>{carregarRef.current=carregar;setCarregando(true);void carregar().catch(()=>setErro('Não foi possível atualizar as notificações.')).finally(()=>setCarregando(false))},[carregar])
 useEffect(()=>{painelAberto.current=aberta;if(aberta)setPopUp(null)},[aberta])
 useEffect(()=>{
  if(!supabase)return
  const db=supabase
  let ativo=true
  let consultando=false
  let repetir=false
  let inicial=true
  let ultimaData=''
  const vistos=new Set<string>()
  async function verificarNovas(){
   if(!ativo)return
   if(consultando){repetir=true;return}
   consultando=true
   try{
    const {data,error}=await db.from('notificacoes_central').select(campos).eq('usuario_id',usuarioId).order('criado_em',{ascending:false}).order('id',{ascending:false}).limit(100)
    if(!ativo||error)return
    const recentes=(data??[]) as Notificacao[]
    const novas=inicial?[]:recentes.filter(n=>!vistos.has(n.id)&&n.criado_em>=ultimaData&&!n.lida_em)
    for(const n of recentes)vistos.add(n.id)
    if(recentes[0]&&recentes[0].criado_em>ultimaData)ultimaData=recentes[0].criado_em
    inicial=false
    if(novas.length&&!painelAberto.current){
     resumoExibido.current=true
     setPopUp(anterior=>({notificacao:novas[0],quantidade:novas.length+(anterior&&!anterior.inicial?anterior.quantidade:0),inicial:false}))
    }
   }catch{/* a proxima consulta tenta novamente */}
   finally{consultando=false;if(repetir&&ativo){repetir=false;void verificarNovas()}}
  }
  function atualizar(){
   if(!ativo)return
   void carregarRef.current().catch(()=>{if(ativo)setErro('Não foi possível atualizar as notificações.')})
   void verificarNovas()
  }
  atualizar()
  const canal=db.channel('central-notificacoes-'+usuarioId).on('postgres_changes',{event:'*',schema:'public',table:'notificacoes_central',filter:'usuario_id=eq.'+usuarioId},atualizar).subscribe(status=>{if(status==='SUBSCRIBED')atualizar()})
  const timer=window.setInterval(atualizar,10000)
  window.addEventListener('focus',atualizar)
  document.addEventListener('visibilitychange',atualizar)
  return()=>{ativo=false;requisicao.current++;window.clearInterval(timer);window.removeEventListener('focus',atualizar);document.removeEventListener('visibilitychange',atualizar);void db.removeChannel(canal)}
 },[usuarioId])
 useEffect(()=>{
  if(total<=0||resumoExibido.current)return
  resumoExibido.current=true
  if(painelAberto.current)return
  const chave='scc-central-resumo:'+usuarioId
  try{if(sessionStorage.getItem(chave))return;sessionStorage.setItem(chave,'1')}catch{/* armazenamento opcional */}
  setPopUp({quantidade:total,inicial:true})
 },[total,usuarioId])
 // O aviso permanece visível até ser dispensado ou aberto pelo colaborador.
 useEffect(()=>{
  if(!aberta)return
  painelRef.current?.focus()
  const tecla=(e:KeyboardEvent)=>{if(e.key==='Escape'){setAberta(false);botaoRef.current?.focus()}}
  window.addEventListener('keydown',tecla)
  return()=>window.removeEventListener('keydown',tecla)
 },[aberta])
 function fechar(){setAberta(false);setCompor(false);setAvisoSelecionado(null);botaoRef.current?.focus()}
 async function marcar(n?:Notificacao){
  if(!supabase||ocupado)return
  setOcupado(true);setErro('')
  try{
   let q=supabase.from('notificacoes_central').update({lida_em:new Date().toISOString()}).eq('usuario_id',usuarioId).is('lida_em',null)
   if(n)q=q.eq('id',n.id)
   const {error}=await q
   if(error)throw error
   await carregar()
  }catch{setErro('Não foi possível marcar como lida.')}finally{setOcupado(false)}
 }
 async function abrir(n:Notificacao){
  if(!n.lida_em)await marcar(n)
  const ref=n.referencia_id?encodeURIComponent(n.referencia_id):''
  if(n.destino==='geral'){setAberta(true);setAvisoSelecionado(n);return}
  fechar()
  if(n.destino==='tarefas')navegar('/tarefas?tarefa='+ref)
  else if(n.destino==='gerenciamento')navegar('/grade?aba=gerenciamento&referencia='+ref)
  else if(n.destino==='montar_grade')navegar('/montar-grade')
  else navegar('/grade?material='+ref)
 }
 async function publicar(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!supabase||!podePublicar||ocupado)return
  setOcupado(true);setErro('')
  try{
   const {error}=await supabase.from('avisos_central').insert({titulo:titulo.trim(),mensagem:mensagem.trim(),alvo})
   if(error)throw error
   setCompor(false);setTitulo('');setMensagem('');setAlvo('todos');setPublicado(true);await carregar()
  }catch{setErro('Não foi possível publicar o aviso. Confira sua autorização.')}finally{setOcupado(false)}
 }
 function abrirCentral(){setPopUp(null);setAberta(true);setPublicado(false);void carregar()}
 return <>
  <button ref={botaoRef} type="button" aria-label={'Notificações: '+total+' não lidas'} aria-expanded={aberta} onClick={()=>{if(aberta)fechar();else abrirCentral()}} title="Central de notificações" className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-[#1f1f1f] text-white hover:border-[#e2fa00]/50 hover:bg-white/10">
   <Bell size={20}/>{total>0&&<span className="absolute -right-1 -top-1 min-w-5 rounded-full border-2 border-[#050505] bg-red-500 px-1 text-center text-[10px] font-extrabold text-white">{total>99?'99+':total}</span>}
  </button>
  {popUp&&!aberta&&createPortal(<aside role="status" aria-live="polite" className="fixed right-3 top-[calc(env(safe-area-inset-top,0px)+92px)] z-[145] w-[min(380px,calc(100vw-24px))] rounded-2xl border border-white/15 bg-[#1f1f1f] p-4 text-white shadow-2xl shadow-black/60 sm:right-6">
    <div className="flex items-start gap-3">
     <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e2fa00]/10 text-[#e2fa00]"><Bell size={20}/></span>
     <div className="min-w-0 flex-1">
      <p className="text-[10px] font-bold uppercase tracking-widest text-[#e2fa00]">SCC Produção · Notificações</p>
      <p className="mt-1 break-words text-sm font-extrabold">{popUp.inicial?'Você tem '+popUp.quantidade+' notificaç'+(popUp.quantidade===1?'ão não lida':'ões não lidas'):popUp.notificacao?.titulo??'Nova notificação'}</p>
      <p className="mt-1 line-clamp-3 break-words text-xs leading-5 text-white/65">{popUp.inicial?'Acesse a central para acompanhar suas pendências.':popUp.notificacao?.mensagem}</p>
      {!popUp.inicial&&popUp.quantidade>1&&<p className="mt-1 text-xs text-white/50">+ {popUp.quantidade-1} nova(s) notificação(ões)</p>}
      <div className="mt-3 flex flex-wrap gap-2">
       <button type="button" onClick={abrirCentral} className="rounded-lg bg-[#e2fa00] px-3 py-2 text-xs font-bold text-black">Abrir central</button>
       {popUp.notificacao&&<button type="button" onClick={()=>{const n=popUp.notificacao;if(n){setPopUp(null);void abrir(n)}}} className={classeBotao}>Ver mensagem</button>}
      </div>
     </div>
     <button type="button" aria-label="Dispensar aviso" onClick={()=>setPopUp(null)} className="shrink-0 rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white"><X size={17}/></button>
    </div>
   </aside>,document.body)}
  {aberta&&createPortal(<div className="fixed inset-0 z-[150] flex items-stretch justify-end bg-black/55 backdrop-blur-sm" onMouseDown={e=>{if(e.target===e.currentTarget)fechar()}}>
   <section ref={painelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Central de notificações" className="scc-mobile-notifications flex h-full w-full max-w-[470px] flex-col border-l border-white/10 bg-[#151515] text-white shadow-2xl outline-none">
    <header className="shrink-0 border-b border-white/10 p-5">
     <div className="flex items-center justify-between gap-3"><div><p className="text-[10px] font-bold tracking-widest text-[#e2fa00]">SCC PRODUÇÃO</p><h2 className="mt-1 flex items-center gap-2 text-xl font-extrabold"><Bell size={20}/> Notificações</h2><p className="mt-1 text-xs text-white/50">{total} não lidas · Central interna</p></div><button type="button" aria-label="Fechar" onClick={fechar} className={classeBotao}><X size={19}/></button></div>
     <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={ocupado||total===0} onClick={()=>void marcar()} className={classeBotao}><Check size={14} className="mr-1 inline"/> Marcar todas como lidas</button><button type="button" aria-label="Atualizar" onClick={()=>void carregar()} className={classeBotao}><RefreshCw size={14}/></button>{podePublicar&&<button type="button" onClick={()=>{setCompor(v=>!v);setPublicado(false);setAvisoSelecionado(null)}} className="rounded-lg bg-[#e2fa00] px-3 py-2 text-xs font-bold text-black"><Megaphone size={14} className="mr-1 inline"/> Novo aviso</button>}</div>
     <div className="mt-4 flex gap-1 rounded-xl bg-[#050505] p-1">{[false,true].map(v=><button key={String(v)} type="button" onClick={()=>{setSoNaoLidas(v);setLimite(pagina);setAvisoSelecionado(null)}} className={'flex-1 rounded-lg px-3 py-2 text-xs font-bold '+(soNaoLidas===v?'bg-white text-black':'text-white/50')}>{v?'Não lidas':'Todas'}</button>)}</div>
     <div className="mt-3 flex gap-2"><div className="relative min-w-0 flex-1"><Search size={15} className="absolute left-3 top-3.5 text-white/40"/><input aria-label="Buscar notificações" placeholder="Buscar..." value={busca} onChange={e=>{setBusca(e.target.value);setLimite(pagina)}} className={campo+' pl-9'}/></div><select aria-label="Categoria" value={categoria} onChange={e=>{setCategoria(e.target.value as Categoria|'todas');setLimite(pagina)}} className="max-w-[145px] rounded-xl border border-white/15 bg-[#101010] px-2 text-xs"><option value="todas">Categorias</option>{Object.entries(categorias).map(([k,v])=><option key={k} value={k}>{v.nome}</option>)}</select></div>
    </header>
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
     {erro&&<p role="alert" className="mb-3 rounded-xl bg-red-400/10 p-3 text-xs text-red-200">{erro}</p>}
     {publicado&&<p role="status" className="mb-3 rounded-xl bg-emerald-400/10 p-3 text-xs text-emerald-300">Aviso publicado com sucesso.</p>}
     {compor&&podePublicar&&<form onSubmit={e=>void publicar(e)} className="mb-4 space-y-3 rounded-xl border border-white/10 bg-[#222] p-4"><h3 className="font-bold">Publicar aviso interno</h3><label className="block text-xs text-white/65">Destinatários<select value={alvo} onChange={e=>setAlvo(e.target.value)} className={campo+' mt-1'}><option value="todos">Todos os colaboradores</option><option value="producao">Produção</option><option value="opec">OPEC</option><option value="master">Master</option></select></label><label className="block text-xs text-white/65">Título<input required minLength={3} maxLength={120} value={titulo} onChange={e=>setTitulo(e.target.value)} className={campo+' mt-1'}/></label><label className="block text-xs text-white/65">Mensagem<textarea required minLength={3} maxLength={2000} rows={5} value={mensagem} onChange={e=>setMensagem(e.target.value)} className={campo+' mt-1'}/></label><button disabled={ocupado} className="rounded-xl bg-[#e2fa00] px-4 py-3 text-xs font-bold text-black disabled:opacity-40">Publicar aviso</button></form>}
     {avisoSelecionado&&<article className="mb-4 rounded-xl border border-white/15 bg-[#242424] p-4"><div className="flex justify-between gap-2"><h3 className="font-bold">{avisoSelecionado.titulo}</h3><button type="button" onClick={()=>setAvisoSelecionado(null)} aria-label="Fechar aviso"><X size={16}/></button></div><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-white/80">{avisoSelecionado.mensagem}</p></article>}
     {carregando&&!lista.length?<p className="py-10 text-center text-sm text-white/45">Carregando notificações...</p>:!lista.length?<div className="py-12 text-center text-sm text-white/45"><Bell className="mx-auto mb-3" size={28}/> Nenhuma notificação encontrada.</div>:<div className="space-y-2">
      {lista.map(n=>{const c=categorias[n.categoria];const Icone=c.Icone;return <article key={n.id} className={'flex items-start gap-2 rounded-xl border p-3 '+(n.lida_em?'border-white/5 bg-[#1c1c1c]':'border-white/15 bg-[#272727]')}>
       <button type="button" onClick={()=>void abrir(n)} disabled={ocupado} className="flex min-w-0 flex-1 items-start gap-3 text-left">
        <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{color:c.cor,backgroundColor:c.cor+'18'}}><Icone size={18}/></span>
        <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center justify-between gap-1"><span className="text-[10px] font-bold uppercase tracking-wide" style={{color:c.cor}}>{c.nome}</span><span className="text-[10px] text-white/40">{quando(n.criado_em)}</span></span><span className="mt-1 block break-words text-sm font-bold">{n.titulo}</span><span className="mt-1 block whitespace-pre-wrap break-words text-xs leading-5 text-white/60">{n.mensagem}</span>{n.destino!=='geral'&&<span className="mt-2 flex items-center gap-1 text-[11px] text-white/60">Abrir registro <ArrowUpRight size={12}/></span>}</span>
       </button>{!n.lida_em&&<button type="button" disabled={ocupado} onClick={()=>void marcar(n)} title="Marcar como lida" aria-label="Marcar como lida" className="mt-1 rounded-full border border-blue-400/40 bg-blue-500/15 p-1.5 text-blue-300"><Check size={12}/></button>}
      </article>})}
      {lista.length>=limite&&<button type="button" onClick={()=>setLimite(n=>n+pagina)} className={classeBotao+' w-full'}>Carregar mais</button>}
     </div>}
    </div>
    <footer className="shrink-0 border-t border-white/10 p-3 text-center text-[10px] text-white/35">Notificações privadas · SCC Produção</footer>
   </section>
  </div>,document.body)}
 </>
}
