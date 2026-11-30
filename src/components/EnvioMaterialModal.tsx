import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, Check, CloudUpload, FileCheck2, LoaderCircle, Plus, ThumbsUp } from 'lucide-react'

export type EstadoEnvioMaterial = 'upload' | 'registro' | 'sucesso' | 'erro' | 'armazenando' | 'fila'
type Props = {
 estado:EstadoEnvioMaterial; progresso:number; titulo:string; aprovacao:boolean; arquivoEnviado:boolean; mensagem:string;
 aoOutro:()=>void; aoFinalizar:()=>void; aoTentar:()=>void; aoVoltar:()=>void
}

export default function EnvioMaterialModal({estado,progresso,titulo,aprovacao,arquivoEnviado,mensagem,aoOutro,aoFinalizar,aoTentar,aoVoltar}:Props) {
 const painel=useRef<HTMLElement>(null)
 const processando=estado==='upload'||estado==='registro'||estado==='armazenando'
 const sucesso=estado==='sucesso'||estado==='fila'
 const naFila=estado==='fila',armazenando=estado==='armazenando'
 const erro=estado==='erro'
 useEffect(()=>{
  const anterior=document.activeElement as HTMLElement|null
  painel.current?.focus()
  return()=>{if(anterior?.isConnected)anterior.focus()}
 },[])
 useEffect(()=>{
  if(!processando)painel.current?.querySelector<HTMLButtonElement>('button')?.focus()
 },[estado,processando])
 const primario='flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#e2fa00] px-4 py-3 text-sm font-extrabold text-black transition hover:bg-[#d3eb00]'
 const secundario='flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-bold text-white/80 transition hover:bg-white/10'
 return createPortal(<div className="fixed inset-0 z-[180] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md">
  <section ref={painel} tabIndex={-1} role={erro?'alertdialog':'dialog'} aria-modal="true" aria-labelledby="envio-material-titulo" className="scc-feedback-entrada my-auto w-full max-w-[480px] rounded-[24px] border border-white/15 bg-[#1f1f1f] p-5 text-center text-white shadow-[0_24px_100px_rgba(0,0,0,.75)] outline-none sm:p-8" onKeyDown={e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(erro)aoVoltar();else if(sucesso)aoFinalizar()}
    if(e.key==='Tab'){
      const botoes=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])'))
      if(!botoes.length){e.preventDefault();return}
      const primeiro=botoes[0],ultimo=botoes[botoes.length-1]
      if(e.shiftKey&&(document.activeElement===primeiro||document.activeElement===e.currentTarget)){e.preventDefault();ultimo.focus()}
      else if(!e.shiftKey&&document.activeElement===ultimo){e.preventDefault();primeiro.focus()}
    }
  }}>
   <p className="mb-5 text-[10px] font-extrabold uppercase tracking-[.19em] text-[#e2fa00]">SCC PRODUÇÃO / CENTRAL DE MATERIAIS</p>
   <div key={estado} className={'scc-feedback-icone relative mx-auto mb-5 flex h-[84px] w-[84px] items-center justify-center rounded-[24px] border '+(sucesso?'border-emerald-400/30 bg-emerald-400/10 text-emerald-300':erro?'border-red-400/30 bg-red-400/10 text-red-300':'border-[#e2fa00]/25 bg-[#e2fa00]/10 text-[#e2fa00]')}>
    {processando?<><div className="absolute inset-2 rounded-[20px] border-2 border-[#e2fa00]/10 border-t-[#e2fa00] motion-safe:animate-spin"/>{estado==='upload'?<CloudUpload size={32}/>:<FileCheck2 size={30}/>}</>:sucesso?<ThumbsUp size={38} strokeWidth={1.8}/>:<AlertCircle size={36}/>}
   </div>
   <h2 id="envio-material-titulo" className="text-2xl font-extrabold tracking-tight">{naFila?'Material adicionado à fila!':armazenando?'Guardando vídeo na fila':sucesso?'Material enviado com sucesso!':erro?'Não foi possível concluir':estado==='upload'?'Enviando material':'Finalizando cadastro'}</h2>
   <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-white/65">{naFila?'Seu vídeo está guardado neste navegador. O envio e o cadastro acontecerão automaticamente enquanto o sistema estiver aberto.':armazenando?'Estamos armazenando o vídeo com segurança para liberar o formulário.':sucesso?(aprovacao?'O material foi encaminhado para conferência e ainda não está disponível na grade.':'O material foi cadastrado na grade com sucesso.'):erro?mensagem:estado==='upload'?'Estamos enviando o vídeo ao Google Drive. Aguarde a conclusão.':'Estamos registrando o material e confirmando o cadastro.'}</p>
   {titulo&&<p className="mt-4 break-words rounded-xl bg-[#101010] px-3 py-3 text-xs font-medium leading-5 text-white/65">{titulo}</p>}
   {processando&&<div role="status" aria-live="polite" className="mt-6 text-left">
    <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-white/75"><span>{armazenando?'Armazenamento local':estado==='upload'?'Upload do vídeo':'Registro no sistema'}</span><span className="tabular-nums text-[#e2fa00]">{estado==='upload'?progresso+'%':arquivoEnviado?'Upload concluído':'Processando'}</span></div>
    {estado==='upload'||arquivoEnviado?<div role="progressbar" aria-label="Progresso de envio do vídeo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={estado==='upload'?progresso:100} className="h-2.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#e2fa00] transition-[width] duration-300" style={{width:(estado==='upload'?progresso:100)+'%'}}/></div>:<div className="h-2.5 overflow-hidden rounded-full bg-white/10"><div className="h-full w-1/3 rounded-full bg-[#e2fa00]/80 motion-safe:animate-pulse"/></div>}
    {!armazenando&&<div className="mt-5 space-y-3 rounded-xl border border-white/10 bg-[#181818] p-3 text-xs">
     {(estado==='upload'||arquivoEnviado)&&<div className="flex items-center gap-2">{arquivoEnviado?<Check size={15} className="text-emerald-300"/>:<LoaderCircle size={15} className="text-[#e2fa00] motion-safe:animate-spin"/>}<span className="text-white/75">Enviar vídeo e gerar link</span></div>}
     <div className="flex items-center gap-2">{estado==='registro'?<LoaderCircle size={15} className="text-[#e2fa00] motion-safe:animate-spin"/>:<span className="h-3.5 w-3.5 rounded-full border border-white/25"/>}<span className={estado==='registro'?'text-white/75':'text-white/40'}>{aprovacao?'Registrar solicitação de aprovação':'Cadastrar material na grade'}</span></div>
    </div>}
    <p className="mt-4 text-center text-[11px] text-white/40">{armazenando?'Aguarde a confirmação de armazenamento.':'Não feche nem atualize esta página durante o envio.'}</p>
   </div>}
   {sucesso&&<div className="mt-6 flex flex-col gap-2 sm:flex-row"><button type="button" onClick={aoOutro} className={primario}><Plus size={16}/> Enviar outro material</button><button type="button" onClick={aoFinalizar} className={secundario}>{naFila?'Acompanhar fila':'Finalizar'}</button></div>}
   {erro&&<><p className="mt-4 text-xs leading-5 text-white/55">{arquivoEnviado?'O vídeo já foi enviado ao Drive. Os dados foram preservados; não é necessário reenviar o arquivo.':'Os dados preenchidos foram preservados para uma nova tentativa.'}</p><div className="mt-6 flex flex-col gap-2 sm:flex-row"><button type="button" onClick={aoTentar} className={primario}>Tentar novamente</button><button type="button" onClick={aoVoltar} className={secundario}>Voltar ao formulário</button></div></>}
  </section>
 </div>,document.body)
}
