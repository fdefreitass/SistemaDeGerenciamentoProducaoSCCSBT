import { useEffect,useRef,useState,type DragEvent } from 'react'
import { Link } from 'react-router'
import { ChevronDown,ChevronRight,Network,ArrowUpRight,RefreshCw,GripVertical,ArrowRightLeft } from 'lucide-react'
import { obterSupabase } from '../lib/supabase'
import Avatar from './Avatar'
import { confirmarScc,processarScc } from './FeedbackScc'
import type { UsuarioResumo } from '../services/usuarios'
import type { AreaOrganizacional } from '../pages/Organizacao'

type Vinculo={usuario_id:string;area_id:string;funcao:'coordenador'|'colaborador'|'diretor'}
type Hierarquia={perfil_id:string;setor:'producao'|'master'|'opec'|null;cargo:'adm_desenvolvedor'|'diretor'|'coordenador'|'colaborador'}
const rotulos={adm_desenvolvedor:'ADM Desenvolvedor',diretor:'Diretor',coordenador:'Coordenador',colaborador:'Colaborador'}
const setores={producao:'Produção',master:'Master',opec:'OPEC'}
export default function ArvoreAdministrativa({usuarios,hierarquia,meuId,ocupado,aoSelecionar}:{usuarios:UsuarioResumo[];hierarquia:Hierarquia[];meuId?:string;ocupado:boolean;aoSelecionar:(id:string)=>void}){
 const [dados,setDados]=useState<{areas:AreaOrganizacional[];vinculos:Vinculo[]}|null>(null)
 const [erro,setErro]=useState('')
 const [revisao,setRevisao]=useState(0)
 const [fechadas,setFechadas]=useState<string[]>([])
 const [arrastado,setArrastado]=useState('')
 const [sobre,setSobre]=useState('')
 const [movendo,setMovendo]=useState(false)
 const trava=useRef(false)
 const [manual,setManual]=useState('')
 const painelManual=useRef<HTMLDivElement>(null)
 useEffect(()=>{if(manual){painelManual.current?.scrollIntoView({block:'nearest'});painelManual.current?.querySelector('select')?.focus({preventScroll:true})}},[manual])
 const [destinoManual,setDestinoManual]=useState('')
 const [funcaoManual,setFuncaoManual]=useState<Vinculo['funcao']>('colaborador')
 const podeGerir=hierarquia.some(h=>h.perfil_id===meuId&&h.cargo==='adm_desenvolvedor')
 useEffect(()=>{
  let vigente=true
  const db=obterSupabase()
  void Promise.all([db.from('organizacao_areas').select('id,pai_id,nome,cor_hex,ativo,raiz,ordem').order('ordem').order('nome'),db.from('organizacao_vinculos').select('usuario_id,area_id,funcao')]).then(([a,v])=>{
   if(a.error||v.error)throw Error('Não foi possível consultar a estrutura organizacional.')
   if(vigente){setDados({areas:(a.data??[]) as AreaOrganizacional[],vinculos:(v.data??[]) as Vinculo[]});setErro('')}
  }).catch(e=>{if(vigente){setDados(null);setErro(e instanceof Error?e.message:'Consulta indisponível.')}})
  return()=>{vigente=false}
 },[usuarios,revisao])
 const areas=dados?.areas??[]
 const vinculos=dados?.vinculos??[]
 const membros=usuarios.filter(u=>vinculos.some(v=>v.usuario_id===u.id&&areas.some(a=>a.id===v.area_id)))
 const semArea=usuarios.filter(u=>!membros.some(m=>m.id===u.id)&&!hierarquia.some(h=>h.perfil_id===u.id&&h.cargo==='adm_desenvolvedor'))
 const adms=usuarios.filter(u=>hierarquia.some(h=>h.perfil_id===u.id&&h.cargo==='adm_desenvolvedor'))
 const raizes=areas.filter(a=>a.raiz||!a.pai_id||!areas.some(p=>p.id===a.pai_id))
 function podeMover(u:UsuarioResumo){return podeGerir&&u.ativo&&!u.troca_senha_pendente&&u.id!==meuId&&!hierarquia.some(h=>h.perfil_id===u.id&&h.cargo==='adm_desenvolvedor')}
 function funcaoAtual(u:UsuarioResumo):Vinculo['funcao']{
  const v=vinculos.find(v=>v.usuario_id===u.id)
  const h=hierarquia.find(h=>h.perfil_id===u.id)
  return v?.funcao??(h?.cargo==='coordenador'||h?.cargo==='diretor'?h.cargo:'colaborador')
 }
 function abrirManual(u:UsuarioResumo){
  setManual(u.id);setDestinoManual(vinculos.find(v=>v.usuario_id===u.id)?.area_id??'');setFuncaoManual(funcaoAtual(u))
 }
 async function mover(id:string,areaId:string,funcao?:Vinculo['funcao']){
  const u=usuarios.find(u=>u.id===id),a=areas.find(a=>a.id===areaId),anterior=vinculos.find(v=>v.usuario_id===id)
  setArrastado('');setSobre('')
  if(trava.current||ocupado||!u||!a?.ativo||!podeMover(u))return
  const papel=funcao??funcaoAtual(u)
  if(anterior?.area_id===a.id&&anterior.funcao===papel){setManual('');return}
  trava.current=true;setMovendo(true)
  try{
   const origem=areas.find(x=>x.id===anterior?.area_id)?.nome??'Sem vínculo'
   if(!await confirmarScc(u.nome+': '+origem+' → '+a.nome+' ('+rotulos[papel]+'). A área define o alcance dos relatórios; as entregas anteriores conservam seus vínculos históricos. O cargo e setor de acesso não serão alterados.','Confirmar vínculo','Salvar vínculo'))return
   const f=processarScc('Atualizando vínculo organizacional.')
   try{
    const db=obterSupabase()
    const valores={area_id:a.id,funcao:papel}
    const r=anterior?await db.from('organizacao_vinculos').update(valores).eq('usuario_id',u.id).eq('area_id',anterior.area_id).eq('funcao',anterior.funcao).select('usuario_id,area_id,funcao').maybeSingle():await db.from('organizacao_vinculos').insert({usuario_id:u.id,...valores}).select('usuario_id,area_id,funcao').single()
    if(r.error||!r.data)throw Error('Não foi possível salvar o vínculo. Atualize a árvore e tente novamente.')
    const novo=r.data as Vinculo
    setDados(d=>d?{...d,vinculos:[...d.vinculos.filter(v=>v.usuario_id!==u.id),novo]}:d)
    setManual('');setFechadas([]);setRevisao(v=>v+1)
    f.sucesso('Vínculo atualizado com sucesso.')
   }catch(e){f.erro(e instanceof Error?e.message:'Falha ao atualizar vínculo.')}
  }finally{trava.current=false;setMovendo(false)}
 }
 function arrastar(e:DragEvent<HTMLButtonElement>,u:UsuarioResumo){
  if(!podeMover(u)||movendo||ocupado){e.preventDefault();return}
  e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-scc-colaborador',u.id);setArrastado(u.id)
 }
 function aceita(a:AreaOrganizacional){return Boolean(arrastado&&podeGerir&&a.ativo&&!movendo&&!ocupado)}
 function pessoa(u:UsuarioResumo,funcao?:Vinculo['funcao']){
  const h=hierarquia.find(h=>h.perfil_id===u.id)
  return <div key={u.id} className={"flex items-center gap-1 rounded-lg "+(arrastado===u.id?"opacity-50":"")}><button type="button" disabled={ocupado||u.id===meuId||h?.cargo==='adm_desenvolvedor'} onClick={()=>aoSelecionar(u.id)} className="flex w-full min-w-0 items-center gap-2 rounded-lg border border-transparent p-2 text-left hover:border-white/10 hover:bg-white/5 disabled:cursor-default">
   <Avatar id={u.id} nome={u.nome} tamanho={32}/><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{u.nome}</strong><span className="block text-[11px] text-white/55">{funcao?rotulos[funcao]:h?rotulos[h.cargo]:'Cargo não definido'}{!u.ativo?' · Inativo':''}</span>{funcao&&h&&funcao!==h.cargo&&<span className="block text-[10px] text-white/40">Cargo de acesso: {rotulos[h.cargo]}</span>}{!funcao&&h?.setor&&<span className="block text-[10px] text-white/40">{setores[h.setor]}</span>}</span>
  </button>{podeMover(u)&&<><button type="button" draggable={!movendo&&!ocupado} disabled={movendo||ocupado} onDragStart={e=>arrastar(e,u)} onDragEnd={()=>{setArrastado('');setSobre('')}} title="Arraste para outra área" aria-label={`Arrastar ${u.nome}`} className="hidden cursor-grab touch-none rounded-md p-2 text-white/45 hover:bg-white/10 hover:text-[#e2fa00] active:cursor-grabbing sm:inline-flex"><GripVertical size={17}/></button><button type="button" disabled={movendo||ocupado} onClick={()=>abrirManual(u)} title="Mover colaborador" aria-label={`Mover ${u.nome}`} className="rounded-md p-2 text-white/50 hover:bg-white/10 hover:text-[#e2fa00]"><ArrowRightLeft size={16}/></button></>}</div>
 }
 function ramo(a:AreaOrganizacional,visitados:string[]=[]):React.ReactNode{
  if(visitados.includes(a.id))return null
  const filhos=areas.filter(x=>x.pai_id===a.id&&!visitados.includes(x.id))
  const aberto=!fechadas.includes(a.id)
  const pessoas=vinculos.filter(v=>v.area_id===a.id).flatMap(v=>{const u=usuarios.find(u=>u.id===v.usuario_id);return u?[{u,v}]:[]}).sort((x,y)=>(x.v.funcao==='colaborador'?1:0)-(y.v.funcao==='colaborador'?1:0)||x.u.nome.localeCompare(y.u.nome,'pt-BR'))
  return <div key={a.id} onDragOver={e=>{if(arrastado){e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect=aceita(a)?'move':'none';setSobre(aceita(a)?a.id:'')}}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setSobre(v=>v===a.id?'':v)}} onDrop={e=>{if(!arrastado)return;e.preventDefault();e.stopPropagation();if(!aceita(a)){setArrastado('');setSobre('');return;}const id=e.dataTransfer.getData('application/x-scc-colaborador');if(id===arrastado)void mover(id,a.id);else{setArrastado('');setSobre('')}}} className={"min-w-0 self-start rounded-xl border bg-[#101010] p-3 transition-colors sm:p-4 "+(sobre===a.id&&aceita(a)?"border-[#e2fa00] bg-[#e2fa00]/10 ring-1 ring-[#e2fa00]/50":arrastado&&aceita(a)?"border-dashed border-[#e2fa00]/35":"border-white/10")}>
   <button type="button" aria-expanded={aberto} onClick={()=>setFechadas(v=>aberto?[...v,a.id]:v.filter(id=>id!==a.id))} className="flex w-full min-w-0 items-center gap-2 text-left">
    {aberto?<ChevronDown size={16} className="shrink-0 text-white/50"/>:<ChevronRight size={16} className="shrink-0 text-white/50"/>}<span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{background:a.cor_hex}}/><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{a.nome}{!a.ativo?' · Inativa':''}</strong><span className="text-[11px] text-white/50">{pessoas.length} vínculo(s) direto(s) · {filhos.length} subdivisão(ões)</span></span>
   </button>
   {sobre===a.id&&aceita(a)&&<p className="mt-2 rounded-lg border border-dashed border-[#e2fa00]/40 p-2 text-xs text-[#e2fa00]">Solte aqui para vincular à área {a.nome}</p>}
   {aberto&&<><div className="mt-2 space-y-1">{pessoas.map(({u,v})=>pessoa(u,v.funcao))}{!pessoas.length&&<p className="px-2 py-1 text-xs text-white/45">Sem colaboradores vinculados diretamente.</p>}</div>{filhos.length>0&&<div className={'mt-3 grid min-w-0 gap-3 border-l border-white/15 pl-3 '+(a.raiz?'xl:grid-cols-3':'')}>{filhos.map(f=>ramo(f,[...visitados,a.id]))}</div>}</>}
  </div>
 }
 return <div className="mt-5 space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2 text-sm font-bold"><Network size={18} className="text-[#e2fa00]"/> Árvore organizacional</div><div className="flex flex-wrap gap-2"><button type="button" disabled={movendo||ocupado} onClick={()=>{setDados(null);setErro('');setRevisao(v=>v+1)}} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs text-white/75"><RefreshCw size={14}/> Atualizar</button>{podeGerir&&<Link to="/organizacao" className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/75">Gerenciar estrutura <ArrowUpRight size={14}/></Link>}</div></div>
  {podeGerir&&<p className="text-xs leading-5 text-white/55">Arraste pelo ícone de seis pontos para uma área ou use as setas de transferência ao lado do colaborador. A alteração será confirmada antes de salvar.</p>}
  {manual&&<div ref={painelManual} className="rounded-xl border border-[#e2fa00]/25 bg-[#101010] p-4"><h3 className="text-sm font-bold">Mover {usuarios.find(u=>u.id===manual)?.nome??'colaborador'}</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs text-white/65">Área de destino<select disabled={movendo} value={destinoManual} onChange={e=>setDestinoManual(e.target.value)} className="mt-2 w-full rounded-lg border border-white/15 bg-[#1f1f1f] p-3 text-sm text-white"><option value="">Selecione...</option>{areas.filter(a=>a.ativo).map(a=><option key={a.id} value={a.id}>{a.nome}</option>)}</select></label><label className="text-xs text-white/65">Função na área<select disabled={movendo} value={funcaoManual} onChange={e=>setFuncaoManual(e.target.value as Vinculo['funcao'])} className="mt-2 w-full rounded-lg border border-white/15 bg-[#1f1f1f] p-3 text-sm text-white"><option value="coordenador">Coordenador</option><option value="colaborador">Colaborador</option><option value="diretor">Diretor</option></select></label></div><p className="mt-2 text-xs text-white/50">A função na área afeta os relatórios. O cargo de acesso é gerenciado separadamente.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={movendo||ocupado||!destinoManual} onClick={()=>void mover(manual,destinoManual,funcaoManual)} className="rounded-lg bg-[#e2fa00] px-4 py-2 text-xs font-bold text-black disabled:opacity-40">Salvar vínculo</button><button type="button" disabled={movendo} onClick={()=>setManual('')} className="rounded-lg border border-white/15 px-4 py-2 text-xs text-white/75">Cancelar</button></div></div>}
  {erro?<p role="alert" className="rounded-xl border border-red-400/20 p-3 text-xs text-red-300">{erro}</p>:!dados?<p role="status" className="text-xs text-white/55">Carregando áreas e vínculos…</p>:<>
   <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><h3 className="text-xs font-bold uppercase tracking-wider text-white/65">ADM Desenvolvedor</h3><div className="mt-2">{adms.map(u=>pessoa(u))}{!adms.length&&<p className="text-xs text-white/45">Nenhum colaborador.</p>}</div></div>
   <div className="space-y-3">{raizes.map(a=>ramo(a))}{!raizes.length&&<p className="text-xs text-white/55">Nenhuma área cadastrada.</p>}</div>
   <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><h3 className="text-xs font-bold uppercase tracking-wider text-white/65">{podeGerir?'Sem vínculo na árvore':'Sem vínculo visível na árvore'}</h3><p className="mt-1 text-xs text-white/50">Cargo e setor não substituem o vínculo de área usado nos relatórios.</p><div className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">{semArea.map(u=>pessoa(u))}</div>{!semArea.length&&<p className="mt-2 text-xs text-white/45">Nenhum colaborador sem vínculo.</p>}</div>
  </>}
 </div>
}
