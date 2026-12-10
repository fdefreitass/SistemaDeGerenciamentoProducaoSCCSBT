import { supabase } from '../lib/supabase'

export type UploadDriveResultado = { url:string; nome:string; id:string }
type UploadDriveOpcoes = { arquivo:File; destinoId:string; complemento:string; duracao:number; nomePrevisto:string; progresso:(valor:number)=>void; filaId?:string; dataNome?:string; acervoTipoId?:string; usuarioId?:string; signal?:AbortSignal }

export async function uploadDrive({arquivo,destinoId,complemento,duracao,nomePrevisto,progresso,filaId,dataNome,acervoTipoId,usuarioId,signal}:UploadDriveOpcoes):Promise<UploadDriveResultado>{
  if(!supabase)throw new Error('Banco indisponível.')
  if(!arquivo.name.toLowerCase().endsWith('.mp4')||arquivo.size<=0)throw new Error('Selecione um vídeo MP4 válido.')
  const db=supabase
  const endpoint='https://uppdvhtmvprtwtppcfdm.supabase.co/functions/v1/google-drive-upload'
  async function enviar(payload:object){
    if(signal?.aborted)throw new DOMException('Envio interrompido','AbortError')
    const {data:{session},error}=await db.auth.getSession()
    if(error||!session||(usuarioId&&session.user.id!==usuarioId))throw new Error('Sua sessão mudou. Entre novamente na conta original.')
    const controller=new AbortController()
    const abortar=()=>controller.abort()
    signal?.addEventListener('abort',abortar,{once:true})
    if(signal?.aborted)abortar()
    const timer=window.setTimeout(abortar,120000)
    try{
      const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify(payload),signal:controller.signal})
      const data=await r.json()
      if(!r.ok){
        if(data.duplicate)throw new Error('Já existe um arquivo com este nome no Drive. Altere o complemento ou utilize o link do arquivo existente.')
        throw new Error(data.error||'Falha ao comunicar com o Google Drive.')
      }
      return data
    }catch(e){
      if(controller.signal.aborted&&!signal?.aborted)throw new Error('O Drive demorou a responder. Tente novamente para recuperar o envio.')
      throw e
    }finally{window.clearTimeout(timer);signal?.removeEventListener('abort',abortar)}
  }
  progresso(0)
  const inicio=await enviar({action:'start',destino_id:destinoId,complemento,duracao,original_name:arquivo.name,total_bytes:arquivo.size,expected_name:nomePrevisto,...(acervoTipoId?{acervo_tipo_id:acervoTipoId}:{}),...(filaId?{queue_id:filaId,data_nome:dataNome}:{})})
  if(typeof inicio.upload_id!=='string'||inicio.name!==nomePrevisto||(filaId&&inicio.upload_id!==filaId))throw new Error('Não foi possível validar o nome do arquivo no Drive.')
  if(inicio.done){
    if(typeof inicio.url!=='string'||!inicio.url.startsWith('https://'))throw new Error('Link recuperado inválido.')
    progresso(100);return {url:inicio.url,nome:inicio.name,id:inicio.upload_id}
  }
  const chunkSize=4*1024*1024
  let start=Number(inicio.next??0)
  if(!Number.isSafeInteger(start)||start<0||start>=arquivo.size)throw new Error('Progresso inválido. Tente recuperar o envio novamente.')
  progresso(Math.floor(start/arquivo.size*100))
  while(start<arquivo.size){
    const end=Math.min(start+chunkSize,arquivo.size)-1
    const bytes=new Uint8Array(await arquivo.slice(start,end+1).arrayBuffer())
    let binary=''
    for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000))
    const r=await enviar({action:'chunk',upload_id:inicio.upload_id,start,end,total:arquivo.size,chunk_base64:btoa(binary)})

    if(r.done){
      if(typeof r.url!=='string'||!r.url.startsWith('https://')||r.name!==nomePrevisto)throw new Error('O Drive não retornou um link válido.')
      progresso(100)
      return {url:r.url,nome:r.name,id:inicio.upload_id}
    }
    const next=Number(r.next)
    if(!Number.isSafeInteger(next)||next<=start||next> end+1||next>=arquivo.size)throw new Error('O Drive não confirmou esta parte. Tente novamente para retomar.')
    start=next;progresso(Math.min(99,Math.floor(start/arquivo.size*100)))
  }
  throw new Error('O Drive não confirmou a conclusão do upload.')
}
