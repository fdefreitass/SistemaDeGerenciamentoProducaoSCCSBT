import { useEffect, useState } from 'react'
import { modoDemo, supabase } from './supabase'

export type TotaisAprovacao={pendente:number;aprovada:number;devolvida:number;cancelada:number;todos:number}
export function useAprovacoesPendentes(usuario:string|undefined, habilitado:boolean, revisao=0){
 const [resultado,setResultado]=useState<{usuario:string;totais:TotaisAprovacao|null;erro:boolean}|null>(null)
 useEffect(()=>{
  if(modoDemo||!supabase||!usuario||!habilitado)return
  const db=supabase,id=usuario
  let ativo=true,ocupado=false
  async function atualizar(){
   if(ocupado)return
   ocupado=true
   try{
    const {data,error}=await db.rpc('totais_aprovacao_global')
    if(error||!data||!['pendente','aprovada','devolvida','cancelada','todos'].every(k=>Number.isSafeInteger(data[k])&&data[k]>=0))throw error??new Error('Contagem indisponível.')
    if(ativo)setResultado({usuario:id,totais:data as TotaisAprovacao,erro:false})
   }catch{if(ativo)setResultado({usuario:id,totais:null,erro:true})}
   finally{ocupado=false}
  }
  void atualizar()
  const timer=window.setInterval(()=>void atualizar(),60000)
  const foco=()=>void atualizar()
  window.addEventListener('focus',foco);window.addEventListener('online',foco)
  return()=>{ativo=false;window.clearInterval(timer);window.removeEventListener('focus',foco);window.removeEventListener('online',foco)}
 },[usuario,habilitado,revisao])
 const atual=habilitado&&resultado?.usuario===usuario?resultado:null
 const totais=modoDemo?{pendente:0,aprovada:0,devolvida:0,cancelada:0,todos:0}:atual?.totais??null
 return {total:totais?.pendente??null,totais,erro:!!atual?.erro}
}
