import { useEffect, useState } from 'react'
import { modoDemo, supabase } from './supabase'

export function useAprovacoesPendentes(usuario:string|undefined, habilitado:boolean, revisao=0){
 const [resultado,setResultado]=useState<{usuario:string;total:number|null;erro:boolean}|null>(null)
 useEffect(()=>{
  if(modoDemo||!supabase||!usuario||!habilitado)return
  const db=supabase,id=usuario
  let ativo=true,ocupado=false
  async function atualizar(){
   if(ocupado)return
   ocupado=true
   try{
    const {count,error}=await db.from('solicitacoes_grade').select('id',{count:'exact',head:true}).eq('estado','pendente')
    if(error||count===null)throw error??new Error('Contagem indisponível.')
    if(ativo)setResultado({usuario:id,total:count,erro:false})
   }catch{if(ativo)setResultado({usuario:id,total:null,erro:true})}
   finally{ocupado=false}
  }
  void atualizar()
  const timer=window.setInterval(()=>void atualizar(),60000)
  const foco=()=>void atualizar()
  window.addEventListener('focus',foco);window.addEventListener('online',foco)
  return()=>{ativo=false;window.clearInterval(timer);window.removeEventListener('focus',foco);window.removeEventListener('online',foco)}
 },[usuario,habilitado,revisao])
 const atual=habilitado&&resultado?.usuario===usuario?resultado:null
 return {total:modoDemo?0:atual?.total??null,erro:!!atual?.erro}
}
