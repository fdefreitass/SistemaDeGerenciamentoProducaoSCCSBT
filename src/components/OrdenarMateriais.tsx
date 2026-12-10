import { useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Save, X, RotateCcw } from 'lucide-react'
import type { Material } from '../types/materiais'
import { supabase } from '../lib/supabase'
import { confirmarScc, processarScc } from './FeedbackScc'

const botao='inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-white/75 transition hover:bg-white/10 disabled:opacity-30'
export default function OrdenarMateriais({secaoId,itens,aoSalvar,fechar}:{secaoId:string;itens:Material[];aoSalvar:(ids:string[]|null)=>void;fechar:()=>void}){
 const [lista,setLista]=useState(itens)
 const [arrastando,setArrastando]=useState<string|null>(null)
 const [alvo,setAlvo]=useState<{id:string;depois:boolean}|null>(null)
 const [salvando,setSalvando]=useState(false)
 const [erro,setErro]=useState('')
 function mover(origem:string,destino:string,depois:boolean){
  if(origem===destino)return
  setLista(ant=>{
   const item=ant.find(m=>m.id===origem)
   if(!item)return ant
   const nova=ant.filter(m=>m.id!==origem),pos=nova.findIndex(m=>m.id===destino)
   if(pos<0)return ant
   nova.splice(pos+(depois?1:0),0,item);return nova
  })
 }
 function deslocar(index:number,delta:number){
  const dest=index+delta
  if(dest<0||dest>=lista.length)return
  mover(lista[index].id,lista[dest].id,delta>0)
 }
 async function salvar(restaurar=false){
  if(salvando||!supabase)return
  setSalvando(true);setErro('');const feedback=processarScc('Salvando a ordem dos materiais.')
  try{
   const ids=lista.map(m=>m.id)
   const {error}=restaurar?await supabase.from('ordem_materiais_secao').delete().eq('secao_id',secaoId):await supabase.from('ordem_materiais_secao').upsert({secao_id:secaoId,material_ids:ids},{onConflict:'secao_id'})
   if(error)throw error
   aoSalvar(restaurar?null:ids);feedback.sucesso(restaurar?'Ordem automática restaurada.':'Ordem dos materiais salva para toda a equipe.')
  }catch(e){const m=e&&typeof e==='object'&&'message' in e?String(e.message):'Não foi possível salvar a ordem.';setErro(m);feedback.erro(m)}
  finally{setSalvando(false)}
 }
 return <section aria-label="Reorganizar materiais" className="border-b border-[#e2fa00]/20 bg-[#151515] p-4 sm:p-5">
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-extrabold text-white">Reorganizar materiais</h3><p className="mt-1 text-xs text-white/50">Arraste pela alça ou utilize as setas. A ordem será a mesma para toda a equipe.</p></div><button type="button" disabled={salvando} onClick={fechar} className={botao}><X size={15}/> Cancelar</button></div>
  <div className="max-h-[460px] space-y-1.5 overflow-y-auto rounded-xl bg-[#0b0b0b] p-2">
   {lista.map((m,i)=><div key={m.id} onDragOver={e=>{if(!arrastando||arrastando===m.id)return;e.preventDefault();e.dataTransfer.dropEffect='move';const r=e.currentTarget.getBoundingClientRect();setAlvo({id:m.id,depois:e.clientY>r.top+r.height/2})}} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(arrastando&&id===arrastando){const r=e.currentTarget.getBoundingClientRect();mover(id,m.id,e.clientY>r.top+r.height/2)}setArrastando(null);setAlvo(null)}} className={'relative flex items-center gap-2 rounded-lg border bg-[#222222] p-2 sm:gap-3 '+(arrastando===m.id?'opacity-40 border-white/10':alvo?.id===m.id?'border-[#e2fa00]':'border-white/10')}>
    {alvo?.id===m.id&&<span className={'pointer-events-none absolute inset-x-0 h-0.5 bg-[#e2fa00] '+(alvo.depois?'bottom-0':'top-0')}/>}
    <button type="button" draggable={!salvando} onDragStart={e=>{e.dataTransfer.setData('text/plain',m.id);e.dataTransfer.effectAllowed='move';setArrastando(m.id)}} onDragEnd={()=>{setArrastando(null);setAlvo(null)}} title="Arraste para reorganizar" aria-label={'Arrastar '+m.titulo} className="shrink-0 cursor-grab p-1 text-white/40 hover:text-[#e2fa00] active:cursor-grabbing"><GripVertical size={19}/></button>
    <span className="w-5 shrink-0 text-center text-[11px] tabular-nums text-white/40">{i+1}</span><span className="shrink-0 rounded-md border border-white/10 bg-[#101010] px-2 py-1 font-mono text-sm font-bold text-white">{m.codigo??'—'}</span><span className="min-w-0 flex-1 truncate text-xs font-semibold text-white/85" title={m.titulo}>{m.titulo}</span>
    <button type="button" disabled={salvando||i===0} onClick={()=>deslocar(i,-1)} aria-label={'Subir '+m.titulo} className={botao+' !px-2'}><ArrowUp size={15}/></button><button type="button" disabled={salvando||i===lista.length-1} onClick={()=>deslocar(i,1)} aria-label={'Descer '+m.titulo} className={botao+' !px-2'}><ArrowDown size={15}/></button>
   </div>)}
  </div>
  {erro&&<p role="alert" className="mt-3 rounded-lg bg-red-400/10 p-3 text-xs text-red-200">{erro}</p>}
  <div className="mt-4 flex flex-wrap justify-end gap-2"><button type="button" disabled={salvando} onClick={async()=>{if(await confirmarScc('Restaurar a ordenação automática por código?'))void salvar(true)}} className={botao}><RotateCcw size={14}/> Restaurar por código</button><button type="button" disabled={salvando} onClick={()=>void salvar()} className="inline-flex items-center gap-2 rounded-lg bg-[#e2fa00] px-4 py-2.5 text-xs font-extrabold text-black disabled:opacity-40"><Save size={15}/>{salvando?'Salvando…':'Salvar ordem'}</button></div>
 </section>
}
