import { supabase } from '../lib/supabase'

export type UploadDriveResultado = { url:string; nome:string; id:string }
type UploadDriveOpcoes = { arquivo:File; destinoId:string; complemento:string; duracao:number; nomePrevisto:string; progresso:(valor:number)=>void }

export async function uploadDrive({arquivo,destinoId,complemento,duracao,nomePrevisto,progresso}:UploadDriveOpcoes):Promise<UploadDriveResultado>{
  if(!supabase)throw new Error('Banco indisponível.')
  if(!arquivo.name.toLowerCase().endsWith('.mp4')||arquivo.size<=0)throw new Error('Selecione um vídeo MP4 válido.')
  const {data:{session},error}=await supabase.auth.getSession()
  if(error||!session)throw new Error('Sua sessão expirou. Entre novamente.')
  const endpoint='https://uppdvhtmvprtwtppcfdm.supabase.co/functions/v1/google-drive-upload'
  async function enviar(payload:object){
    const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session!.access_token},body:JSON.stringify(payload)})
    const data=await r.json()
    if(!r.ok){
      if(data.duplicate)throw new Error('Já existe um arquivo com este nome no Drive. Altere o complemento ou utilize o link do arquivo existente.')
      throw new Error(data.error||'Falha ao comunicar com o Google Drive.')
    }
    return data
  }
  progresso(0)
  const inicio=await enviar({action:'start',destino_id:destinoId,complemento,duracao,original_name:arquivo.name,total_bytes:arquivo.size,expected_name:nomePrevisto})
  if(typeof inicio.upload_id!=='string'||inicio.name!==nomePrevisto)throw new Error('Não foi possível validar o nome do arquivo no Drive.')
  const chunkSize=4*1024*1024
  for(let start=0;start<arquivo.size;start+=chunkSize){
    const end=Math.min(start+chunkSize,arquivo.size)-1
    const bytes=new Uint8Array(await arquivo.slice(start,end+1).arrayBuffer())
    let binary=''
    for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000))
    const r=await enviar({action:'chunk',upload_id:inicio.upload_id,start,end,total:arquivo.size,chunk_base64:btoa(binary)})
    progresso(Math.min(99,Math.round((end+1)/arquivo.size*100)))
    if(r.done){
      if(typeof r.url!=='string'||!r.url.startsWith('https://')||r.name!==nomePrevisto)throw new Error('O Drive não retornou um link válido.')
      progresso(100)
      return {url:r.url,nome:r.name,id:inicio.upload_id}
    }
  }
  throw new Error('O Drive não confirmou a conclusão do upload.')
}
