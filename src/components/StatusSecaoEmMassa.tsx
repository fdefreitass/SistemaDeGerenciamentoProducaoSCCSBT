import { useState } from 'react'
import { Layers, ShieldAlert, ChevronDown } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { StatusConfig } from '../lib/configGrade'
import { erroScc, processarScc, textoScc } from './FeedbackScc'
type Grupo='grade'|'producao'
type Previa={total:number;quantidade:number;assinatura:string;secao:string;status:string}
const campo='w-full min-w-0 rounded-xl border border-white/15 bg-[#101010] px-3 py-3 text-sm text-white outline-none focus:border-[#e2fa00]/60'
export default function StatusSecaoEmMassa({secaoId,catalogo,desabilitado,aoConcluir}:{secaoId:string;catalogo:StatusConfig[];desabilitado:boolean;aoConcluir:()=>void}){
 const [aberto,setAberto]=useState(false),[grupo,setGrupo]=useState<Grupo>('producao'),[valor,setValor]=useState(''),[soEmUso,setSoEmUso]=useState(false),[ocupado,setOcupado]=useState(false)
 const opcoes=catalogo.filter(s=>s.grupo===grupo&&s.ativo)
 const valido=opcoes.some(s=>s.valor===valor)
 async function aplicar(){
  if(!supabase||!valido||ocupado||desabilitado)return
  const db=supabase,args={p_secao:secaoId,p_grupo:grupo,p_valor:valor,p_so_em_uso:soEmUso}
  setOcupado(true)
  try{
   const {data,error}=await db.rpc('status_secao_em_massa',{...args,p_confirmacao:null})
   if(error)throw error
   const p=data as Previa
   if(!p||!Number.isInteger(p.quantidade)||!p.assinatura)throw new Error('O servidor não confirmou a prévia.')
   if(!p.quantidade){erroScc(p.total?'Todos os materiais elegíveis já possuem esse status.':'Nenhum material elegível nesta seção.','Nenhuma alteração necessária');return}
   const texto='Seção: '+p.secao+'. '+p.quantidade+' de '+p.total+' materiais elegíveis serão alterados para “'+p.status+'”. '+(grupo==='producao'?'A situação na grade será preservada.':'O status de produção será preservado.')+' Esta operação ignora a pesquisa e os filtros da tela. Digite CONFIRMAR para prosseguir.'
   const resposta=await textoScc(texto,'','Confirmar atualização em massa')
   if(resposta===null)return
   if(resposta.trim()!=='CONFIRMAR'){erroScc('Confirmação incorreta. Nenhum material foi alterado.');return}
   const feedback=processarScc('Atualizando os materiais desta seção.')
   try{
    const r=await db.rpc('status_secao_em_massa',{...args,p_confirmacao:p.assinatura})
    if(r.error)throw r.error
    if(!Number.isInteger(r.data?.atualizados))throw new Error('Não foi possível confirmar o resultado. Confira a seção antes de repetir.')
    aoConcluir();setValor('');setAberto(false)
    feedback.sucesso(r.data.atualizados+' materiais atualizados com sucesso na seção '+p.secao+'.')
   }catch(e){feedback.erro(e&&typeof e==='object'&&'message' in e?String(e.message):'Não foi possível confirmar a atualização.')}
  }catch(e){erroScc(e&&typeof e==='object'&&'message' in e?String(e.message):'Não foi possível conferir os materiais.')}
  finally{setOcupado(false)}
 }
 return <div className="mt-6 rounded-xl border border-amber-400/20 bg-[#161616] p-3 sm:p-4"><button type="button" disabled={ocupado} aria-expanded={aberto} onClick={()=>setAberto(v=>!v)} className="flex w-full items-center gap-3 text-left disabled:opacity-50"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-400/10 text-amber-300"><Layers size={18}/></span><span className="min-w-0 flex-1"><strong className="block text-sm text-white/85">Atualização em massa</strong><span className="mt-1 block text-xs text-white/45">Definir o mesmo status para os materiais da seção.</span></span><ChevronDown size={17} className={'shrink-0 text-white/55 transition-transform '+(aberto?'rotate-180':'')}/></button>{aberto&&<div className="mt-4 space-y-3 border-t border-white/10 pt-4"><div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-semibold text-white/60">Campo a alterar<select disabled={ocupado} className={campo+' mt-1'} value={grupo} onChange={e=>{setGrupo(e.target.value as Grupo);setValor('')}}><option value="producao">Status de produção</option><option value="grade">Situação na grade</option></select></label><label className="block text-xs font-semibold text-white/60">Novo status<select disabled={ocupado} className={campo+' mt-1'} value={valor} onChange={e=>setValor(e.target.value)}><option value="">Selecione o status</option>{opcoes.map(s=><option key={s.valor} value={s.valor}>{s.nome}</option>)}</select></label></div><label className="flex items-start gap-2 text-xs leading-5 text-white/65"><input type="checkbox" className="mt-1 accent-[#e2fa00]" disabled={ocupado} checked={soEmUso} onChange={e=>setSoEmUso(e.target.checked)}/>Somente materiais em utilização</label><div className="flex items-start gap-2 rounded-lg bg-amber-400/5 p-3 text-xs leading-5 text-amber-200/75"><ShieldAlert size={17} className="mt-0.5 shrink-0"/>A operação abrange toda a seção, independentemente dos filtros da tela. Materiais removidos ou com exclusão pendente não serão alterados. A quantidade exata será exibida antes da confirmação.</div><button type="button" disabled={!valido||ocupado||desabilitado} onClick={()=>void aplicar()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-4 py-3 text-xs font-bold text-amber-200 disabled:opacity-40">{ocupado?'Conferindo…':'Conferir e aplicar à seção'}</button></div>}</div>
}
