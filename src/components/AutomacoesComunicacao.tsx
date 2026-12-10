import { useCallback,useEffect,useState } from 'react'
import { Link } from 'react-router'
import { Bell,Mail,RefreshCw,Save,Users,ShieldCheck,Plus,Trash2,Search,FileCheck2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { eventos,type Modelo } from '../../supabase/functions/scc-email-teste/modelo'

type Regra={evento:string;interno:boolean;habilitado:boolean;publico:string;revisao_publicada:number|null;assunto_publicado:string|null;revisao:number}
type Pessoa={id:string;nome:string;setor:string|null;cargo:string|null;elegivel:boolean}
type Painel={interno:boolean;email:boolean;aprovadores:string[];pessoas:Pessoa[]}
type Excecao={evento:string;escopo:'setor'|'cargo'|'individual';alvo:string;interno:boolean;email:boolean}
const campos='evento,interno,habilitado,publico,revisao_publicada,assunto_publicado,revisao'
const btn='inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2.5 text-xs font-semibold text-white/80 hover:bg-white/10 disabled:opacity-40'
const save='inline-flex items-center justify-center gap-2 rounded-xl bg-[#e2fa00] px-4 py-2.5 text-xs font-bold text-black disabled:opacity-40'
const campo='w-full rounded-xl border border-white/15 bg-[#1f1f1f] p-3 text-sm text-white outline-none focus:border-[#e2fa00]'
const bloco='rounded-xl border border-white/10 bg-[#101010] p-4'
const rotulos:Record<string,string>={producao:'Produção',opec:'OPEC',master:'Master',colaborador:'Colaborador',coordenador:'Coordenador',diretor:'Diretor',adm_desenvolvedor:'Administrador desenvolvedor'}
const nome=(v:string|null)=>v?rotulos[v]??v:'Sem classificação'
const eventoNome=(e:string)=>eventos[e]??e.replace(/_/g,' ')
const valido=(m:Modelo)=>[m.assunto,m.mensagem,m.botao].every(t=>!/[{}]/.test(t.replace(/\{\{(sistema|evento)\}\}/g,'')))
function Canais({interno,email,disabled,onChange}:{interno:boolean;email:boolean;disabled?:boolean;onChange:(i:boolean,e:boolean)=>void}){
 return <div className="flex flex-wrap gap-3"><label className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs"><Bell size={15} className={interno?'text-[#e2fa00]':'text-white/40'}/><input type="checkbox" disabled={disabled} checked={interno} onChange={e=>onChange(e.target.checked,email)} className="accent-[#e2fa00]"/> Interno</label><label className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs"><Mail size={15} className={email?'text-[#e2fa00]':'text-white/40'}/><input type="checkbox" disabled={disabled} checked={email} onChange={e=>onChange(interno,e.target.checked)} className="accent-[#e2fa00]"/> E-mail</label></div>
}
export default function AutomacoesComunicacao(){
 const {perfil}=useAuth()
 const admin=Boolean(perfil?.ativo&&perfil.papel==='admin'&&perfil.troca_senha_pendente===false)
 const [painel,setPainel]=useState<Painel|null>(null)
 const [global,setGlobal]=useState({interno:true,email:true})
 const [aprovadores,setAprovadores]=useState<string[]>([])
 const [regras,setRegras]=useState<Regra[]>([])
 const [modelos,setModelos]=useState<Modelo[]>([])
 const [excecoes,setExcecoes]=useState<Excecao[]>([])
 const [edicoes,setEdicoes]=useState<Record<string,{interno:boolean;email:boolean}>>({})
 const [evento,setEvento]=useState('')
 const [busca,setBusca]=useState('')
 const [escopo,setEscopo]=useState<Excecao['escopo']>('setor')
 const [alvo,setAlvo]=useState('')
 const [exInterno,setExInterno]=useState(true)
 const [exEmail,setExEmail]=useState(true)
 const [ocupado,setOcupado]=useState(false)
 const [carregando,setCarregando]=useState(true)
 const [erro,setErro]=useState('')
 const [feedback,setFeedback]=useState('')
 const carregar=useCallback(async()=>{
  if(!supabase||!admin)return
  setCarregando(true);setErro('')
  try{
   const [p,r,m,x]=await Promise.all([supabase.rpc('scc_governanca_painel'),supabase.from('scc_regras_email').select(campos).order('evento'),supabase.from('scc_modelos_email').select('evento,assunto,mensagem,botao,revisao,atualizado_em').order('evento'),supabase.from('scc_comunicacao_excecoes').select('*').order('escopo')])
   if(p.error||r.error||m.error||x.error||!p.data||!r.data||!m.data||!x.data)throw Error('Não foi possível carregar a governança.')
   const dados=p.data as Painel
   setPainel(dados);setGlobal({interno:dados.interno,email:dados.email});setAprovadores(dados.aprovadores)
   setRegras(r.data as Regra[]);setModelos(m.data as Modelo[]);setExcecoes(x.data as Excecao[]);setEdicoes({})
   setEvento(v=>r.data.some(r=>r.evento===v)?v:r.data[0]?.evento??'')
  }catch(e){setPainel(null);setErro(e instanceof Error?e.message:'Falha na consulta.')}
  finally{setCarregando(false)}
 },[admin])
 useEffect(()=>{void carregar()},[carregar])
 async function executar(fn:()=>Promise<void>,ok:string){if(ocupado)return;setOcupado(true);setErro('');setFeedback('');try{await fn();setFeedback(ok);await carregar()}catch(e){setErro(e instanceof Error?e.message:'Não foi possível salvar.')}finally{setOcupado(false)}}
 const setores=Array.from(new Set([...(painel?.pessoas.map(p=>p.setor).filter((x):x is string=>Boolean(x))??[]),'producao','opec','master']))
 const cargos=Array.from(new Set([...(painel?.pessoas.map(p=>p.cargo).filter((x):x is string=>Boolean(x))??[]),'colaborador','coordenador','diretor','adm_desenvolvedor']))
 const elegiveis=painel?.pessoas.filter(p=>p.elegivel)??[]
 const efetivos=aprovadores.filter(id=>elegiveis.some(p=>p.id===id))
 const regra=regras.find(r=>r.evento===evento)
 const modelo=modelos.find(m=>m.evento===evento)
 const atual=regra?(edicoes[evento]??{interno:regra.interno,email:regra.habilitado}):null
 const lista=regras.filter(r=>eventoNome(r.evento).toLocaleLowerCase('pt-BR').includes(busca.toLocaleLowerCase('pt-BR'))||r.evento.includes(busca))
 const alvoNome=(x:Excecao)=>x.escopo==='individual'?(painel?.pessoas.find(p=>p.id===x.alvo)?.nome??'Colaborador indisponível'):nome(x.alvo)
 async function salvarRegra(publicar=false){
  if(!supabase||!regra||!atual||!perfil?.id)return
  await executar(async()=>{
   if(!supabase)throw Error('Sistema indisponível.')
   const v={interno:atual.interno,habilitado:atual.email,publico:regra.publico,revisao:regra.revisao+1,atualizado_em:new Date().toISOString()}
   let pub={}
   if(publicar){
    if(!modelo||!valido(modelo))throw Error('Use somente as variáveis sistema e evento na versão operacional.')
    const {data,error}=await supabase.from('scc_modelos_email').select('evento,assunto,mensagem,botao,revisao,atualizado_em').eq('evento',evento).eq('revisao',modelo.revisao).maybeSingle()
    if(error||!data||!valido(data as Modelo))throw Error('Rascunho alterado. Atualize a página.')
    pub={revisao_publicada:data.revisao,assunto_publicado:data.assunto,mensagem_publicada:data.mensagem,botao_publicado:data.botao,publicado_em:new Date().toISOString(),publicado_por:perfil.id}
   }
   const {data,error}=await supabase.from('scc_regras_email').update({...v,...pub}).eq('evento',evento).eq('revisao',regra.revisao).select('evento').maybeSingle()
   if(error||!data)throw Error('Regra alterada ou indisponível. Atualize antes de salvar.')
  },publicar?'Modelo publicado.':'Canais do evento salvos.')
 }
 if(!admin)return null
 return <section className="mt-4 rounded-2xl border border-white/10 bg-[#1f1f1f] p-4 sm:p-6">
  <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-extrabold scc-ux-section-title">Governança da comunicação</h2><p className="mt-2 text-xs text-white/55">V7.8 · Duplo envio por padrão, exceções por evento e responsáveis por aprovação.</p></div><button type="button" disabled={ocupado||carregando} onClick={()=>void carregar()} className={btn}><RefreshCw size={15}/> Atualizar</button></div>
  {erro&&<p role="alert" className="mt-4 rounded-xl bg-red-400/10 p-3 text-sm text-red-200">{erro}</p>}{feedback&&<p role="status" className="mt-4 rounded-xl bg-emerald-400/10 p-3 text-sm text-emerald-300">{feedback}</p>}
  {carregando?<p className="py-8 text-sm text-white/50">Carregando regras…</p>:painel&&<>
   <div className="mt-4 grid gap-3 lg:grid-cols-2">
    <article className={bloco}><h3 className="flex items-center gap-2 font-bold"><ShieldCheck size={18} className="text-[#e2fa00]"/> Canais globais</h3><p className="mt-2 text-xs leading-5 text-white/55">A trava global prevalece sobre todas as regras. Desativar e-mail cancela os itens ainda pendentes, sem recuperar disparos antigos ao reativar. Mensagens em processamento podem concluir.</p><div className="mt-3"><Canais interno={global.interno} email={global.email} disabled={ocupado} onChange={(i,e)=>setGlobal({interno:i,email:e})}/></div><button type="button" disabled={ocupado||(global.interno===painel.interno&&global.email===painel.email)} onClick={()=>void executar(async()=>{const {error}=await supabase!.rpc('scc_governanca_global',{p_interno:global.interno,p_email:global.email});if(error)throw Error(error.message)},'Canais globais salvos.')} className={save+' mt-3'}><Save size={15}/> Salvar canais globais</button></article>
    <article className={bloco}><h3 className="flex items-center gap-2 font-bold"><Users size={18} className="text-[#e2fa00]"/> Responsáveis por aprovação</h3><p className="mt-2 text-xs leading-5 text-white/55">Somente profissionais ativos do OPEC com autorização de aprovação. Seleção de 1 a 5; não altera permissões. Sem aprovadores elegíveis, o administrador autorizado recebe como contingência.</p>
     {!efetivos.length&&<p className="mt-2 text-xs text-amber-300">Nenhum responsável selecionado continua elegível. Atualize a lista.</p>}
     <div className="mt-3 space-y-2">{elegiveis.map(p=><label key={p.id} className="flex items-center gap-3 rounded-lg bg-white/5 p-2 text-sm"><input type="checkbox" disabled={ocupado||(!aprovadores.includes(p.id)&&efetivos.length>=5)} checked={aprovadores.includes(p.id)} onChange={()=>setAprovadores(v=>v.includes(p.id)?v.filter(id=>id!==p.id):[...v,p.id])} className="accent-[#e2fa00]"/><span>{p.nome}<span className="block text-[11px] text-white/50">{nome(p.cargo)}</span></span></label>)}</div><p className="mt-2 text-xs text-white/55">{efetivos.length}/5 elegíveis</p>
     <button type="button" disabled={ocupado||!efetivos.length||efetivos.length>5} onClick={()=>void executar(async()=>{const {error}=await supabase!.rpc('scc_governanca_aprovadores',{p_ids:efetivos});if(error)throw Error(error.message)},'Responsáveis atualizados.')} className={save+' mt-3'}><Save size={15}/> Salvar responsáveis</button>
    </article>
   </div>
   <div className="mt-4 grid min-w-0 gap-4 xl:grid-cols-[minmax(220px,0.8fr)_minmax(0,1.6fr)]">
    <div className={bloco}><div className="flex items-center justify-between"><h3 className="font-bold">Eventos</h3><span className="text-xs text-white/55">{regras.length}</span></div><div className="relative mt-3"><Search size={15} className="absolute left-3 top-3.5 text-white/40"/><input aria-label="Pesquisar eventos" value={busca} onChange={e=>setBusca(e.target.value)} className={campo+' pl-9'} placeholder="Buscar evento"/></div><div className="mt-3 max-h-[500px] space-y-1 overflow-y-auto">{lista.map(r=><button type="button" disabled={ocupado} key={r.evento} onClick={()=>{setEvento(r.evento);setAlvo('')}} className={'w-full rounded-lg border p-3 text-left text-xs '+(r.evento===evento?'border-[#e2fa00]/50 bg-[#e2fa00]/10':'border-white/5 hover:bg-white/5')}><span className="block font-semibold">{eventoNome(r.evento)}</span><span className="mt-1 block text-[10px] text-white/55">{r.interno&&r.habilitado?'Duplo envio':r.interno?'Somente interno':r.habilitado?'Somente e-mail':'Desativado'}</span></button>)}</div></div>
    {regra&&atual&&<div className="min-w-0 space-y-3">
     <article className={bloco}><h3 className="font-bold">{eventoNome(evento)}</h3><p className="mt-2 text-xs leading-5 text-white/55">Regra padrão para os destinatários autorizados do evento. Não concede acesso a novos destinatários.</p><div className="mt-3"><Canais interno={atual.interno} email={atual.email} disabled={ocupado} onChange={(i,e)=>setEdicoes(v=>({...v,[evento]:{interno:i,email:e}}))}/></div><button type="button" disabled={ocupado||(atual.interno===regra.interno&&atual.email===regra.habilitado)} onClick={()=>void salvarRegra()} className={save+' mt-3'}><Save size={15}/> Salvar regra</button></article>
     <article className={bloco}><h3 className="font-bold">Exceções por público</h3><p className="mt-2 text-xs text-white/55">Individual prevalece sobre cargo, cargo sobre setor e setor sobre evento. As travas globais têm prioridade.</p><div className="mt-3 space-y-2">{excecoes.filter(x=>x.evento===evento).map(x=><div key={x.escopo+x.alvo} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-3"><span className="text-xs"><strong>{alvoNome(x)}</strong><span className="mt-1 block text-white/50">{x.escopo} · {x.interno?'Interno ativo':'Interno desligado'} · {x.email?'E-mail ativo':'E-mail desligado'}</span></span><div className="flex gap-2"><button type="button" disabled={ocupado} onClick={()=>{setEscopo(x.escopo);setAlvo(x.alvo);setExInterno(x.interno);setExEmail(x.email)}} className={btn}>Editar</button><button type="button" aria-label="Remover exceção" disabled={ocupado} onClick={()=>void executar(async()=>{const {error}=await supabase!.from('scc_comunicacao_excecoes').delete().eq('evento',evento).eq('escopo',x.escopo).eq('alvo',x.alvo);if(error)throw Error(error.message)},'Exceção removida.')} className={btn}><Trash2 size={15}/></button></div></div>)}</div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2"><label className="text-xs text-white/60">Escopo<select value={escopo} disabled={ocupado} onChange={e=>{setEscopo(e.target.value as Excecao['escopo']);setAlvo('')}} className={campo+' mt-2'}><option value="setor">Setor</option><option value="cargo">Cargo</option><option value="individual">Colaborador</option></select></label><label className="text-xs text-white/60">Público<select value={alvo} disabled={ocupado} onChange={e=>setAlvo(e.target.value)} className={campo+' mt-2'}><option value="">Selecione</option>{(escopo==='individual'?painel.pessoas.map(p=>({id:p.id,nome:p.nome})): (escopo==='setor'?setores:cargos).map(s=>({id:s,nome:nome(s)}))).map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}</select></label></div>
      <div className="mt-3"><Canais interno={exInterno} email={exEmail} disabled={ocupado} onChange={(i,e)=>{setExInterno(i);setExEmail(e)}}/></div><button type="button" disabled={ocupado||!alvo} onClick={()=>void executar(async()=>{const {error}=await supabase!.from('scc_comunicacao_excecoes').upsert({evento,escopo,alvo,interno:exInterno,email:exEmail},{onConflict:'evento,escopo,alvo'});if(error)throw Error(error.message);setAlvo('')},'Exceção salva.')} className={save+' mt-3'}><Plus size={15}/> Salvar exceção</button>
     </article>
     <article className={bloco}><h3 className="flex items-center gap-2 font-bold"><FileCheck2 size={16}/> Modelo de e-mail</h3><p className="mt-2 text-xs text-white/55">Publicado: revisão {regra.revisao_publicada??'—'} · Rascunho: revisão {modelo?.revisao??'—'}</p><p className="mt-2 break-words text-sm">{regra.assunto_publicado}</p>{modelo&&!valido(modelo)&&<p className="mt-2 text-xs text-amber-300">O rascunho usa variáveis exclusivas de teste. Remova-as antes de publicar.</p>}<div className="mt-3 flex flex-wrap gap-2"><Link to="/comunicacao?aba=modelos" className={btn}>Editar modelos</Link><button type="button" disabled={ocupado||!modelo||!valido(modelo)||modelo.revisao===regra.revisao_publicada} onClick={()=>void salvarRegra(true)} className={btn}>Publicar rascunho</button></div></article>
    </div>}
   </div>
  </>}
 </section>
}
