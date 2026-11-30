import { useEffect, useState } from 'react'
import { Plus, Save, Trash2, RotateCcw, LockKeyhole, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { confirmarScc, processarScc } from './FeedbackScc'
import type { GrupoStatus, StatusConfig, IndicadorConfig } from '../lib/configGrade'

const campo='min-w-0 w-full rounded-lg border border-white/15 bg-[#080808] px-3 py-2.5 text-xs text-white outline-none focus:border-[#e2fa00]/60'
const botao='inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/15 px-3 py-2.5 text-xs font-bold text-white/80 hover:bg-white/10 disabled:opacity-40'
const verde='inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#e2fa00] px-3 py-2.5 text-xs font-bold text-black disabled:opacity-40'
const corValida=(s:string)=>/^#[0-9a-fA-F]{6}$/.test(s)
function Cor({valor,alterar,disabled}:{valor:string;alterar:(s:string)=>void;disabled:boolean}){
 return <div className="flex min-w-0 items-center gap-2"><input aria-label="Escolher cor" type="color" value={corValida(valor)?valor:'#888888'} disabled={disabled} onChange={e=>alterar(e.target.value.toUpperCase())} className="h-9 w-10 shrink-0 cursor-pointer rounded-lg bg-[#080808]"/><input aria-label="Cor HEX" value={valor} maxLength={7} disabled={disabled} onChange={e=>alterar(e.target.value.toUpperCase())} className={campo+' font-mono'}/></div>
}
type Executar=(acao:()=>Promise<void>)=>Promise<void>
function LinhaStatus({item,ocupado,executar}:{item:StatusConfig;ocupado:boolean;executar:Executar}){
 const [nome,setNome]=useState(item.nome),[cor,setCor]=useState(item.cor_hex),[ordem,setOrdem]=useState(String(item.ordem))
 useEffect(()=>{setNome(item.nome);setCor(item.cor_hex);setOrdem(String(item.ordem))},[item.nome,item.cor_hex,item.ordem])
 const alterado=nome!==item.nome||cor!==item.cor_hex||Number(ordem)!==item.ordem
 const valido=nome.trim().length>=2&&corValida(cor)&&ordem!==''&&Number.isInteger(Number(ordem))&&Number(ordem)>=0&&Number(ordem)<=1000000
 function salvar(){void executar(async()=>{const {error}=await supabase!.from('catalogo_status_grade').update({nome:nome.trim(),cor_hex:cor,ordem:Number(ordem)}).eq('grupo',item.grupo).eq('valor',item.valor).select('valor').single();if(error)throw error})}
 async function alternar(){if(item.ativo&&!await confirmarScc('Desativar este status? Os materiais e o histórico existentes serão preservados.'))return;void executar(async()=>{const {error}=await supabase!.from('catalogo_status_grade').update({ativo:!item.ativo}).eq('grupo',item.grupo).eq('valor',item.valor).select('valor').single();if(error)throw error})}
 return <div className="rounded-xl border border-white/10 bg-[#1f1f1f] p-3">
  <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-white/45"><span className="h-2 w-2 rounded-full" style={{backgroundColor:item.cor_hex}}/>{item.ativo?'Ativo':'Inativo'}{item.protegido&&<span className="inline-flex items-center gap-1 text-amber-300"><LockKeyhole size={11}/> Essencial ao sistema</span>}<span className="ml-auto">{item.valor.startsWith('custom_')?'Personalizado':'Original'}</span></div>
  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_145px_75px_auto]">
   <label className="min-w-0 text-[11px] text-white/50">Nome<input aria-label="Nome do status" value={nome} maxLength={80} onChange={e=>setNome(e.target.value)} disabled={ocupado} className={campo+' mt-1'}/></label>
   <label className="min-w-0 text-[11px] text-white/50">Cor<div className="mt-1"><Cor valor={cor} alterar={setCor} disabled={ocupado}/></div></label>
   <label className="text-[11px] text-white/50">Ordem<input type="number" min={0} max={1000000} value={ordem} onChange={e=>setOrdem(e.target.value)} disabled={ocupado} className={campo+' mt-1'}/></label>
   <div className="flex items-end gap-2"><button type="button" disabled={ocupado||!valido||!alterado} onClick={salvar} className={botao} title="Salvar status"><Save size={15}/></button><button type="button" disabled={ocupado||item.protegido} onClick={alternar} className={botao+(item.ativo?' text-red-300':' text-emerald-300')} title={item.ativo?'Desativar status':'Reativar status'} aria-label={item.ativo?'Desativar '+item.nome:'Reativar '+item.nome}>{item.ativo?<Trash2 size={15}/>:<RotateCcw size={15}/>}</button></div>
  </div>
 </div>
}
function LinhaVisor({item,status,ocupado,executar}:{item:IndicadorConfig;status:StatusConfig[];ocupado:boolean;executar:Executar}){
 const [titulo,setTitulo]=useState(item.titulo),[cor,setCor]=useState(item.cor_hex),[ordem,setOrdem]=useState(String(item.ordem)),[vinculo,setVinculo]=useState(item.grupo?item.grupo+':'+item.valor:'total')
 useEffect(()=>{setTitulo(item.titulo);setCor(item.cor_hex);setOrdem(String(item.ordem));setVinculo(item.grupo?item.grupo+':'+item.valor:'total')},[item.titulo,item.cor_hex,item.ordem,item.grupo,item.valor])
 const valido=titulo.trim().length>=2&&corValida(cor)&&ordem!==''&&Number.isInteger(Number(ordem))&&Number(ordem)>=0&&Number(ordem)<=1000000
 const alterado=titulo!==item.titulo||cor!==item.cor_hex||Number(ordem)!==item.ordem||vinculo!==(item.grupo?item.grupo+':'+item.valor:'total')
 function salvar(){void executar(async()=>{const [grupo,valor]=vinculo==='total'?[null,null]:vinculo.split(':');const {error}=await supabase!.from('dashboard_grade_indicadores').update({titulo:titulo.trim(),cor_hex:cor,ordem:Number(ordem),grupo,valor}).eq('id',item.id).select('id').single();if(error)throw error})}
 async function excluir(){if(!await confirmarScc('Remover o visor '+item.titulo+'? Nenhum material será apagado.'))return;void executar(async()=>{const {error}=await supabase!.from('dashboard_grade_indicadores').delete().eq('id',item.id).select('id').single();if(error)throw error})}
 return <div className="rounded-xl border border-white/10 bg-[#1f1f1f] p-3"><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_145px_75px_auto]">
  <label className="min-w-0 text-[11px] text-white/50">Título<input maxLength={80} value={titulo} onChange={e=>setTitulo(e.target.value)} disabled={ocupado} className={campo+' mt-1'}/></label>
  <label className="min-w-0 text-[11px] text-white/50">Contabilizar<select value={vinculo} onChange={e=>setVinculo(e.target.value)} disabled={ocupado} className={campo+' mt-1'}><option value="total">Total de materiais</option>{status.filter(s=>s.ativo||vinculo===s.grupo+':'+s.valor).map(s=><option key={s.grupo+':'+s.valor} value={s.grupo+':'+s.valor}>{s.grupo==='grade'?'Grade':'Produção'} — {s.nome}{!s.ativo?' (inativo)':''}</option>)}</select></label>
  <label className="min-w-0 text-[11px] text-white/50">Cor<div className="mt-1"><Cor valor={cor} alterar={setCor} disabled={ocupado}/></div></label>
  <label className="text-[11px] text-white/50">Ordem<input type="number" min={0} max={1000000} value={ordem} onChange={e=>setOrdem(e.target.value)} disabled={ocupado} className={campo+' mt-1'}/></label>
  <div className="flex items-end gap-2"><button type="button" disabled={ocupado||!valido||!alterado} onClick={salvar} className={botao} title="Salvar visor"><Save size={15}/></button><button type="button" disabled={ocupado} onClick={excluir} className={botao+' text-red-300'} title="Excluir visor" aria-label={'Excluir '+item.titulo}><Trash2 size={15}/></button></div>
 </div></div>
}
export default function PersonalizarGrade({status,visores,recarregar,fechar}:{status:StatusConfig[];visores:IndicadorConfig[];recarregar:()=>Promise<void>;fechar:()=>void}){
 const [aba,setAba]=useState<'visores'|GrupoStatus>('visores'),[nome,setNome]=useState(''),[cor,setCor]=useState('#E2FA00'),[vinculo,setVinculo]=useState('total'),[ocupado,setOcupado]=useState(false),[erro,setErro]=useState(''),[ok,setOk]=useState('')
 async function executar(acao:()=>Promise<void>){if(ocupado||!supabase)return;setOcupado(true);setErro('');setOk('');const feedback=processarScc('Salvando a configuração da grade.');try{await acao();await recarregar();setOk('Configuração salva para toda a equipe.');feedback.sucesso('Configuração salva para toda a equipe.')}catch(e){const m=e&&typeof e==='object'&&'message' in e?String(e.message):'Não foi possível salvar a configuração.';setErro(m);feedback.erro(m)}finally{setOcupado(false)}}
 function adicionar(){void executar(async()=>{if(!supabase)return;const nomeLimpo=nome.trim();if(nomeLimpo.length<2||!corValida(cor))throw new Error('Informe um nome e uma cor válidos.')
  if(aba==='visores'){const [grupo,valor]=vinculo==='total'?[null,null]:vinculo.split(':');const {error}=await supabase.from('dashboard_grade_indicadores').insert({titulo:nomeLimpo,cor_hex:cor,grupo,valor,ordem:Math.max(0,...visores.map(v=>v.ordem))+10});if(error)throw error}
  else{const {error}=await supabase.from('catalogo_status_grade').insert({grupo:aba,valor:'custom_'+crypto.randomUUID().replace(/-/g,''),nome:nomeLimpo,cor_hex:cor,ordem:Math.max(0,...status.filter(s=>s.grupo===aba).map(s=>s.ordem))+10});if(error)throw error}
  setNome('')
 })}
 return <section aria-label="Personalizar grade" className="relative z-10 mt-5 rounded-2xl border border-white/10 bg-[#161616] p-4 sm:p-5">
  <div className="mb-4 flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold tracking-widest text-[#e2fa00]">ADM DESENVOLVEDOR</p><h2 className="mt-1 font-extrabold">Personalizar central</h2><p className="mt-1 text-xs text-white/50">As configurações são compartilhadas com toda a equipe. Menores números de ordem aparecem primeiro.</p></div><button type="button" disabled={ocupado} onClick={fechar} className={botao} aria-label="Fechar personalização"><X size={16}/></button></div>
  <div className="mb-4 flex flex-wrap gap-1 rounded-xl bg-[#080808] p-1">{([['visores','Visores do dashboard'],['grade','Situação na grade'],['producao','Status de produção']] as const).map(([id,label])=><button key={id} type="button" disabled={ocupado} onClick={()=>{setAba(id);setNome('');setErro('');setOk('')}} className={'flex-1 rounded-lg px-3 py-2.5 text-xs font-bold '+(aba===id?'bg-white text-black':'text-white/60')}>{label}</button>)}</div>
  <div className="space-y-2">{aba==='visores'?visores.map(v=><LinhaVisor key={v.id} item={v} status={status} ocupado={ocupado} executar={executar}/>):status.filter(s=>s.grupo===aba).map(s=><LinhaStatus key={s.valor} item={s} ocupado={ocupado} executar={executar}/>)}</div>
  {aba!=='visores'&&<p className="mt-3 text-xs leading-5 text-white/45">Desativar retira a opção de novos cadastros sem apagar o histórico. Os status essenciais não podem ser desativados. Renomear não muda a regra automática associada ao status original.</p>}
  <div className="mt-4 rounded-xl border border-dashed border-white/20 p-3"><h3 className="mb-3 text-xs font-bold">{aba==='visores'?'Adicionar visor':'Adicionar status'}</h3><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_145px_auto]"><input aria-label="Nome do novo item" placeholder={aba==='visores'?'Título do visor':'Nome do status'} maxLength={80} value={nome} onChange={e=>setNome(e.target.value)} disabled={ocupado} className={campo}/>{aba==='visores'&&<select aria-label="Vínculo do visor" value={vinculo} onChange={e=>setVinculo(e.target.value)} disabled={ocupado} className={campo}><option value="total">Total de materiais</option>{status.filter(s=>s.ativo).map(s=><option key={s.grupo+':'+s.valor} value={s.grupo+':'+s.valor}>{s.grupo==='grade'?'Grade':'Produção'} — {s.nome}</option>)}</select>}<Cor valor={cor} alterar={setCor} disabled={ocupado}/><button type="button" disabled={ocupado||nome.trim().length<2||!corValida(cor)} onClick={adicionar} className={verde}><Plus size={15}/> Adicionar</button></div></div>
  {erro&&<p role="alert" className="mt-3 rounded-lg bg-red-400/10 p-3 text-xs text-red-200">{erro}</p>}{ok&&<p role="status" className="mt-3 text-xs text-emerald-300">{ok}</p>}
 </section>
}
