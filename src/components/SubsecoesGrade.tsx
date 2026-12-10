import { useState } from 'react'
import { Plus, ArrowUp, ArrowDown, Trash2, Check, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Material } from '../types/materiais'
import { confirmarScc, processarScc } from './FeedbackScc'
export type GrupoGrade={id:string;nome:string;materiais:string[]}
export type ConfigSubsecoes={secao_id:string;versao:string;grupos:GrupoGrade[]}
const botao='inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/75 hover:bg-white/10 disabled:opacity-35'
export default function SubsecoesGrade({secaoId,config,itens,aoSalvar,fechar}:{secaoId:string;config:ConfigSubsecoes|undefined;itens:Material[];aoSalvar:(config:ConfigSubsecoes)=>void;fechar:()=>void}){
 const [grupos,setGrupos]=useState<GrupoGrade[]>(()=>config?.grupos??[])
 const [novo,setNovo]=useState('')
 const [busca,setBusca]=useState('')
 const [salvando,setSalvando]=useState(false)
 const [erro,setErro]=useState('')
 const [versao]=useState(config?.versao??null)
 function adicionar(){
  const nome=novo.trim()
  if(nome.length<2||grupos.length>=100||grupos.some(g=>g.nome.toLowerCase()===nome.toLowerCase()))return
  setGrupos(v=>[...v,{id:crypto.randomUUID(),nome,materiais:[]}]);setNovo('')
 }
 function mover(i:number,d:number){setGrupos(v=>{const x=[...v],j=i+d;if(j<0||j>=x.length)return v;[x[i],x[j]]=[x[j],x[i]];return x})}
 function atribuir(id:string,grupo:string){setGrupos(v=>v.map(g=>({...g,materiais:[...g.materiais.filter(m=>m!==id),...(g.id===grupo?[id]:[])]})))}
 async function salvar(){
  if(!supabase||salvando)return
  const nomes=grupos.map(g=>g.nome.trim().toLowerCase())
  if(nomes.some(n=>n.length<2||n.length>100)||new Set(nomes).size!==nomes.length){setErro('Informe nomes válidos e diferentes para as subseções.');return}
  setSalvando(true);setErro('');const feedback=processarScc('Salvando a organização da seção.')
  try{
   const {data,error}=await supabase.rpc('salvar_subsecoes_grade',{p_secao:secaoId,p_versao:versao,p_grupos:grupos})
   if(error)throw error
   if(data?.secao_id!==secaoId||!Array.isArray(data.grupos)||!data.versao)throw new Error('O servidor não confirmou a organização.')
   aoSalvar(data as ConfigSubsecoes);feedback.sucesso('Subseções salvas para toda a equipe.')
  }catch(e){const msg=e&&typeof e==='object'&&'message' in e?String(e.message):'Não foi possível salvar as subseções.';setErro(msg);feedback.erro(msg)}
  finally{setSalvando(false)}
 }
 const visiveis=itens.filter(m=>m.titulo.toLowerCase().includes(busca.toLowerCase())||String(m.codigo??'').includes(busca))
 return <div className="border-b border-white/10 bg-[#151515] p-4 sm:p-5 space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-bold">Barras de separação</h3><p className="mt-1 text-xs text-white/55">Crie subseções e vincule os materiais. Nenhum vídeo será movido de categoria ou excluído.</p></div><button type="button" disabled={salvando} onClick={fechar} className={botao}><X size={14}/> Fechar</button></div>
  <fieldset disabled={salvando} className="space-y-3">
   <div className="flex flex-wrap gap-2"><input aria-label="Nome da nova subseção" placeholder="Ex.: Dicas de Saúde" value={novo} maxLength={100} onChange={e=>setNovo(e.target.value)} className="min-w-[160px] flex-1 rounded-lg border border-white/15 bg-[#080808] p-2.5 text-sm" onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();adicionar()}}}/><button type="button" disabled={novo.trim().length<2||grupos.length>=100||grupos.some(g=>g.nome.toLowerCase()===novo.trim().toLowerCase())} onClick={adicionar} className={botao}><Plus size={15}/> Adicionar barra</button></div>
   {grupos.map((g,i)=><div key={g.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#222] p-2"><input aria-label={'Nome da subseção '+(i+1)} maxLength={100} className="min-w-[120px] flex-1 rounded-md bg-[#101010] px-3 py-2 text-sm" value={g.nome} onChange={e=>setGrupos(v=>v.map(x=>x.id===g.id?{...x,nome:e.target.value}:x))}/><span className="text-xs text-white/50">{itens.filter(m=>g.materiais.includes(m.id)).length} materiais</span><button type="button" aria-label="Subir barra" disabled={i===0} onClick={()=>mover(i,-1)} className={botao}><ArrowUp size={14}/></button><button type="button" aria-label="Descer barra" disabled={i===grupos.length-1} onClick={()=>mover(i,1)} className={botao}><ArrowDown size={14}/></button><button type="button" aria-label={'Remover barra '+g.nome} onClick={async()=>{if(await confirmarScc('Remover esta barra? Os materiais continuarão na categoria, em SEM CLASSIFICAÇÃO.'))setGrupos(v=>v.filter(x=>x.id!==g.id))}} className={botao+' text-red-300'}><Trash2 size={14}/></button></div>)}
   <div className="border-t border-white/10 pt-3"><h4 className="text-xs font-bold">Classificar materiais</h4><input aria-label="Buscar materiais para classificar" placeholder="Buscar pelo título ou código…" value={busca} onChange={e=>setBusca(e.target.value)} className="my-2 w-full rounded-lg border border-white/15 bg-[#080808] p-2.5 text-sm"/><div className="max-h-[400px] overflow-y-auto space-y-1">{visiveis.map(m=><div key={m.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-[#202020] p-2"><span className="min-w-[180px] flex-1 break-words text-xs">{m.titulo}</span><select aria-label={'Subseção de '+m.titulo} className="w-full sm:w-56 rounded-lg border border-white/15 bg-[#080808] p-2 text-xs" value={grupos.find(g=>g.materiais.includes(m.id))?.id??''} onChange={e=>atribuir(m.id,e.target.value)}><option value="">SEM CLASSIFICAÇÃO</option>{grupos.map(g=><option key={g.id} value={g.id}>{g.nome}</option>)}</select></div>)}</div></div>
  </fieldset>
  {erro&&<p role="alert" className="text-xs text-red-300">{erro}</p>}
  <div className="flex justify-end"><button type="button" disabled={salvando} onClick={()=>void salvar()} className="inline-flex items-center gap-2 rounded-lg bg-[#e2fa00] px-4 py-2.5 text-xs font-bold text-black disabled:opacity-40"><Check size={15}/> Salvar organização</button></div>
 </div>
}
