import { useEffect,useState } from 'react'
import { Link } from 'react-router'
import { ChevronDown,ChevronRight,Network,ArrowUpRight,RefreshCw } from 'lucide-react'
import { obterSupabase } from '../lib/supabase'
import Avatar from './Avatar'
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
 function pessoa(u:UsuarioResumo,funcao?:Vinculo['funcao']){
  const h=hierarquia.find(h=>h.perfil_id===u.id)
  return <button key={u.id} type="button" disabled={ocupado||u.id===meuId||h?.cargo==='adm_desenvolvedor'} onClick={()=>aoSelecionar(u.id)} className="flex w-full min-w-0 items-center gap-2 rounded-lg border border-transparent p-2 text-left hover:border-white/10 hover:bg-white/5 disabled:cursor-default">
   <Avatar id={u.id} nome={u.nome} tamanho={32}/><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{u.nome}</strong><span className="block text-[11px] text-white/55">{funcao?rotulos[funcao]:h?rotulos[h.cargo]:'Cargo não definido'}{!u.ativo?' · Inativo':''}</span>{funcao&&h&&funcao!==h.cargo&&<span className="block text-[10px] text-white/40">Cargo de acesso: {rotulos[h.cargo]}</span>}{!funcao&&h?.setor&&<span className="block text-[10px] text-white/40">{setores[h.setor]}</span>}</span>
  </button>
 }
 function ramo(a:AreaOrganizacional,visitados:string[]=[]):React.ReactNode{
  if(visitados.includes(a.id))return null
  const filhos=areas.filter(x=>x.pai_id===a.id&&!visitados.includes(x.id))
  const aberto=!fechadas.includes(a.id)
  const pessoas=vinculos.filter(v=>v.area_id===a.id).flatMap(v=>{const u=usuarios.find(u=>u.id===v.usuario_id);return u?[{u,v}]:[]}).sort((x,y)=>(x.v.funcao==='colaborador'?1:0)-(y.v.funcao==='colaborador'?1:0)||x.u.nome.localeCompare(y.u.nome,'pt-BR'))
  return <div key={a.id} className="min-w-0 rounded-xl border border-white/10 bg-[#101010] p-3 sm:p-4">
   <button type="button" aria-expanded={aberto} onClick={()=>setFechadas(v=>aberto?[...v,a.id]:v.filter(id=>id!==a.id))} className="flex w-full min-w-0 items-center gap-2 text-left">
    {aberto?<ChevronDown size={16} className="shrink-0 text-white/50"/>:<ChevronRight size={16} className="shrink-0 text-white/50"/>}<span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{background:a.cor_hex}}/><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{a.nome}{!a.ativo?' · Inativa':''}</strong><span className="text-[11px] text-white/50">{pessoas.length} vínculo(s) direto(s) · {filhos.length} subdivisão(ões)</span></span>
   </button>
   {aberto&&<><div className="mt-2 space-y-1">{pessoas.map(({u,v})=>pessoa(u,v.funcao))}{!pessoas.length&&<p className="px-2 py-1 text-xs text-white/45">Sem colaboradores vinculados diretamente.</p>}</div>{filhos.length>0&&<div className={'mt-3 grid min-w-0 gap-3 border-l border-white/15 pl-3 '+(a.raiz?'xl:grid-cols-3':'')}>{filhos.map(f=>ramo(f,[...visitados,a.id]))}</div>}</>}
  </div>
 }
 return <div className="mt-5 space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2 text-sm font-bold"><Network size={18} className="text-[#e2fa00]"/> Árvore organizacional</div><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>{setDados(null);setErro('');setRevisao(v=>v+1)}} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs text-white/75"><RefreshCw size={14}/> Atualizar</button>{podeGerir&&<Link to="/organizacao" className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/75">Gerenciar estrutura <ArrowUpRight size={14}/></Link>}</div></div>
  {erro?<p role="alert" className="rounded-xl border border-red-400/20 p-3 text-xs text-red-300">{erro}</p>:!dados?<p role="status" className="text-xs text-white/55">Carregando áreas e vínculos…</p>:<>
   <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><h3 className="text-xs font-bold uppercase tracking-wider text-white/65">ADM Desenvolvedor</h3><div className="mt-2">{adms.map(u=>pessoa(u))}{!adms.length&&<p className="text-xs text-white/45">Nenhum colaborador.</p>}</div></div>
   <div className="space-y-3">{raizes.map(a=>ramo(a))}{!raizes.length&&<p className="text-xs text-white/55">Nenhuma área cadastrada.</p>}</div>
   <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><h3 className="text-xs font-bold uppercase tracking-wider text-white/65">{podeGerir?'Sem vínculo na árvore':'Sem vínculo visível na árvore'}</h3><p className="mt-1 text-xs text-white/50">Cargo e setor não substituem o vínculo de área usado nos relatórios.</p><div className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">{semArea.map(u=>pessoa(u))}</div>{!semArea.length&&<p className="mt-2 text-xs text-white/45">Nenhum colaborador sem vínculo.</p>}</div>
  </>}
 </div>
}
