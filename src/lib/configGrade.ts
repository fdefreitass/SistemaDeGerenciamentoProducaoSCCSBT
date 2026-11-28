import { useCallback, useEffect, useState } from 'react'
import { supabase, modoDemo } from './supabase'
import { statusGrade, statusProducao } from '../types/materiais'
import { indicadores } from './coresIndicadores'

export type GrupoStatus='grade'|'producao'
export type StatusConfig={grupo:GrupoStatus;valor:string;nome:string;cor_hex:string;ordem:number;ativo:boolean;protegido:boolean}
export type IndicadorConfig={id:string;titulo:string;cor_hex:string;grupo:GrupoStatus|null;valor:string|null;ordem:number}
const iniciais:StatusConfig[]=[...statusGrade.map((s,i)=>({grupo:'grade' as const,valor:s.value,nome:s.label,cor_hex:'#888888',ordem:10*(i+1),ativo:true,protegido:['aguardando_entrada','removido'].includes(s.value)})),...statusProducao.map((s,i)=>({grupo:'producao' as const,valor:s.value,nome:s.label,cor_hex:'#888888',ordem:10*(i+1),ativo:true,protegido:s.value==='precisa_gravar'}))]
const kpis:IndicadorConfig[]=indicadores.map((i,n)=>({id:i.id,titulo:i.titulo,cor_hex:i.cor,grupo:i.id==='total'?null:i.id==='em_utilizacao'?'grade':'producao',valor:i.id==='total'?null:i.id,ordem:(n+1)*10}))
export function opcoesStatus(lista:StatusConfig[],grupo:GrupoStatus,atual?:string|null,mostrarInativos=false){
 return lista.filter(s=>s.grupo===grupo&&(s.ativo||s.valor===atual||mostrarInativos)).map(s=>({value:s.valor,label:s.nome+(s.ativo?'':' (inativo)'),cor:s.cor_hex}))
}
export function useConfigGrade(){
 const [status,setStatus]=useState(iniciais)
 const [visores,setVisores]=useState(kpis)
 const [pronto,setPronto]=useState(modoDemo)
 const [erro,setErro]=useState('')
 const carregar=useCallback(async()=>{
  if(modoDemo||!supabase)return
  const [s,v]=await Promise.all([supabase.from('catalogo_status_grade').select('*').order('ordem').order('valor'),supabase.from('dashboard_grade_indicadores').select('*').order('ordem').order('id')])
  if(s.error||v.error){setErro('Não foi possível carregar a configuração da grade.');throw new Error('Não foi possível atualizar a configuração da grade.')}
  setStatus((s.data??[]) as StatusConfig[]);setVisores((v.data??[]) as IndicadorConfig[]);setPronto(true);setErro('')
 },[])
 useEffect(()=>{
  if(!supabase||modoDemo)return
  const db=supabase
  const atualizar=()=>{void carregar().catch(()=>setErro('Não foi possível carregar a configuração da grade.'))}
  atualizar()
  const canal=db.channel('config-grade-'+crypto.randomUUID()).on('postgres_changes',{event:'*',schema:'public',table:'catalogo_status_grade'},atualizar).on('postgres_changes',{event:'*',schema:'public',table:'dashboard_grade_indicadores'},atualizar).subscribe()
  const timer=window.setInterval(atualizar,30000)
  window.addEventListener('focus',atualizar)
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',atualizar);void db.removeChannel(canal)}
 },[carregar])
 return {status,visores,pronto,erro,carregar}
}
