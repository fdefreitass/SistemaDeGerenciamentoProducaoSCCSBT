import { useEffect, useState } from 'react'
import { supabase } from './supabase'
export const capacidades=[
 {chave:'grade.editar_material',grupo:'Central de Materiais',nome:'Editar registros de materiais',descricao:'Editar dados de materiais existentes. Não autoriza cadastro direto, duplicação, códigos ou status fora das regras do cargo.'},
 {chave:'grade.aprovar',grupo:'Central de Materiais',nome:'Aprovar ou devolver materiais',descricao:'Revisar envios de outros usuários. Não libera aprovação do próprio envio.'},
 {chave:'grade.revisar_exclusao',grupo:'Central de Materiais',nome:'Decidir solicitações de exclusão',descricao:'Aprovar ou devolver pedidos de exclusão já existentes.'},
 {chave:'grade.excluir_material',grupo:'Central de Materiais',nome:'Excluir material individual',descricao:'Excluir um registro da grade mediante confirmação. Não apaga arquivos no Drive nem libera ações em massa.'},
 {chave:'break.ler',grupo:'Montar Grade',nome:'Consultar breaks',descricao:'Visualizar o módulo Montar Grade.'},
 {chave:'break.editar',grupo:'Montar Grade',nome:'Criar e editar breaks',descricao:'Requer também Consultar breaks.'},
 {chave:'break.excluir',grupo:'Montar Grade',nome:'Excluir breaks e itens',descricao:'Requer também Consultar breaks.'},
 {chave:'relatorios.classificar',grupo:'Relatórios de Produção',nome:'Classificar técnica das entregas',descricao:'Somente entregas autorizadas pela hierarquia. Não amplia a visibilidade da equipe.'},
] as const
export type ChaveAcesso=typeof capacidades[number]['chave']
export type LinhaAcesso={chave:ChaveAcesso;padrao:boolean;excecao:boolean|null;efetivo:boolean;protegido:boolean}
export async function consultarAcessos(id:string):Promise<LinhaAcesso[]>{
 if(!supabase)throw new Error('Banco indisponível.')
 const {data,error}=await supabase.rpc('matriz_permissoes',{p_usuario:id})
 if(error)throw error
 if(!Array.isArray(data)||data.length!==capacidades.length)throw new Error('Não foi possível validar as permissões.')
 return data as LinhaAcesso[]
}
export function useAcessosIndividuais(id:string|undefined){
 const [estado,setEstado]=useState<{id:string;dados:LinhaAcesso[];erro:boolean}|null>(null)
 useEffect(()=>{
  if(!id)return
  let ativo=true,ocupado=false
  async function atualizar(){if(ocupado)return;ocupado=true;try{const dados=await consultarAcessos(id!);if(ativo)setEstado({id:id!,dados,erro:false})}catch{if(ativo)setEstado({id:id!,dados:[],erro:true})}finally{ocupado=false}}
  void atualizar()
  const timer=window.setInterval(()=>void atualizar(),15000)
  const foco=()=>void atualizar()
  window.addEventListener('focus',foco);window.addEventListener('online',foco)
  return()=>{ativo=false;window.clearInterval(timer);window.removeEventListener('focus',foco);window.removeEventListener('online',foco)}
 },[id])
 const atual=estado?.id===id?estado:null
 const permite=(chave:ChaveAcesso)=>atual?.dados.find(d=>d.chave===chave)?.efetivo===true
 return {permite,pronto:!!atual&&!atual.erro,erro:!!atual?.erro,carregando:!!id&&!atual}
}
