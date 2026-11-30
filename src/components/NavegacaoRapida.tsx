import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { ArrowUpRight, CornerDownLeft, Search, X, type LucideIcon } from 'lucide-react'

export type AtalhoModulo = { rota:string; texto:string; Icone:LucideIcon }
const normalizar=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR')

export default function NavegacaoRapida({itens,aberto,onFechar}:{itens:AtalhoModulo[];aberto:boolean;onFechar:()=>void}){
 const dialogo=useRef<HTMLDialogElement>(null)
 const campo=useRef<HTMLInputElement>(null)
 const linhas=useRef<Array<HTMLButtonElement|null>>([])
 const focoAnterior=useRef<HTMLElement|null>(null)
 const [busca,setBusca]=useState('')
 const [ativo,setAtivo]=useState(0)
 const navegar=useNavigate()
 const filtrados=itens.filter(i=>normalizar(i.texto+' '+i.rota).includes(normalizar(busca.trim())))
 useEffect(()=>{
  const el=dialogo.current
  if(!el)return
  if(aberto){
   focoAnterior.current=document.activeElement instanceof HTMLElement?document.activeElement:null
   setBusca('');setAtivo(0)
   if(!el.open)el.showModal()
   campo.current?.focus()
  }else if(el.open){el.close()}
 },[aberto])
 function fechar(){onFechar()}
 function ir(rota:string){fechar();navegar(rota)}
 function teclado(e:KeyboardEvent<HTMLInputElement>){
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault()
   if(!filtrados.length)return
   const proximo=(ativo+(e.key==='ArrowDown'?1:-1)+filtrados.length)%filtrados.length
   setAtivo(proximo);linhas.current[proximo]?.scrollIntoView({block:'nearest'})
  }else if(e.key==='Enter'&&filtrados[ativo]){
   e.preventDefault();ir(filtrados[ativo].rota)
  }
 }
 return <dialog ref={dialogo} aria-label="Navegação rápida" className="scc-v8-command" onCancel={e=>{e.preventDefault();fechar()}} onClose={()=>{onFechar();if(focoAnterior.current?.isConnected)focoAnterior.current.focus({preventScroll:true})}} onClick={e=>{if(e.target===e.currentTarget)fechar()}}>
  <section>
   <header className="scc-v8-command-header"><Search size={20} aria-hidden="true"/><input ref={campo} value={busca} onChange={e=>{setBusca(e.target.value);setAtivo(0)}} onKeyDown={teclado} aria-label="Buscar módulo" aria-describedby="scc-v8-command-instructions" placeholder="Para onde você quer ir?" autoComplete="off"/><button type="button" aria-label="Fechar navegação rápida" onClick={fechar}><X size={19}/></button></header>
   <div className="scc-v8-command-label">Navegação · módulos disponíveis</div><p className="sr-only" id="scc-v8-command-instructions">Use as setas para selecionar, Enter para abrir e Escape para fechar.</p><p className="sr-only" aria-live="polite">{filtrados[ativo]?.texto??"Nenhum módulo encontrado"}</p>
   <div className="scc-v8-command-results">
    {filtrados.length===0?<p className="scc-v8-command-empty">Nenhum módulo encontrado. Tente outro termo.</p>:filtrados.map(({rota,texto,Icone},i)=><button key={rota} ref={el=>{linhas.current[i]=el}} type="button" data-active={i===ativo} onMouseEnter={()=>setAtivo(i)} onFocus={()=>setAtivo(i)} onClick={()=>ir(rota)}><Icone size={19} aria-hidden="true"/><span>{texto}</span><ArrowUpRight size={15} aria-hidden="true"/></button>)}
   </div>
   <footer><span><kbd>↑</kbd> <kbd>↓</kbd> Navegar</span><span><kbd><CornerDownLeft size={12}/></kbd> Abrir</span><span><kbd>Esc</kbd> Fechar</span></footer>
  </section>
 </dialog>
}
