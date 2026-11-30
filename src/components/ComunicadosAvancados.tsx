import { useCallback,useEffect,useMemo,useRef,useState } from 'react'
import { Bell,Mail,Users,RefreshCw,Search,ShieldCheck,Megaphone } from 'lucide-react'
import { supabase } from '../lib/supabase'
type Pessoa={id:string;nome:string;papel:string;setor:string|null;cargo:string|null;email:string|null}
type Registro={id:string;titulo:string;mensagem:string;canal_interno:boolean;canal_email:boolean;criado_em:string;total:number;autor:string|null;nomes:string[];lidas:number;aceitos:number}
type Painel={pessoas:Pessoa[];historico:Registro[];global:boolean}
const rotulos:Record<string,string>={producao:'Produção',opec:'OPEC',master:'Master',colaborador:'Colaborador',coordenador:'Coordenador',diretor:'Diretor',adm_desenvolvedor:'Administrador desenvolvedor',admin:'Administrador',leitor:'Leitor'}
const nome=(v:string|null)=>v?(rotulos[v]??v):'Sem classificação'
const data=(v:string)=>new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})
const campo='mt-2 w-full rounded-xl border border-white/15 bg-[#101010] p-3 text-sm text-white outline-none focus:border-[#e2fa00]'
const btn='inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2.5 text-xs font-semibold text-white/80 hover:bg-white/10 disabled:opacity-40'
export default function ComunicadosAvancados({somenteHistorico=false,onPublicado}:{somenteHistorico?:boolean;onPublicado?:()=>void}){
 const [painel,setPainel]=useState<Painel|null>(null)
 const [carregando,setCarregando]=useState(true)
 const [ocupado,setOcupado]=useState(false)
 const [erro,setErro]=useState('')
 const [feedback,setFeedback]=useState('')
 const [titulo,setTitulo]=useState('')
 const [mensagem,setMensagem]=useState('')
 const [interno,setInterno]=useState(true)
 const [email,setEmail]=useState(false)
 const [busca,setBusca]=useState('')
 const [setor,setSetor]=useState('')
 const [cargo,setCargo]=useState('')
 const [ids,setIds]=useState<string[]>([])
 const [confirmar,setConfirmar]=useState(false)
 const [incerto,setIncerto]=useState(false)
 const pedido=useRef<string|null>(null)
 const seq=useRef(0)
 const carregar=useCallback(async()=>{
  if(!supabase)return
  const atual=++seq.current;setCarregando(true);setErro('')
  try{
   const {data,error}=await supabase.rpc('scc_comunicados_painel')
   if(atual!==seq.current)return
   if(error||!Array.isArray(data?.pessoas)||!Array.isArray(data?.historico))throw Error('Consulta indisponível')
   setPainel(data as Painel)
  }catch{if(atual===seq.current){setPainel(null);setErro('Não foi possível carregar os destinatários ou o histórico.')}}
  finally{if(atual===seq.current)setCarregando(false)}
 },[])
 useEffect(()=>{void carregar();return()=>{seq.current++}},[carregar])
 const pessoas=useMemo(()=>painel?.pessoas??[],[painel])
 const setores=useMemo(()=>Array.from(new Set(pessoas.map(p=>p.setor).filter((v):v is string=>Boolean(v)))),[pessoas])
 const cargos=useMemo(()=>Array.from(new Set(pessoas.map(p=>p.cargo).filter((v):v is string=>Boolean(v)))),[pessoas])
 const filtradas=pessoas.filter(p=>(!setor||p.setor===setor)&&(!cargo||p.cargo===cargo)&&(!busca||p.nome.toLocaleLowerCase('pt-BR').includes(busca.toLocaleLowerCase('pt-BR'))))
 const selecionadas=pessoas.filter(p=>ids.includes(p.id))
 const invalido=!painel||titulo.trim().length<3||mensagem.trim().length<3||ids.length===0||ids.length>90||selecionadas.length!==ids.length||(!interno&&!email)||(email&&(!painel.global||selecionadas.some(p=>!p.email)))
 const travado=ocupado||confirmar||incerto
 function alterar(){pedido.current=null;setConfirmar(false);setFeedback('');setErro('')}
 function selecionar(novos:string[]){alterar();setIds(v=>Array.from(new Set([...v,...novos])))}
 function alternar(id:string){alterar();setIds(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id])}
 async function publicar(){
  if(!supabase||ocupado||invalido)return
  if(!confirmar&&!incerto){pedido.current=crypto.randomUUID();setConfirmar(true);setFeedback('');setErro('');return}
  if(!pedido.current)return
  setOcupado(true);setErro('');setFeedback('')
  try{
   const {data,error}=await supabase.rpc('scc_publicar_comunicado',{p_id:pedido.current,p_titulo:titulo.trim(),p_mensagem:mensagem.trim(),p_interno:interno,p_email:email,p_destinatarios:ids,p_emails:Object.fromEntries(selecionadas.map(p=>[p.id,p.email]))})
   if(error||!data?.id){
    if(error?.code&&['22023','42501','55000'].includes(error.code)){
     setConfirmar(false);setIncerto(false);pedido.current=null;setErro(error.message||'Publicação bloqueada.');return
    }
    setIncerto(true);setConfirmar(true);setErro('Resultado não confirmado. Verifique o histórico ou repita a confirmação com o mesmo identificador, sem duplicar o comunicado.');return
   }
   setFeedback('Comunicado registrado para '+data.total+' destinatário(s).'+(email?' E-mails encaminhados à fila, sem confirmação de entrega.':' Notificações internas publicadas.'))
   setTitulo('');setMensagem('');setIds([]);setInterno(true);setEmail(false);setConfirmar(false);setIncerto(false);pedido.current=null
   await carregar();onPublicado?.()
  }catch{setIncerto(true);setConfirmar(true);setErro('Resultado não confirmado. Repita a confirmação com o mesmo identificador para evitar duplicidade.')}
  finally{setOcupado(false)}
 }
 return <section className="mt-4 rounded-2xl border border-white/10 bg-[#1f1f1f] p-4 sm:p-6">
  <div className="flex flex-wrap justify-between gap-3"><div><h2 className="flex items-center gap-2 text-xl font-extrabold scc-ux-section-title"><Megaphone size={20}/>{somenteHistorico?'Comunicados personalizados':'Novo comunicado'}</h2><p className="mt-2 text-xs leading-5 text-white/55">{somenteHistorico?'Últimos 30 comunicados avançados.':'Escolha os destinatários exatos, revise o conteúdo e confirme a publicação.'}</p></div><button type="button" disabled={carregando||ocupado||confirmar||incerto} onClick={()=>void carregar()} className={btn}><RefreshCw size={15}/> Atualizar</button></div>
  {erro&&<p role="alert" className="mt-4 rounded-xl bg-red-400/10 p-3 text-sm text-red-200">{erro}</p>}
  {feedback&&<p role="status" className="mt-4 rounded-xl bg-emerald-400/10 p-3 text-sm text-emerald-300">{feedback}</p>}
  {carregando?<p className="py-8 text-sm text-white/50">Carregando…</p>:painel&&<>
   {!somenteHistorico&&<div className="mt-5 grid min-w-0 gap-5 xl:grid-cols-2">
    <div className="min-w-0 space-y-4">
     <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><p className="flex items-center gap-2 text-sm font-bold"><Users size={17}/> Destinatários</p><div className="relative mt-3"><Search size={15} className="absolute left-3 top-3.5 text-white/40"/><input aria-label="Buscar colaborador" disabled={travado} value={busca} onChange={e=>setBusca(e.target.value)} placeholder="Buscar colaborador" className={campo+' !mt-0 pl-9'}/></div>
      <div className="mt-2 grid grid-cols-2 gap-2"><label className="text-xs text-white/60">Setor<select disabled={travado} value={setor} onChange={e=>setSetor(e.target.value)} className={campo}><option value="">Todos</option>{setores.map(s=><option key={s} value={s}>{nome(s)}</option>)}</select></label><label className="text-xs text-white/60">Cargo<select disabled={travado} value={cargo} onChange={e=>setCargo(e.target.value)} className={campo}><option value="">Todos</option>{cargos.map(c=><option key={c} value={c}>{nome(c)}</option>)}</select></label></div>
      <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={travado||!pessoas.length} onClick={()=>selecionar(pessoas.map(p=>p.id))} className={btn}>Todos ativos</button><button type="button" disabled={travado||!filtradas.length} onClick={()=>selecionar(filtradas.map(p=>p.id))} className={btn}>Selecionar filtrados</button><button type="button" disabled={travado||!ids.length} onClick={()=>{alterar();setIds([])}} className={btn}>Limpar</button></div>
      <p className="mt-3 text-xs font-semibold text-[#e2fa00]">{ids.length} selecionado(s) · máximo 90</p>
      <div className="mt-2 max-h-64 space-y-1 overflow-y-auto">{filtradas.map(p=><label key={p.id} className="flex items-start gap-3 rounded-lg border border-white/5 p-2 hover:bg-white/5"><input type="checkbox" disabled={travado} checked={ids.includes(p.id)} onChange={()=>alternar(p.id)} className="mt-1 accent-[#e2fa00]"/><span className="min-w-0"><span className="block break-words text-sm font-semibold">{p.nome}</span><span className="block text-[11px] text-white/50">{nome(p.setor)} · {nome(p.cargo)} · {p.email?'E-mail confirmado':'Sem e-mail confirmado'}</span></span></label>)}</div>
     </div>
     <label className="block text-xs font-semibold text-white/70">Título<input className={campo} disabled={travado} maxLength={120} value={titulo} onChange={e=>{alterar();setTitulo(e.target.value)}}/></label>
     <label className="block text-xs font-semibold text-white/70">Mensagem<textarea className={campo} disabled={travado} maxLength={2000} rows={6} value={mensagem} onChange={e=>{alterar();setMensagem(e.target.value)}}/><span className="mt-1 block text-right text-white/45">{mensagem.length}/2000</span></label>
     <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><p className="text-sm font-bold">Canais</p><label className="mt-3 flex items-center gap-3 text-sm"><input type="checkbox" checked={interno} disabled={travado} onChange={e=>{alterar();setInterno(e.target.checked)}} className="accent-[#e2fa00]"/><Bell size={16}/> Sino do sistema</label><label className="mt-3 flex items-center gap-3 text-sm"><input type="checkbox" checked={email} disabled={travado||!painel.global} onChange={e=>{alterar();setEmail(e.target.checked)}} className="accent-[#e2fa00]"/><Mail size={16}/> E-mail institucional</label>{!painel.global&&<p className="mt-3 text-xs leading-5 text-amber-200"><ShieldCheck size={14} className="mr-1 inline"/> E-mail bloqueado pela autorização global. Publicação interna disponível.</p>}{email&&selecionadas.some(p=>!p.email)&&<p className="mt-3 text-xs text-amber-200">Remova os destinatários sem e-mail confirmado.</p>}</div>
    </div>
    <div className="min-w-0 space-y-4"><div className="rounded-xl border border-white/10 bg-[#101010] p-4"><p className="text-xs font-bold uppercase tracking-wide text-white/50">Prévia do comunicado</p><h3 className="mt-3 break-words text-xl font-bold">{titulo.trim()||'Título do comunicado'}</h3><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-white/75">{mensagem.trim()||'A mensagem aparecerá aqui.'}</p></div>
     <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><p className="text-sm font-bold">Público confirmado · {selecionadas.length}</p><p className="mt-1 text-xs text-white/50">A seleção é fixa: alterações nos filtros não removem pessoas já selecionadas.</p><div className="mt-3 max-h-64 space-y-2 overflow-y-auto">{selecionadas.map(p=><div key={p.id} className="flex items-start justify-between gap-2 rounded-lg bg-white/5 p-2"><span className="min-w-0 break-words text-xs">{p.nome}{email&&<span className="mt-1 block break-all text-white/55">{p.email??'E-mail indisponível'}</span>}</span><button type="button" disabled={travado} onClick={()=>alternar(p.id)} aria-label={'Remover '+p.nome} className="text-xs text-white/50 hover:text-white">Remover</button></div>)}</div></div>
     {confirmar&&<div className="rounded-xl border border-amber-400/25 bg-amber-400/5 p-4 text-sm text-amber-200">{incerto?'Resultado incerto. Repetir com o mesmo identificador não cria duplicidade.':'Confirme a publicação para '+ids.length+' pessoa(s), por '+(interno&&email?'sino e e-mail':interno?'sino':'e-mail')+'.'}{email&&<p className="mt-2 text-xs">A mensagem completa será enviada para os endereços confirmados acima.</p>}</div>}
     <div className="flex flex-wrap gap-2"><button type="button" disabled={ocupado||invalido} onClick={()=>void publicar()} className="rounded-xl bg-[#e2fa00] px-5 py-3 text-sm font-bold text-black disabled:opacity-40">{ocupado?'Publicando…':incerto?'Confirmar novamente':confirmar?'Confirmar publicação':'Revisar publicação'}</button>{confirmar&&!incerto&&<button type="button" disabled={ocupado} onClick={()=>setConfirmar(false)} className={btn}>Voltar à edição</button>}</div>
    </div>
   </div>}
   <div className="mt-6 space-y-2"><h3 className="text-sm font-bold">Histórico avançado · últimos 30</h3>{!painel.historico.length?<p className="py-6 text-sm text-white/50">Nenhum comunicado personalizado publicado.</p>:painel.historico.map(r=><details key={r.id} className="rounded-xl border border-white/10 bg-[#101010] p-4"><summary className="cursor-pointer break-words text-sm font-bold">{r.titulo}<span className="mt-1 block text-xs font-normal text-white/50">{data(r.criado_em)} · {r.autor??'Administrador'} · {r.total} destinatário(s)</span></summary><p className="mt-3 whitespace-pre-wrap break-words text-sm text-white/75">{r.mensagem}</p><p className="mt-3 text-xs text-white/60">{r.nomes.join(', ')}</p><p className="mt-2 text-xs text-white/55">{r.canal_interno?'Sino: '+r.lidas+'/'+r.total+' lidas · ':''}{r.canal_email?'Gmail: '+r.aceitos+'/'+r.total+' aceitos (não confirma entrega)':''}</p><p className="mt-1 break-all text-[10px] text-white/40">ID: {r.id}</p></details>)}</div>
  </>}
 </section>
}
