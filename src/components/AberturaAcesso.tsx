import { useEffect, useState } from 'react'
import { Check, ShieldCheck, RefreshCw } from 'lucide-react'
import logoBranca from '../assets/SCC SBT BRANCA.png'
import './AberturaAcesso.css'

type Fase='sessao'|'perfil'|'permissoes'
const etapas=[
 {id:'sessao',nome:'Sessão'},
 {id:'perfil',nome:'Perfil'},
 {id:'permissoes',nome:'Permissões'},
] as const

export default function AberturaAcesso({fase='sessao',compacta=false}:{fase?:Fase;compacta?:boolean}){
 const [demorando,setDemorando]=useState(false)
 useEffect(()=>{const timer=window.setTimeout(()=>setDemorando(true),10000);return()=>window.clearTimeout(timer)},[])
 const atual=etapas.findIndex(e=>e.id===fase)
 const mensagem=fase==='sessao'?'Estabelecendo uma sessão segura.':fase==='perfil'?'Conferindo seu perfil e acesso.':'Consultando as permissões do seu perfil.'
 return <main className={'scc-access '+(compacta?'scc-access-compact':'')} aria-busy="true">
  <div className="scc-access-ambient" aria-hidden="true"><i/><i/><i/></div>
  <section className="scc-access-card" aria-label="Carregamento do SCC Produção">
   <img src={logoBranca} alt="SCC SBT" className="scc-access-logo"/>
   <div className="scc-access-loader" aria-hidden="true">
    <div className="scc-access-halo"/>
    <div className="scc-access-ring"/>
    <div className="scc-access-ring scc-access-ring-secondary"/>
    <span className="scc-access-core"><ShieldCheck size={35} strokeWidth={1.65}/></span>
   </div>
   <p className="scc-access-eyebrow">SCC PRODUÇÃO</p>
   <h1>{compacta?'Preparando seu ambiente':'Entrando no SCC Produção'}</h1>
   <p className="scc-access-message" role="status" aria-live="polite">{mensagem}</p>
   <div className="scc-access-progress" role="progressbar" aria-label="Verificação de acesso em andamento"><span/></div>
   <div className="scc-access-steps" aria-label="Etapas de acesso">
    {etapas.map((e,i)=><div key={e.id} className={'scc-access-step '+(i<atual?'is-done':i===atual?'is-current':'')} aria-current={i===atual?'step':undefined}><span>{i<atual?<Check size={12} strokeWidth={3}/>:<i/>}</span>{e.nome}</div>)}
   </div>
   {demorando&&<div className="scc-access-retry"><p>Isso está levando um pouco mais do que o normal.</p><button type="button" onClick={()=>window.location.reload()}><RefreshCw size={15}/> Tentar novamente</button></div>}
  </section>
  {!compacta&&<footer>Ambiente de produção SCC SBT</footer>}
 </main>
}
