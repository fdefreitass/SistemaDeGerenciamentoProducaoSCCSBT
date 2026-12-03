import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react'
import { ArrowLeft, House, RefreshCw, WifiOff, LockKeyhole, Radio, Wrench } from 'lucide-react'
import logoBranca from '../assets/SCC SBT BRANCA.png'

export type TipoErro = '404' | '403' | '500' | 'offline' | '503'
const estados = {
 '404': { codigo:'404', rotulo:'PÁGINA NÃO ENCONTRADA', titulo:'Fora de sintonia.', descricao:'A página que você está procurando não está na nossa programação. Confira o endereço ou volte ao início.', Icone:Radio },
 '403': { codigo:'403', rotulo:'ACESSO RESTRITO', titulo:'Acesso restrito.', descricao:'Seu perfil não possui autorização para acessar esta área. Se precisar de acesso, procure a coordenação ou o administrador do sistema.', Icone:LockKeyhole },
 '500': { codigo:'500', rotulo:'ERRO INTERNO', titulo:'Falha na transmissão.', descricao:'Encontramos um problema inesperado. Tente carregar novamente. Se persistir, informe a equipe responsável.', Icone:Radio },
 offline: { codigo:'OFF', rotulo:'SEM CONEXÃO', titulo:'Perdemos o sinal.', descricao:'Não foi possível estabelecer a conexão. Confira sua internet e tente novamente.', Icone:WifiOff },
 '503': { codigo:'503', rotulo:'MANUTENÇÃO', titulo:'Voltamos em instantes.', descricao:'O SCC Produção está passando por manutenção. Tente acessar novamente mais tarde.', Icone:Wrench },
} as const

export function PaginaErro({tipo,interno=false,descricao,aoSair}:{tipo:TipoErro;interno?:boolean;descricao?:string;aoSair?:()=>void}) {
 const e=estados[tipo], Icone=e.Icone
 const recarregar=tipo==='500'||tipo==='offline'||tipo==='503'
 function voltar(){if(typeof window.history.state?.idx==='number'&&window.history.state.idx>0)window.history.back();else window.location.assign('/painel')}
 useEffect(()=>{
  const anterior=document.title
  document.title=e.rotulo+' | SCC Produção'
  return()=>{document.title=anterior}
 },[e.rotulo])
 return <main className={'relative isolate flex flex-col overflow-hidden bg-[#050505] text-white '+(interno?'min-h-[calc(100svh-100px)]':'min-h-[100svh]')}>
  {!interno&&<header className="relative z-10 flex items-center justify-between gap-4 border-b border-white/10 px-5 py-6 sm:px-10"><a href="/" aria-label="SCC Produção — início"><img src={logoBranca} alt="SCC SBT" className="h-auto w-[110px] object-contain sm:w-[145px]"/></a><span className="text-[10px] font-bold tracking-[.18em] text-white/50">SCC PRODUÇÃO</span></header>}
  <section className="relative flex flex-1 flex-col items-center justify-center px-5 py-12 text-center sm:py-20" aria-labelledby="erro-titulo">
   <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"><div className="absolute left-1/2 top-[38%] h-[340px] w-[min(650px,100%)] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-25 blur-[95px]" style={{background:'linear-gradient(115deg,#00b6ff,#7254ff 38%,#ed329c 68%,#ffbd00)'}}/><div className="absolute left-1/2 top-[38%] h-[min(410px,85vw)] w-[min(410px,85vw)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[.045]"/><div className="absolute left-1/2 top-[38%] h-[min(330px,70vw)] w-[min(330px,70vw)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[.06]"/></div>
   <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.04] px-4 py-2 text-[10px] font-bold tracking-[.2em] text-white/65"><Icone size={15} className="text-[#e2fa00]"/>{e.rotulo}</div>
   <div aria-hidden="true" className="select-none bg-clip-text font-black leading-[.93] tracking-[-.075em] text-transparent" style={{fontFamily:'var(--font-heading)',fontSize:'clamp(96px,23vw,230px)',backgroundImage:'linear-gradient(125deg,#00b6ff 3%,#8060ff 37%,#ed329c 67%,#ffc436 96%)'}}>{e.codigo}</div>
   <h1 id="erro-titulo" className="mt-7 text-[clamp(30px,5vw,52px)] font-black leading-tight tracking-[-.055em]" style={{fontFamily:'var(--font-heading)'}}>{e.titulo}</h1>
   <p className="mt-4 max-w-[470px] text-sm leading-7 text-white/65 sm:text-base">{descricao??e.descricao}</p>
   <div className="mt-8 flex w-full max-w-lg flex-wrap items-center justify-center gap-3">
    {recarregar&&<button type="button" onClick={()=>window.location.reload()} className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-black hover:bg-[#e2fa00]"><RefreshCw size={17}/> Tentar novamente</button>}
    <a href={aoSair?'/':'/painel'} className={'inline-flex items-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold '+(recarregar?'border border-white/15 text-white/80 hover:bg-white/10':'bg-white text-black hover:bg-[#e2fa00]')}><House size={17}/> Voltar ao início</a>
    {aoSair?<button type="button" onClick={aoSair} className="rounded-xl border border-white/15 px-5 py-3.5 text-sm font-bold text-white/80 hover:bg-white/10">Sair da conta</button>:!recarregar&&<button type="button" onClick={voltar} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-5 py-3.5 text-sm font-semibold text-white/75 hover:bg-white/10"><ArrowLeft size={17}/> Voltar à página anterior</button>}
   </div>
  </section>
  <footer className="relative z-10 border-t border-white/[.07] px-4 py-5 text-center text-[11px] text-white/40">Todos direitos reservados ao SCC SBT ®</footer>
 </main>
}

export function useConexao(){
 const [online,setOnline]=useState(()=>typeof navigator==='undefined'||navigator.onLine)
 useEffect(()=>{
  const atualizar=()=>setOnline(navigator.onLine)
  window.addEventListener('online',atualizar);window.addEventListener('offline',atualizar)
  atualizar()
  return()=>{window.removeEventListener('online',atualizar);window.removeEventListener('offline',atualizar)}
 },[])
 return online
}

export function AvisoSemConexao(){
 return <div role="status" className="sticky top-0 z-40 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-amber-400/25 bg-[#302517] px-4 py-2 text-xs text-amber-100"><WifiOff size={16}/><strong>Perdemos o sinal.</strong><span>Confira sua conexão antes de salvar. Seus formulários permanecem abertos.</span></div>
}

export class LimiteErro extends Component<{children:ReactNode},{falhou:boolean}>{
 state={falhou:false}
 static getDerivedStateFromError(){return {falhou:true}}
 componentDidCatch(erro:Error,info:ErrorInfo){console.error('[SCC] Falha de interface:',erro.name,erro.message,info.componentStack)}
 render(){return this.state.falhou?<PaginaErro tipo={typeof navigator!=='undefined'&&!navigator.onLine?'offline':'500'}/>:this.props.children}
}
