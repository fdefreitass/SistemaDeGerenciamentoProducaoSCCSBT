import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { supabase, modoDemo } from '../lib/supabase'
import { uploadDrive, type UploadDriveResultado } from '../services/uploadDrive'
import { nomeMaterial, normalizeName } from '../lib/nomeMaterial'

export type EstadoFila='aguardando'|'enviando'|'registro'|'concluido'|'erro'|'cancelado'
export type DadosFila={titulo:string;destino_padrao_id:string;tipo_padrao:string;complemento_padrao:string;data_nome:string;secao_id:string;duracao_segundos:number;[k:string]:unknown}
type Reenvio={solicitacaoId:string;linkAnterior:string;tituloOriginal:string}
type Entrada={arquivo:File;dados:DadosFila;aprovacao:boolean;reenvio?:Reenvio}
export type ItemFila={id:string;usuario:string;dados:DadosFila;aprovacao:boolean;reenvio?:Reenvio;arquivo:File|null;nomeArquivo:string;bytes:number;estado:EstadoFila;progresso:number;ordem:number;criadoEm:number;iniciado:boolean;resultado?:UploadDriveResultado;erro?:string;correcao?:{complemento:string;duracao:number}}
type Contexto={itens:ItemFila[];pausada:boolean;pronta:boolean;erro:string;adicionar:(entrada:Entrada)=>Promise<void>;editar:(id:string,complemento:string,duracao:number)=>Promise<void>;pausar:()=>void;repetir:(id:string)=>Promise<void>;cancelar:(id:string)=>Promise<void>;mover:(id:string,delta:number)=>Promise<void>;limpar:()=>Promise<void>;revisao:number}
const FilaContext=createContext<Contexto|null>(null)
let dbPromise:Promise<IDBDatabase>|undefined
function banco(){
 if(!dbPromise)dbPromise=new Promise<IDBDatabase>((resolve,reject)=>{
  if(!window.indexedDB){reject(new Error('Este navegador não possui armazenamento local compatível.'));return}
  const req=indexedDB.open('scc-fila-uploads-v1',1)
  req.onupgradeneeded=()=>{const store=req.result.createObjectStore('fila',{keyPath:'id'});store.createIndex('usuario','usuario')}
  req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();dbPromise=undefined};resolve(req.result)}
  req.onerror=()=>{dbPromise=undefined;reject(req.error??new Error('Não foi possível abrir a fila.'))}
  req.onblocked=()=>{dbPromise=undefined;reject(new Error('Feche versões antigas do SCC Produção em outras abas.'))}
 })
 return dbPromise
}
const ordena=(a:ItemFila,b:ItemFila)=>a.ordem-b.ordem||a.criadoEm-b.criadoEm||a.id.localeCompare(b.id)
const pendente=(i:ItemFila)=>['aguardando','enviando','registro'].includes(i.estado)
const mensagem=(e:unknown)=>e instanceof Error?e.message:e&&typeof e==='object'&&'message' in e?String(e.message):'Não foi possível concluir a operação.'
async function transacao<T>(modo:IDBTransactionMode,executar:(store:IDBObjectStore,ok:(v:T)=>void,falha:(e:unknown)=>void)=>void):Promise<T>{
 const db=await banco()
 return new Promise<T>((resolve,reject)=>{
  const tx=db.transaction('fila',modo),store=tx.objectStore('fila')
  let valor:T,erro:unknown
  tx.oncomplete=()=>resolve(valor)
  tx.onabort=()=>reject(erro??tx.error??new Error('Não foi possível salvar a fila.'))
  tx.onerror=()=>{erro=tx.error}
  const falha=(e:unknown)=>{erro=e;try{tx.abort()}catch{reject(e)}}
  try{executar(store,v=>{valor=v},falha)}catch(e){falha(e)}
 })
}
const listar=(usuario:string)=>transacao<ItemFila[]>('readonly',(s,ok)=>{const q=s.index('usuario').getAll(usuario);q.onsuccess=()=>ok((q.result as ItemFila[]).sort(ordena))})
const gravar=(i:ItemFila)=>transacao<void>('readwrite',(s,ok)=>{s.put(i);ok()})
async function modificar(usuario:string,fn:(itens:ItemFila[],s:IDBObjectStore)=>void){
 await transacao<void>('readwrite',(s,ok,falha)=>{const req=s.index('usuario').getAll(usuario);req.onsuccess=()=>{try{fn((req.result as ItemFila[]).sort(ordena),s);ok()}catch(e){falha(e)}}})
}
const chavePausa=(id:string)=>'scc-fila-pausa:'+id
function lerPausa(id:string){try{return localStorage.getItem(chavePausa(id))==='1'}catch{return false}}
export function FilaUploadsProvider({children}:{children:ReactNode}){
 const {perfil,carregando}=useAuth()
 const usuario=!modoDemo&&perfil?.ativo&&perfil.troca_senha_pendente===false?perfil.id:''
 const [itens,setItens]=useState<ItemFila[]>([]),[pausada,setPausada]=useState(false),[pronta,setPronta]=useState(false),[erro,setErro]=useState(''),[revisao,setRevisao]=useState(0)
 const usuarioRef=useRef(usuario);usuarioRef.current=usuario
 const carregandoRef=useRef(carregando);carregandoRef.current=carregando
 const pausaRef=useRef(false),ativoRef=useRef<{id:string;progresso:number}|null>(null)
 const canalRef=useRef<BroadcastChannel|null>(null)
 const lockDisponivel=typeof navigator.locks?.request==='function'
 async function atualizar(id=usuario){
  if(!id)return
  const dados=await listar(id)
  if(usuarioRef.current===id){const ativo=ativoRef.current;setItens(dados.map(i=>ativo?.id===i.id&&i.estado==='enviando'?{...i,progresso:ativo.progresso}:i));setErro(lockDisponivel?'':'Use um navegador atualizado com suporte a filas locais.')}
 }
 function avisar(concluido=false){canalRef.current?.postMessage(concluido?'concluido':'atualizar')}
 useEffect(()=>{
  setItens([]);setPronta(false);setErro('');setPausada(false)
  if(!usuario)return
  const id=usuario
  pausaRef.current=lerPausa(id);setPausada(pausaRef.current)
  let ativo=true,executando=false
  const controller=new AbortController(),signal=controller.signal
  const canal=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('scc-fila:'+id):null
  canalRef.current=canal
  const recarregar=()=>{void atualizar(id).catch(e=>{if(ativo)setErro(mensagem(e))})}
  const mudouPausa=()=>{pausaRef.current=lerPausa(id);if(ativo)setPausada(pausaRef.current)}
  if(canal)canal.onmessage=e=>{mudouPausa();recarregar();if(ativo&&e.data==='concluido')setRevisao(v=>v+1)}
  const storage=(e:StorageEvent)=>{if(e.key===chavePausa(id))mudouPausa()}
  window.addEventListener('storage',storage)
  async function processar(){
   if(!ativo||executando||!lockDisponivel||carregandoRef.current||pausaRef.current||!navigator.onLine)return
   executando=true
   try{
    await navigator.locks.request('scc-fila-upload-global',{ifAvailable:true},async lock=>{
     if(!lock||signal.aborted||usuarioRef.current!==id||carregandoRef.current||pausaRef.current||!navigator.onLine)return
     let job:ItemFila|undefined
     await modificar(id,(lista,s)=>{
      job=lista.find(pendente)
      if(job){job={...job,estado:job.resultado?'registro':'enviando',iniciado:true,erro:undefined};s.put(job)}
     })
     if(!job)return
     let item=job
     const verificar=async()=>{
      if(signal.aborted||usuarioRef.current!==id)throw new DOMException('Sessão interrompida','AbortError')
      if(!supabase)throw new Error('Banco indisponível.')
      const {data:{session},error}=await supabase.auth.getSession()
      if(error||session?.user.id!==id)throw new Error('Entre novamente na conta que iniciou o envio.')
     }
     ativoRef.current={id:item.id,progresso:item.progresso}
     try{
      await verificar();await atualizar(id);avisar()
      if(!item.resultado){
       if(!item.arquivo)throw new Error('Arquivo local indisponível. Refaça o cadastro.')
       const resultado=await uploadDrive({arquivo:item.arquivo,destinoId:item.dados.destino_padrao_id,complemento:item.dados.complemento_padrao,duracao:item.dados.duracao_segundos,nomePrevisto:item.dados.titulo+'.mp4',filaId:item.id,dataNome:item.dados.data_nome,usuarioId:id,signal,progresso:p=>{
        if(signal.aborted)return;ativoRef.current={id:item.id,progresso:p}
        setItens(v=>v.map(i=>i.id===item.id?{...i,progresso:p}:i))
       }})
       item={...item,resultado,estado:'registro',progresso:100,arquivo:null}
       await gravar(item);await atualizar(id);avisar()
      }
      await verificar()
      const {data,error}=await (item.reenvio?supabase!.rpc('registrar_reenvio_fila',{p_envio:item.id,p_solicitacao:item.reenvio.solicitacaoId,p_link_anterior:item.reenvio.linkAnterior}):supabase!.rpc('registrar_material_fila',{p_envio:item.id,p_aprovacao:item.aprovacao,p_dados:item.dados})).abortSignal(signal)
      if(error||!data)throw error??new Error('O sistema não confirmou o cadastro.')
      item={...item,estado:'concluido',arquivo:null,progresso:100,erro:undefined}
      await gravar(item)
      if(ativo)setRevisao(v=>v+1)
      avisar(true)
     }catch(e){
      // Se a sessão ou a aba foi interrompida, a reserva permanece e será recuperada.
      if(!signal.aborted)await gravar({...item,estado:'erro',erro:mensagem(e),progresso:item.resultado?100:(ativoRef.current?.progresso??item.progresso)})
     }finally{ativoRef.current=null;await atualizar(id);avisar()}
    })
   }catch(e){if(ativo)setErro(mensagem(e))}
   finally{executando=false}
  }
  void listar(id).then(d=>{if(ativo){setItens(d);setPronta(lockDisponivel);if(!lockDisponivel)setErro('Use um navegador atualizado com suporte a filas locais.');else void processar()}}).catch(e=>{if(ativo)setErro(mensagem(e))})
  const timer=window.setInterval(()=>{recarregar();void processar()},1800)
  const online=()=>void processar()
  window.addEventListener('online',online)
  const sairPagina=(e:BeforeUnloadEvent)=>{if(ativoRef.current||itensPendentesRef.current){e.preventDefault();e.returnValue=''}}
  window.addEventListener('beforeunload',sairPagina)
  return()=>{ativo=false;controller.abort();window.clearInterval(timer);window.removeEventListener('storage',storage);window.removeEventListener('online',online);window.removeEventListener('beforeunload',sairPagina);canal?.close();if(canalRef.current===canal)canalRef.current=null}
 },[usuario,lockDisponivel])
 const itensUsuario=itens.filter(i=>i.usuario===usuario)
 const itensPendentesRef=useRef(false);itensPendentesRef.current=itensUsuario.some(pendente)
 async function adicionar(entrada:Entrada){
  if(!usuario||!pronta||!lockDisponivel)throw new Error('A fila local ainda não está disponível.')
  if(!entrada.arquivo.name.toLowerCase().endsWith('.mp4')||entrada.arquivo.size<=0)throw new Error('Selecione um arquivo MP4 válido.')
  if(navigator.storage?.persist)void navigator.storage.persist().catch(()=>false)
  const id=crypto.randomUUID(),agora=Date.now()
  if(entrada.reenvio){
   const marca='REV '+id.replace(/-/g,'').toUpperCase()
   const original=entrada.dados.titulo
   const complemento=(entrada.dados.complemento_padrao||'').trim()
   const titulo=original.replace(/ - ([0-9]+'s - [0-9]{2}-[0-9]{2})$/,(_,fim:string)=>(complemento?' ':' - ')+marca+' - '+fim)
   if(titulo===original)throw new Error('Nome original incompatível com a padronização. Consulte a coordenação.')
   entrada={...entrada,dados:{...entrada.dados,titulo,complemento_padrao:[complemento,marca].filter(Boolean).join(' ')}}
  }
  try{await modificar(usuario,(lista,s)=>{
   if(entrada.reenvio&&lista.some(i=>i.reenvio?.solicitacaoId===entrada.reenvio?.solicitacaoId&&i.reenvio?.linkAnterior===entrada.reenvio?.linkAnterior&&['aguardando','enviando','registro','erro'].includes(i.estado)))throw new Error('Já existe uma correção na fila para este card. Acompanhe ou tente novamente na Central de Uploads.')
   if(lista.some(i=>i.estado!=='cancelado'&&i.dados.destino_padrao_id===entrada.dados.destino_padrao_id&&i.dados.titulo===entrada.dados.titulo))throw new Error('Já existe este nome na sua fila. Altere o complemento ou consulte o envio existente.')
   if(entrada.dados.duracao_segundos<1)throw new Error('Informe a duração do vídeo.')
   s.add({id,usuario,...entrada,nomeArquivo:entrada.arquivo.name,bytes:entrada.arquivo.size,estado:'aguardando',progresso:0,ordem:Math.max(agora,...lista.map(i=>i.ordem+1)),criadoEm:agora,iniciado:false} satisfies ItemFila)
  })}catch(e){if(e instanceof DOMException&&e.name==='QuotaExceededError')throw new Error('Armazenamento do navegador insuficiente. Aguarde alguns uploads ou libere espaço.');throw e}
  // O OK só é mostrado depois de a transação de armazenamento concluir.
  await atualizar(usuario).catch(()=>undefined);avisar()
 }
 function pausar(){if(!usuario)return;const p=!pausaRef.current;pausaRef.current=p;setPausada(p);try{localStorage.setItem(chavePausa(usuario),p?'1':'0')}catch{/* pausa válida nesta aba */}avisar()}
 async function acao(fn:(lista:ItemFila[],s:IDBObjectStore)=>void){if(!usuario)throw new Error('Sessão inválida.');await modificar(usuario,fn);await atualizar(usuario);avisar()}
 async function editar(id:string,complemento:string,duracao:number){
  if(!supabase||!usuario)throw new Error('Sessão inválida.')
  const extra=normalizeName(complemento)
  if(!/[A-Z0-9]/.test(extra)||extra.length>80)throw new Error('Informe um complemento válido de até 80 caracteres.')
  if(!Number.isInteger(duracao)||duracao<1||duracao>36000)throw new Error('Informe a duração inteira entre 1 e 36000 segundos.')
  const item=(await listar(usuario)).find(i=>i.id===id)
  if(!item||item.reenvio)throw new Error('Este envio não pode ser editado.')
  if(item.estado==='concluido'&&item.aprovacao&&item.resultado){
   const db=supabase
   if(!lockDisponivel)throw new Error('Use um navegador atualizado.')
   await navigator.locks.request('scc-correcao:'+id,async()=>{
    const atual=(await listar(usuario)).find(i=>i.id===id)
    if(!atual||atual.estado!=='concluido'||!atual.aprovacao||atual.reenvio||!atual.resultado)throw new Error('Envio indisponível.')
    if(atual.correcao&&(atual.correcao.complemento!==extra||atual.correcao.duracao!==duracao))throw new Error('Retome primeiro a correção pendente com os dados anteriores.')
    const {data:{session},error}=await db.auth.getSession()
    if(error||session?.user.id!==usuario||usuarioRef.current!==usuario)throw new Error('Sua sessão mudou. Entre novamente na conta original.')
    const tentativa={...atual,correcao:{complemento:extra,duracao}}
    await gravar(tentativa);await atualizar(usuario);avisar()
    const resposta=await fetch('https://uppdvhtmvprtwtppcfdm.supabase.co/functions/v1/google-drive-corrigir-metadados',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({envio_id:id,complemento:extra,duracao}),signal:AbortSignal.timeout(85000)})
    const retorno=await resposta.json()
    if(!resposta.ok||!retorno.ok){
     if(retorno.pendente===false){await gravar({...atual,correcao:undefined});await atualizar(usuario);avisar()}
     throw new Error(retorno.error||'Não foi possível confirmar a correção. Tente novamente.')
    }
    if(typeof retorno.campos?.titulo!=='string'||retorno.campos?.complemento_padrao!==extra||retorno.campos?.duracao_segundos!==duracao||retorno.nome!==retorno.campos.titulo+'.mp4')throw new Error('O servidor não confirmou os dados corrigidos. Tente novamente.')
    await gravar({...atual,correcao:undefined,dados:{...atual.dados,titulo:retorno.campos.titulo,complemento_padrao:extra,duracao_segundos:duracao},resultado:{...atual.resultado,nome:retorno.nome}})
    await atualizar(usuario);if(usuarioRef.current===usuario)setRevisao(v=>v+1);avisar(true)
   })
   return
  }
  if(item.estado!=='aguardando'||item.iniciado)throw new Error('O envio já iniciou ou não pode ser editado.')
  const {data,error}=await supabase.from('destinos_padronizacao').select('id,tipo,nome,ativo,drive_folder_id').eq('id',item.dados.destino_padrao_id).single()
  if(error||!data?.ativo||!data.drive_folder_id||data.tipo!==item.dados.tipo_padrao)throw new Error('O destino original não está disponível.')
  const titulo=nomeMaterial(data.tipo,data.nome,extra,String(duracao),item.dados.data_nome)
  if(!titulo||titulo.length>180)throw new Error('O nome padronizado é inválido ou muito longo.')
  await acao((lista,store)=>{
   const atual=lista.find(i=>i.id===id)
   if(!atual||atual.reenvio||atual.estado!=='aguardando'||atual.iniciado)throw new Error('O upload já iniciou. Nenhuma alteração foi feita.')
   if(atual.dados.titulo!==item.dados.titulo||atual.dados.complemento_padrao!==item.dados.complemento_padrao||atual.dados.duracao_segundos!==item.dados.duracao_segundos)throw new Error('O item foi alterado em outra aba. Confira os dados novamente.')
   if(lista.some(i=>i.id!==id&&i.estado!=='cancelado'&&i.dados.destino_padrao_id===atual.dados.destino_padrao_id&&i.dados.titulo===titulo))throw new Error('Já existe este nome na fila.')
   store.put({...atual,dados:{...atual.dados,titulo,complemento_padrao:extra,duracao_segundos:duracao}})
  })
 }
 const repetir=(id:string)=>acao((lista,s)=>{const i=lista.find(x=>x.id===id);if(i?.estado==='erro')s.put({...i,estado:'aguardando',erro:undefined,ordem:Math.max(Date.now(),...lista.map(j=>j.ordem+1))})})
 const cancelar=(id:string)=>acao((lista,s)=>{const i=lista.find(x=>x.id===id);if(!i||i.estado!=='aguardando'||i.iniciado)throw new Error('Somente itens ainda não iniciados podem ser cancelados.');s.put({...i,estado:'cancelado',arquivo:null})})
 const mover=(id:string,delta:number)=>acao((lista,s)=>{const livres=lista.filter(i=>i.estado==='aguardando'&&!i.iniciado),pos=livres.findIndex(i=>i.id===id),a=livres[pos],b=livres[pos+delta];if(pos<0||!a||!b)return;s.put({...a,ordem:b.ordem});s.put({...b,ordem:a.ordem})})
 const limpar=()=>acao((lista,s)=>{for(const i of lista)if((i.estado==='concluido'||i.estado==='cancelado')&&!i.correcao)s.delete(i.id)})
 return <FilaContext.Provider value={{itens:itensUsuario,pausada,pronta,erro,adicionar,editar,pausar,repetir,cancelar,mover,limpar,revisao}}>{children}</FilaContext.Provider>
}
export function useFilaUploads(){const c=useContext(FilaContext);if(!c)throw new Error('Fila de uploads indisponível.');return c}
