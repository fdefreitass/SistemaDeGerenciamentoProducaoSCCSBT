import { useEffect } from 'react'

/** Progressive enhancement: o conteúdo permanece visível sem JS, sem observador
 * ou com movimento reduzido. Não anima cards arrastáveis nem overlays. */
export function useSccReveal(ativo:boolean,rota:string){
 useEffect(()=>{
  if(!ativo||typeof IntersectionObserver==='undefined'||typeof MutationObserver==='undefined'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const raiz=document.querySelector('.scc-v8 .scc-app-content')
  if(!raiz)return
  const seletor='.scc-v8-reveal'
  const vistos=new WeakSet<Element>()
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries){
    if(!entry.isIntersecting)continue
    observer.unobserve(entry.target)
    if(entry.target.isConnected)entry.target.classList.add('scc-v8-entered')
   }
  },{rootMargin:'0px 0px -16px 0px',threshold:.01})
  function observar(el:Element){
   if(vistos.has(el))return
   vistos.add(el)
   if(!el.classList.contains('scc-v8-entered'))observer.observe(el)
  }
  function visitar(el:Element){
   if(el.matches(seletor))observar(el)
   el.querySelectorAll(seletor).forEach(observar)
  }
  visitar(raiz)
  const mudancas=new MutationObserver(records=>{
   for(const r of records){
    r.addedNodes.forEach(n=>{if(n instanceof Element)visitar(n)})
    r.removedNodes.forEach(n=>{if(n instanceof Element){observer.unobserve(n);n.querySelectorAll(seletor).forEach(el=>observer.unobserve(el))}})
   }
  })
  mudancas.observe(raiz,{childList:true,subtree:true})
  return()=>{mudancas.disconnect();observer.disconnect()}
 },[ativo,rota])
}
