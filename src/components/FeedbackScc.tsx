import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, AlertTriangle, Check, LoaderCircle, Pencil, ThumbsUp } from 'lucide-react'
type Tipo='confirmacao'|'erro'|'sucesso'|'processando'|'texto'
type Aviso={id:number;tipo:Tipo;titulo:string;mensagem:string;acao?:string;valor?:string;resolver?:(v:boolean|string|null)=>void}
let fila:Aviso[]=[]
let contador=0
const ouvintes=new Set<()=>void>()
const emitir=()=>ouvintes.forEach(f=>f())
const observar=(f:()=>void)=>{ouvintes.add(f);return()=>{ouvintes.delete(f)}}
const estado=()=>fila
function adicionar(a:Omit<Aviso,'id'>){const id=++contador;fila=[...fila,{...a,id}];emitir();return id}
function alterar(id:number,a:Partial<Aviso>){fila=fila.map(v=>v.id===id?{...v,...a}:v);emitir()}
function fechar(id:number,valor:boolean|string|null=null){const a=fila.find(v=>v.id===id);fila=fila.filter(v=>v.id!==id);emitir();a?.resolver?.(valor)}
export function confirmarScc(mensagem:string,titulo='Confirmar operação',acao='Confirmar'){return new Promise<boolean>(resolve=>adicionar({tipo:'confirmacao',titulo,mensagem,acao,resolver:v=>resolve(v===true)}))}
export function textoScc(mensagem:string,valor='',titulo='Editar informação'){return new Promise<string|null>(resolve=>adicionar({tipo:'texto',titulo,mensagem,valor,resolver:v=>resolve(typeof v==='string'?v:null)}))}
export function erroScc(mensagem:string,titulo='Não foi possível concluir'){if(mensagem)adicionar({tipo:'erro',titulo,mensagem})}
export function sucessoScc(mensagem:string,titulo='Tudo certo!'){if(mensagem)adicionar({tipo:'sucesso',titulo,mensagem})}
export function processarScc(mensagem='Aguarde enquanto confirmamos a operação.'){
 const id=adicionar({tipo:'processando',titulo:'Processando…',mensagem})
 return {sucesso:(m:string,t='Tudo certo!')=>alterar(id,{tipo:'sucesso',titulo:t,mensagem:m}),erro:(m:string)=>alterar(id,{tipo:'erro',titulo:'Não foi possível concluir',mensagem:m}),fechar:()=>fechar(id)}
}
// Para mensagens já existentes: não repete o mesmo aviso a cada renderização.
export function useFeedbackScc(erro:string,sucesso='',ignorar=false){
 const anterior=useRef({erro:'',sucesso:''})
 useEffect(()=>{if(!ignorar){if(erro&&erro!==anterior.current.erro)erroScc(erro);else if(sucesso&&sucesso!==anterior.current.sucesso)sucessoScc(sucesso)}anterior.current={erro,sucesso}},[erro,sucesso,ignorar])
}
export default function FeedbackScc(){
 const avisos=useSyncExternalStore(observar,estado,estado)
 const aviso=avisos[0]
 return aviso?createPortal(<Painel key={aviso.id} aviso={aviso}/>,document.body):null
}
function Painel({aviso:a}:{aviso:Aviso}){
 const id=useId(),ref=useRef<HTMLElement>(null),[valor,setValor]=useState(a.valor??'')
 const processando=a.tipo==='processando',confirmacao=a.tipo==='confirmacao',texto=a.tipo==='texto',erro=a.tipo==='erro',sucesso=a.tipo==='sucesso'
 useEffect(()=>{const anterior=document.activeElement as HTMLElement|null;const overflow=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=overflow;if(anterior?.isConnected)anterior.focus()}},[])
 useEffect(()=>{const el=ref.current; if(processando)el?.focus();else(el?.querySelector<HTMLElement>(texto?'input':'[data-foco]')??el)?.focus()},[a.tipo,processando,texto])
 const primario='flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#e2fa00] px-4 py-3 text-sm font-extrabold text-black transition hover:bg-[#d3eb00] disabled:opacity-40'
 const secundario='flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-bold text-white/80 transition hover:bg-white/10'
 return <div className="fixed inset-0 z-[1500] flex items-center justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-md sm:p-4">
  <section ref={ref} tabIndex={-1} role={erro||confirmacao?'alertdialog':'dialog'} aria-modal="true" aria-labelledby={id+'-titulo'} aria-describedby={id+'-mensagem'} className="scc-feedback-entrada my-auto w-full max-w-[480px] rounded-[24px] border border-white/15 bg-[#1f1f1f] p-5 text-center text-white shadow-[0_24px_100px_rgba(0,0,0,.75)] outline-none sm:p-8" onKeyDown={e=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!processando)fechar(a.id,confirmacao?false:null)}
   if(e.key==='Tab'){const itens=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled])'));if(!itens.length){e.preventDefault();return}if(e.shiftKey&&(document.activeElement===itens[0]||document.activeElement===e.currentTarget)){e.preventDefault();itens[itens.length-1].focus()}else if(!e.shiftKey&&document.activeElement===itens[itens.length-1]){e.preventDefault();itens[0].focus()}}
  }}>
   <p className="mb-5 text-[10px] font-extrabold uppercase tracking-[.19em] text-[#e2fa00]">SCC PRODUÇÃO / CENTRAL DE VALIDAÇÃO</p>
   <div key={a.tipo} className={'scc-feedback-icone relative mx-auto mb-5 flex h-[84px] w-[84px] items-center justify-center rounded-[24px] border '+(sucesso?'border-emerald-400/30 bg-emerald-400/10 text-emerald-300':erro?'border-red-400/30 bg-red-400/10 text-red-300':confirmacao?'border-amber-400/30 bg-amber-400/10 text-amber-300':'border-[#e2fa00]/25 bg-[#e2fa00]/10 text-[#e2fa00]')}>
    {processando?<><div className="absolute inset-2 rounded-[20px] border-2 border-[#e2fa00]/10 border-t-[#e2fa00] motion-safe:animate-spin"/><LoaderCircle size={32} className="motion-safe:animate-pulse"/></>:sucesso?<ThumbsUp size={38} strokeWidth={1.8}/>:erro?<AlertCircle size={36}/>:texto?<Pencil size={32}/>:<AlertTriangle size={36}/>}
   </div>
   <h2 id={id+'-titulo'} className="text-2xl font-extrabold tracking-tight">{a.titulo}</h2>
   <p id={id+'-mensagem'} className="mx-auto mt-3 max-w-sm whitespace-pre-wrap break-words text-sm leading-6 text-white/65">{a.mensagem}</p>
   {processando?<div role="status" aria-live="polite" className="mt-6"><div className="h-2.5 overflow-hidden rounded-full bg-white/10"><div className="scc-feedback-progresso h-full w-1/3 rounded-full bg-[#e2fa00]"/></div><p className="mt-3 text-xs text-white/45">Aguarde a confirmação do sistema.</p></div>:texto?<form className="mt-5" onSubmit={e=>{e.preventDefault();if(valor.trim())fechar(a.id,valor.trim())}}><input aria-label="Novo valor" className="w-full rounded-xl border border-white/15 bg-[#101010] p-3 text-base text-white outline-none focus:border-[#e2fa00]" value={valor} maxLength={180} onChange={e=>setValor(e.target.value)}/><div className="mt-4 flex flex-col gap-2 sm:flex-row"><button type="button" className={secundario} onClick={()=>fechar(a.id)}>Cancelar</button><button type="submit" className={primario} disabled={!valor.trim()}>Salvar</button></div></form>:<div className="mt-6 flex flex-col gap-2 sm:flex-row">{confirmacao?<><button type="button" data-foco className={secundario} onClick={()=>fechar(a.id,false)}>Cancelar</button><button type="button" className={primario} onClick={()=>fechar(a.id,true)}><Check size={16}/>{a.acao??'Confirmar'}</button></>:<button type="button" data-foco className={primario} onClick={()=>fechar(a.id)}>{erro?'Entendi':'Finalizar'}</button>}</div>}
  </section>
 </div>
}
