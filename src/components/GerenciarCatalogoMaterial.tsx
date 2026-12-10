import { useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, RotateCcw, FolderOpen, Check, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { confirmarScc, processarScc } from './FeedbackScc'
import { normalizeName } from '../lib/nomeMaterial'

type Tipo={codigo:string;nome:string;ativo:boolean;drive_folder_id:string|null}
type Destino={id:string;tipo:string;nome:string;ativo:boolean;drive_folder_id:string|null}
type Item=Tipo|Destino
type Props={modo:'tipo'|'destino';tipo:string;aoAlterar:()=>void;aoSelecionar:(id:string)=>void;aoOcupar:(ocupado:boolean)=>void}
const campo='min-w-0 w-full rounded-lg border border-white/15 bg-[#090909] px-3 py-2 text-xs text-white outline-none focus:border-blue-400'
const botao='inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 px-2 py-2 text-xs font-semibold text-white/70 hover:bg-white/10 disabled:opacity-40'
function idDe(i:Item){return 'codigo' in i?i.codigo:i.id}
function erro(e:unknown){return e instanceof Error?e.message:e&&typeof e==='object'&&'message' in e?String(e.message):'Não foi possível concluir a operação.'}
export default function GerenciarCatalogoMaterial({modo,tipo,aoAlterar,aoSelecionar,aoOcupar}:Props){
 const [itens,setItens]=useState<Item[]>([])
 const [codigo,setCodigo]=useState('')
 const [nome,setNome]=useState('')
 const [editando,setEditando]=useState<string|null>(null)
 const [novoNome,setNovoNome]=useState('')
 const [ocupado,setOcupado]=useState(false)
 const [mensagem,setMensagem]=useState('')
 const [falha,setFalha]=useState('')
 async function carregar(){
  if(!supabase)return
  const r=modo==='tipo'?await supabase.from('tipos_padronizacao').select('codigo,nome,ativo,drive_folder_id').neq('codigo','INT').order('nome'):await supabase.from('destinos_padronizacao').select('id,tipo,nome,ativo,drive_folder_id').eq('tipo',tipo).order('nome')
  if(r.error)throw r.error
  setItens((r.data??[]) as Item[])
 }
 useEffect(()=>{let ativo=true;setItens([]);setFalha('');setMensagem('');setEditando(null);setNome('');setCodigo('');if(!supabase)return
  const q=modo==='tipo'?supabase.from('tipos_padronizacao').select('codigo,nome,ativo,drive_folder_id').neq('codigo','INT').order('nome'):supabase.from('destinos_padronizacao').select('id,tipo,nome,ativo,drive_folder_id').eq('tipo',tipo).order('nome')
  void q.then(({data,error})=>{if(ativo){if(error)setFalha('Não foi possível carregar o catálogo.');else setItens((data??[]) as Item[])}})
  return()=>{ativo=false}
 },[modo,tipo])
 async function vincular(i:Item){
  if(!supabase||i.drive_folder_id)return
  const {data:{session}}=await supabase.auth.getSession()
  if(!session)throw new Error('Sessão expirada.')
  const r=await fetch('https://uppdvhtmvprtwtppcfdm.supabase.co/functions/v1/google-drive-criar-pasta',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify('codigo' in i?{tipo_codigo:i.codigo}:{destino_id:i.id})})
  const d=await r.json()
  if(!r.ok||!d.folder_id)throw new Error(d.error||'Não foi possível vincular a pasta no Drive.')
 }
 async function executar(acao:()=>Promise<void>){
  if(ocupado||!supabase)return
  setOcupado(true);aoOcupar(true);setFalha('');setMensagem('')
  const feedback=processarScc('Salvando cadastro e conferindo pasta.');let falhou=false
  try{await acao()}catch(e){falhou=true;setFalha(erro(e));feedback.erro(erro(e))}finally{
   try{await carregar()}catch(e){falhou=true;setFalha(erro(e));feedback.erro(erro(e))}
   aoAlterar();setOcupado(false);aoOcupar(false);if(!falhou)feedback.sucesso('Cadastro atualizado com sucesso.')
  }
 }
 function adicionar(){void executar(async()=>{
  if(!supabase)return
  const n=modo==='tipo'?nome.trim():normalizeName(nome)
  const c=codigo.trim().toUpperCase()
  if(!n||n.length>100||modo==='tipo'&&(c==='INT'||!/^[A-Z][A-Z0-9]{1,11}$/.test(c)))throw new Error('Informe os dados válidos do catálogo.')
  const existente=itens.find(i=>modo==='tipo'?idDe(i)===c:i.nome===n)
  if(existente?.ativo)throw new Error('Já existe. Utilize a opção de editar.')
  const r=modo==='tipo'?(existente?await supabase.from('tipos_padronizacao').update({nome:n,ativo:true}).eq('codigo',c).select('codigo,nome,ativo,drive_folder_id').single():await supabase.from('tipos_padronizacao').insert({codigo:c,nome:n}).select('codigo,nome,ativo,drive_folder_id').single()):(existente?await supabase.from('destinos_padronizacao').update({ativo:true}).eq('id',idDe(existente)).select('id,tipo,nome,ativo,drive_folder_id').single():await supabase.from('destinos_padronizacao').insert({tipo,nome:n}).select('id,tipo,nome,ativo,drive_folder_id').single())
  if(r.error||!r.data)throw r.error??new Error('Cadastro não confirmado.')
  const item=r.data as Item;setNome('');setCodigo('')
  try{await vincular(item)}catch(e){throw new Error('Cadastro salvo, mas a pasta não foi vinculada. Use Criar pasta: '+erro(e))}
  aoSelecionar(idDe(item));setMensagem('Cadastro e pasta vinculados.')
 })}
 function editar(i:Item){void executar(async()=>{
  if(!supabase)return
  const n=modo==='tipo'?novoNome.trim():normalizeName(novoNome)
  if(!n||n.length>100)throw new Error('Informe um nome válido.')
  const r=modo==='tipo'?await supabase.from('tipos_padronizacao').update({nome:n}).eq('codigo',idDe(i)).select('codigo').single():await supabase.from('destinos_padronizacao').update({nome:n}).eq('id',idDe(i)).select('id').single()
  if(r.error)throw r.error
  setEditando(null);setMensagem('Nome atualizado. A pasta existente foi preservada.')
 })}
 async function alternar(i:Item){if(i.ativo&&!await confirmarScc('Desativar este cadastro? A pasta e os arquivos serão preservados.'))return;void executar(async()=>{
  if(!supabase)return
  const r=modo==='tipo'?await supabase.from('tipos_padronizacao').update({ativo:!i.ativo}).eq('codigo',idDe(i)).select('codigo').single():await supabase.from('destinos_padronizacao').update({ativo:!i.ativo}).eq('id',idDe(i)).select('id').single()
  if(r.error)throw r.error
  setMensagem(i.ativo?'Cadastro desativado.':'Cadastro reativado.')
 })}
 return <div className="mt-3 min-w-0 space-y-3 rounded-xl border border-blue-400/20 bg-[#111] p-3">
  <p className="text-xs font-bold text-white/70">{modo==='tipo'?'Gerenciar tipos de materiais':'Gerenciar programas e destinos'}</p>
  <div className="flex flex-wrap gap-2">
   {modo==='tipo'&&<input aria-label="Código do tipo" value={codigo} maxLength={12} disabled={ocupado} onChange={e=>setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,''))} placeholder="CÓDIGO" className={campo+' !w-24'}/>}
   <input aria-label="Nome do novo cadastro" value={nome} maxLength={100} disabled={ocupado} onChange={e=>setNome(e.target.value)} placeholder={modo==='tipo'?'Descrição do tipo':'Novo programa ou produto'} className={campo+' flex-1'} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();adicionar()}}}/>
   <button type="button" disabled={ocupado||!nome.trim()||modo==='tipo'&&!codigo.trim()} onClick={adicionar} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold disabled:opacity-40"><Plus size={14}/> Adicionar</button>
  </div>
  <div className="max-h-64 space-y-2 overflow-y-auto">
   {itens.map(i=><div key={idDe(i)} className="rounded-lg bg-[#202020] p-2">
    {editando===idDe(i)?<div className="flex flex-wrap gap-1"><input aria-label="Editar nome" value={novoNome} maxLength={100} disabled={ocupado} onChange={e=>setNovoNome(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();editar(i)}}} className={campo+' flex-1'}/><button type="button" disabled={ocupado} onClick={()=>editar(i)} className={botao} title="Salvar"><Check size={15}/></button><button type="button" disabled={ocupado} onClick={()=>setEditando(null)} className={botao} title="Cancelar"><X size={15}/></button></div>:<div className="flex items-center gap-2"><span className={'min-w-0 flex-1 break-words text-xs font-semibold '+(!i.ativo?'text-white/40':'')}>{'codigo' in i?i.codigo+' — ':''}{i.nome}{!i.ativo?' (inativo)':''}</span><button type="button" disabled={ocupado} title="Editar nome" aria-label={'Editar '+i.nome} onClick={()=>{setEditando(idDe(i));setNovoNome(i.nome)}} className="p-1 text-blue-300"><Pencil size={15}/></button><button type="button" disabled={ocupado} title={i.ativo?'Desativar':'Reativar'} onClick={()=>alternar(i)} className={i.ativo?'p-1 text-red-300':'p-1 text-emerald-300'}>{i.ativo?<Trash2 size={15}/>:<RotateCcw size={15}/>}</button></div>}
    <div className="mt-1 flex flex-wrap items-center gap-2">{i.drive_folder_id?<a href={'https://drive.google.com/drive/folders/'+encodeURIComponent(i.drive_folder_id)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-emerald-300"><FolderOpen size={12}/> Pasta vinculada</a>:i.ativo&&<button type="button" disabled={ocupado} onClick={()=>void executar(async()=>{await vincular(i);setMensagem('Pasta vinculada.')})} className="text-[11px] font-bold text-amber-300">Criar pasta no Drive</button>}</div>
   </div>)}
   {!itens.length&&<p className="text-xs text-white/45">Nenhum cadastro neste grupo.</p>}
  </div>
  {ocupado&&<p role="status" className="text-xs text-blue-300">Salvando cadastro e conferindo pasta...</p>}
  {falha&&<p role="alert" className="text-xs text-red-300">{falha}</p>}
  {mensagem&&<p role="status" className="text-xs text-emerald-300">{mensagem}</p>}
  <p className="text-[11px] leading-5 text-white/45">O código e a pasta vinculada são preservados. Editar o nome não renomeia a pasta física; desativar não apaga arquivos.</p>
 </div>
}
