import { useEffect,useRef,useState } from 'react'
import { ArrowRightLeft,RefreshCw } from 'lucide-react'
import { consultarTransferenciaUsuario,transferirPendenciasUsuario,type UsuarioResumo,type TarefaTransferivel,type ResultadoTransferencia } from '../services/usuarios'

export default function TransferenciaPendencias({origem,usuarios,desabilitado,onOcupado,onConcluida}:{origem:UsuarioResumo;usuarios:UsuarioResumo[];desabilitado:boolean;onOcupado:(v:boolean)=>void;onConcluida:(r:ResultadoTransferencia)=>void}){
 const [aberto,setAberto]=useState(false)
 const [tarefas,setTarefas]=useState<TarefaTransferivel[]|null>(null)
 const [destino,setDestino]=useState('')
 const [confirmar,setConfirmar]=useState(false)
 const [ocupado,setOcupado]=useState(false)
 const [erro,setErro]=useState('')
 const [revisao,setRevisao]=useState(0)
 const lote=useRef<string|null>(null)
 const trava=useRef(false)
 const elegiveis=usuarios.filter(u=>u.id!==origem.id&&u.ativo&&!u.troca_senha_pendente&&(u.papel==='admin'||u.papel==='producao'))
 const substituto=elegiveis.find(u=>u.id===destino)
 useEffect(()=>{
  if(!aberto)return
  let vigente=true
  void consultarTransferenciaUsuario(origem.id).then(t=>{if(vigente)setTarefas(t)}).catch(e=>{if(vigente)setErro(e instanceof Error?e.message:'Consulta indisponível.')})
  return()=>{vigente=false}
 },[aberto,origem.id,revisao])
 function atualizar(){setTarefas(null);setErro('');setConfirmar(false);lote.current=null;setRevisao(v=>v+1)}
 function trocar(v:string){setDestino(v);setConfirmar(false);lote.current=null;setErro('')}
 async function transferir(){
  if(trava.current||desabilitado||!confirmar||!tarefas?.length||!substituto)return
  trava.current=true;setOcupado(true);onOcupado(true);setErro('')
  try{
   lote.current??=crypto.randomUUID()
   const r=await transferirPendenciasUsuario(origem.id,substituto.id,tarefas,lote.current)
   setAberto(false);setConfirmar(false);lote.current=null;onConcluida(r)
  }catch(e){setErro(e instanceof Error?e.message:'Resultado não confirmado. Tente a mesma operação novamente.')}
  finally{trava.current=false;setOcupado(false);onOcupado(false)}
 }
 return <div className="rounded-xl border border-white/10 bg-[#101010] p-4">
  <div className="flex items-center gap-2"><ArrowRightLeft size={17} className="text-[#e2fa00]"/><h3 className="text-sm font-bold">Transferir tarefas pendentes</h3></div>
  <p className="mt-2 text-xs leading-5 text-white/60">Opcional. Transfira as responsabilidades e participações nas tarefas não concluídas, sem alterar autoria ou registros anteriores. A conta não será excluída nesta etapa.</p>
  {!aberto?<button type="button" disabled={desabilitado||ocupado} onClick={()=>{setAberto(true);atualizar()}} className="mt-3 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/80">Selecionar substituto</button>:<>
   <label className="mt-3 block text-xs font-semibold text-white/70">Novo responsável<select disabled={ocupado||desabilitado} value={destino} onChange={e=>trocar(e.target.value)} className="mt-2 w-full rounded-lg border border-white/15 bg-[#1f1f1f] p-3 text-sm"><option value="">Selecione um colaborador</option>{elegiveis.map(u=><option key={u.id} value={u.id}>{u.nome}</option>)}</select></label>
   {!elegiveis.length&&<p className="mt-2 text-xs text-amber-300">Nenhum substituto ativo com acesso ao Kanban.</p>}
   <div className="mt-3 flex items-center justify-between gap-2"><span className="text-xs font-semibold">{tarefas?tarefas.length+' tarefas na prévia':'Consultando tarefas…'}</span><button type="button" disabled={ocupado||desabilitado} onClick={atualizar} className="inline-flex items-center gap-1 text-xs text-white/60"><RefreshCw size={13}/> Atualizar</button></div>
   {tarefas&&<div className="mt-2 max-h-48 space-y-2 overflow-y-auto">{tarefas.length===0?<p className="text-xs text-white/55">Não há tarefas pendentes atribuídas.</p>:tarefas.map(t=><div key={t.id} className="rounded-lg border border-white/10 p-2"><p className="break-words text-xs font-semibold">{t.titulo}</p><p className="mt-1 text-[11px] text-white/55">{[t.responsavel?'Responsável':null,t.participante?'Participante':null].filter(Boolean).join(' · ')}</p></div>)}</div>}
   {erro&&<p role="alert" className="mt-3 rounded-lg bg-red-400/10 p-3 text-xs text-red-200">{erro}</p>}
   <label className="mt-3 flex items-start gap-2 text-xs leading-5 text-white/70"><input type="checkbox" disabled={ocupado||desabilitado||!tarefas?.length||!substituto} checked={confirmar} onChange={e=>setConfirmar(e.target.checked)} className="mt-1 accent-[#e2fa00]"/>Confirmo a transferência das tarefas listadas para {substituto?.nome??'o colaborador selecionado'}. As concluídas permanecem inalteradas.</label>
   <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={ocupado||desabilitado||!confirmar||!substituto||!tarefas?.length} onClick={()=>void transferir()} className="rounded-lg bg-[#e2fa00] px-4 py-2.5 text-xs font-bold text-black disabled:opacity-40">{ocupado?'Transferindo…':'Transferir pendências'}</button><button type="button" disabled={ocupado||desabilitado} onClick={()=>{setAberto(false);setConfirmar(false);lote.current=null}} className="rounded-lg border border-white/15 px-3 py-2.5 text-xs text-white/70">Cancelar transferência</button></div>
  </>}
 </div>
}
