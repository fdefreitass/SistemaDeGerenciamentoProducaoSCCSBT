import { Component, useEffect, useState, useRef, type CSSProperties, type ReactNode, type FormEvent } from 'react'
import { Plus, Search, ChevronDown, FileVideo2, ArrowUpRight, Pencil, Copy, X } from 'lucide-react'
import { supabase, modoDemo } from '../lib/supabase'
import Avatar from './Avatar'
import CampoData from './CampoData'
import { processarScc } from './FeedbackScc'

type Estado='agendada'|'concluida'|'cancelada'
type Participante={usuario_id:string;nome:string;org_nomes:string[]|null}
type MaterialInterno={id:string;criado_por:string;tipo_id:string;secao_acervo:string;subsecao_acervo:string|null;tipo_nome:string;titulo:string;descricao:string;dia_atividade:string;estado:Estado;duracao_material_segundos:number|null;minutos_dedicados:number|null;link_material:string|null;atividade_producao_participantes:Participante[]}
const estados:Record<Estado,{nome:string;cor:string}>={agendada:{nome:'Agendada',cor:'#a78bfa'},concluida:{nome:'Concluída',cor:'#2dd4bf'},cancelada:{nome:'Cancelada',cor:'#fb7185'}}
const campo='scc-materials-input h-12 w-full min-w-0 rounded-xl border border-white/10 bg-[#050505] px-4 text-sm text-white outline-none transition focus:border-[#e2fa00]/45'
const botao='rounded-lg border border-white/10 bg-white/[0.035] px-3.5 py-2.5 text-xs font-semibold text-white/60 transition hover:border-white/20 hover:text-white'
const normalizar=(v:unknown)=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const dataBr=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split('-').reverse().join('/'):'—'
const tempo=(s:number)=>s>=60?Math.floor(s/60)+'min '+s%60+'s':s+'s'
type Props={usuarioId?:string;podeRegistrar:boolean}
type Tipo={id:string;nome:string}
type Pessoa={id:string;nome:string}
type Formulario={id:string;editar:boolean;tipo:string;titulo:string;descricao:string;data:string;duracao:string;link:string;secao:string;subsecao:string;participantes:string[]}
const tiposAcervo=['Vídeo institucional','Vídeo interno','Depoimento','Chamada interna','Vídeo de evento']
const hoje=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
class LimiteGradeInterna extends Component<{children:ReactNode},{falhou:boolean}>{
 state={falhou:false}
 static getDerivedStateFromError(){return {falhou:true}}
 componentDidCatch(erro:Error){console.error('[SCC] Grade interna:',erro.name,erro.message)}
 render(){return this.state.falhou?<section className="rounded-[26px] border border-white/10 bg-[#1f1f1f] p-6"><h1 className="text-2xl font-extrabold">Grade interna</h1><p role="alert" className="mt-3 text-sm text-white/65">Não foi possível exibir os materiais internos. A Grade de Programação continua disponível.</p><button type="button" className={botao+' mt-4'} onClick={()=>this.setState({falhou:false})}>Tentar novamente</button></section>:this.props.children}
}
export default function GradeInterna(props:Props){return <LimiteGradeInterna><PainelInterno {...props}/></LimiteGradeInterna>}
function PainelInterno({usuarioId,podeRegistrar}:Props){
 const [materiais,setMateriais]=useState<MaterialInterno[]>([])
 const [carregando,setCarregando]=useState(!modoDemo)
 const [erro,setErro]=useState('')
 const [revisao,setRevisao]=useState(0)
 const [busca,setBusca]=useState('')
 const [secao,setSecao]=useState('todos')
 const [estado,setEstado]=useState<'todos'|Estado>('todos')
 const [responsavel,setResponsavel]=useState('todos')
 const [abertas,setAbertas]=useState<Record<string,boolean>>({})
 const [tipos,setTipos]=useState<Tipo[]>([]),[equipe,setEquipe]=useState<Pessoa[]>([])
 const [form,setForm]=useState<Formulario|null>(null),[salvando,setSalvando]=useState(false),[erroForm,setErroForm]=useState('')
 const ocupado=useRef(false)
 useEffect(()=>{
  if(modoDemo||!supabase||!usuarioId){setMateriais([]);setCarregando(false);return}
  let ativo=true
  const db=supabase
  async function carregar(){
   setCarregando(true);setErro('')
   try{
    const lista:MaterialInterno[]=[]
    const [t,p]=await Promise.all([db.from('tipos_atividade_producao').select('id,nome').eq('ativo',true).in('nome',tiposAcervo).order('nome'),db.rpc('equipe_acervo_interno')]);if(t.error||p.error)throw t.error??p.error;if(ativo){setTipos(t.data??[]);setEquipe((p.data??[]) as Pessoa[])}
    for(let pagina=0;;pagina++){
     const {data,error}=await db.from('atividades_producao').select('id,criado_por,tipo_id,secao_acervo,subsecao_acervo,tipo_nome,titulo,descricao,dia_atividade,estado,duracao_material_segundos,minutos_dedicados,link_material,atividade_producao_participantes(usuario_id,nome,org_nomes)').eq('acervo_interno',true).order('dia_atividade',{ascending:false}).order('id').range(pagina*500,pagina*500+499)
     if(error)throw error
     if(!ativo)return
     for(const a of (data??[]) as unknown as MaterialInterno[]){
      if(!a||typeof a.id!=='string')continue
      const participantes=(Array.isArray(a.atividade_producao_participantes)?a.atividade_producao_participantes:[]).filter(p=>p&&typeof p.usuario_id==='string'&&Array.isArray(p.org_nomes)&&p.org_nomes.some(n=>normalizar(n)==='producao')).map(p=>({...p,nome:typeof p.nome==='string'&&p.nome.trim()?p.nome:'Colaborador'}))
      if(participantes.length)lista.push({...a,titulo:typeof a.titulo==='string'?a.titulo:'Material sem título',tipo_nome:typeof a.tipo_nome==='string'&&a.tipo_nome.trim()?a.tipo_nome:'Sem classificação',descricao:typeof a.descricao==='string'?a.descricao:'',atividade_producao_participantes:participantes})
     }
     if(!data||data.length<500)break
    }
    if(ativo)setMateriais(lista)
   }catch(e){console.warn('[SCC] Consulta de materiais internos indisponível.',e instanceof Error?e.name:'Erro de consulta');if(ativo){setMateriais([]);setErro('Não foi possível consultar as produções internas.')}}
   finally{if(ativo)setCarregando(false)}
  }
  void carregar()
  return()=>{ativo=false}
 },[usuarioId,revisao])
 const secoes=[...new Set(materiais.map(m=>m.secao_acervo))].sort((a,b)=>a.localeCompare(b,'pt-BR'))
 const pessoas=[...new Map(materiais.flatMap(m=>m.atividade_producao_participantes).map(p=>[p.usuario_id,p])).values()].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'))
 const filtrados=materiais.filter(m=>(secao==='todos'||m.secao_acervo===secao)&&(estado==='todos'||m.estado===estado)&&(responsavel==='todos'||m.atividade_producao_participantes.some(p=>p.usuario_id===responsavel))&&normalizar([m.titulo,m.descricao,m.tipo_nome,m.secao_acervo,m.subsecao_acervo,...m.atividade_producao_participantes.map(p=>p.nome)].join(' ')).includes(normalizar(busca.trim())))
 const visiveis=secoes.filter(s=>filtrados.some(m=>m.secao_acervo===s))
 const visores=[{id:'todos' as const,nome:'Total de materiais',cor:'#e2fa00',total:materiais.length},{id:'concluida' as const,nome:'Concluídos',cor:'#2dd4bf',total:materiais.filter(m=>m.estado==='concluida').length}]
 const podeCadastrar=podeRegistrar&&equipe.length>0&&tipos.length>0&&!carregando&&!erro
 const podeEditar=(m:MaterialInterno)=>podeCadastrar&&(m.criado_por===usuarioId||equipe.length>1)&&m.atividade_producao_participantes.every(p=>equipe.some(e=>e.id===p.usuario_id))
 function abrir(m?:MaterialInterno,duplicar=false){setErroForm('');setForm({id:m&&!duplicar?m.id:crypto.randomUUID(),editar:!!m&&!duplicar,tipo:m?.tipo_id??tipos[0]?.id??'',titulo:m?.titulo??'',descricao:m?.descricao??'',data:m&&!duplicar?m.dia_atividade:hoje(),duracao:m?.duracao_material_segundos?.toString()??'',link:m&&!duplicar?m.link_material??'':'',secao:m?.secao_acervo??'',subsecao:m?.subsecao_acervo??'',participantes:m&&!duplicar?m.atividade_producao_participantes.map(p=>p.usuario_id):equipe.some(p=>p.id===usuarioId)?[usuarioId!]:[]})}
 async function salvar(e:FormEvent){e.preventDefault();if(!supabase||!form||!podeCadastrar||ocupado.current)return;const f=form;let url:URL;try{url=new URL(f.link);if(url.protocol!=='https:')throw Error()}catch{setErroForm('Informe um link HTTPS válido do arquivo.');return}if(!f.participantes.length||!Number.isInteger(Number(f.duracao))||Number(f.duracao)<1||Number(f.duracao)>86400||f.titulo.trim().length<2||f.secao.trim().length<2||!f.data||f.data>hoje()){setErroForm('Revise os campos obrigatórios.');return}ocupado.current=true;setSalvando(true);setErroForm('');const feedback=processarScc(f.editar?'Atualizando material interno.':'Cadastrando material interno.');try{const {error}=await supabase.rpc('salvar_acervo_interno',{p_id:f.id,p_editar:f.editar,p_tipo:f.tipo,p_titulo:f.titulo,p_descricao:f.descricao,p_dia:f.data,p_duracao:Number(f.duracao),p_link:f.link.trim(),p_secao:f.secao,p_subsecao:f.subsecao,p_participantes:f.participantes});if(error)throw error;setForm(null);setBusca('');setSecao('todos');setResponsavel('todos');setEstado('todos');setAbertas({});setRevisao(v=>v+1);feedback.sucesso('Material salvo no acervo interno.')}catch(e){const msg=e&&typeof e==='object'&&'message' in e?String(e.message):'Não foi possível salvar o material.';setErroForm(msg);feedback.erro(msg)}finally{ocupado.current=false;setSalvando(false)}}
 function mudar<K extends keyof Formulario>(k:K,v:Formulario[K]){setForm(f=>f?{...f,[k]:v}:f)}
 return <>
  <section aria-labelledby="titulo-interna" className="scc-v8-reveal scc-materials-overview relative isolate overflow-hidden rounded-[26px] border border-white/[0.09] bg-[#1f1f1f] p-5 shadow-[0_24px_80px_rgba(0,0,0,.16)] sm:p-7 xl:p-9">
   <div className="relative z-10 flex flex-wrap items-end justify-between gap-5">
    <div className="min-w-0"><p className="text-[11px] font-extrabold uppercase tracking-[.18em] text-[#e2fa00]">SCC PRODUÇÃO <span className="mx-2 text-white/30">/</span> GESTÃO DE CONTEÚDOS</p><h1 id="titulo-interna" className="mt-3 text-[clamp(26px,2.4vw,48px)] font-extrabold tracking-[-.045em] text-white scc-ux-title">Grade interna</h1><p className="mt-2 max-w-3xl text-[clamp(13px,.85vw,18px)] leading-relaxed text-white/50 scc-ux-subtitle">Acervo audiovisual permanente da Produção. Consulte materiais de qualquer período.</p></div>
    <div className="flex flex-wrap items-center gap-2">{podeRegistrar&&<button type="button" disabled={!podeCadastrar} onClick={()=>abrir()} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#e2fa00] px-5 text-sm font-extrabold text-[#050505] hover:bg-[#efff70] disabled:opacity-40"><Plus size={18}/> Adicionar material</button>}<button type="button" onClick={()=>setRevisao(v=>v+1)} className={botao}>Atualizar</button></div>
   </div>
   <div className="relative z-10 mt-5 grid grid-cols-2 gap-3 md:grid-cols-2 md:gap-4">
    {visores.map(k=><button key={k.id} type="button" aria-pressed={estado===k.id} onClick={()=>{setEstado(k.id);setAbertas({})}} style={{'--kpi-cor':k.cor} as CSSProperties} className="scc-materials-stat relative flex min-h-[132px] cursor-pointer flex-col justify-between overflow-hidden rounded-[18px] border border-white/[0.085] bg-[#141414] px-5 py-5 text-left sm:px-6"><span className="absolute inset-x-0 top-0 h-[3px] opacity-80" style={{backgroundColor:k.cor}}/><p className="text-[clamp(11px,.7vw,15px)] font-semibold text-white/55">{k.nome}</p><div className="mt-2 flex items-end justify-between gap-3"><strong className="text-[clamp(32px,2.55vw,56px)] font-extrabold leading-none tracking-tight tabular-nums text-white">{carregando||erro?'—':String(k.total).padStart(2,'0')}</strong><span className="h-2 w-2 rounded-full" style={{backgroundColor:k.cor}}/></div></button>)}
   </div>
   <div className="relative z-10 mt-5 border-t border-white/[0.085] pt-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-base font-bold text-white/90 scc-ux-section-title">Filtros</h2>{(busca||secao!=='todos'||estado!=='todos'||responsavel!=='todos')&&<button type="button" className={botao} onClick={()=>{setBusca('');setSecao('todos');setEstado('todos');setResponsavel('todos');setAbertas({})}}>Limpar filtros</button>}</div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(200px,1fr)_repeat(3,minmax(140px,220px))]">
     <div className="relative min-w-0 sm:col-span-2 xl:col-span-1 xl:mt-[21px]"><Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/35"/><input aria-label="Pesquisar materiais internos" type="search" placeholder="Pesquisar materiais ou seções..." value={busca} onChange={e=>{setBusca(e.target.value);setAbertas({})}} className={campo+' pl-12'}/></div>
     <label className="min-w-0"><span className="mb-1.5 block text-[11px] font-semibold text-white/50">Seção</span><select className={campo} value={secao} onChange={e=>{setSecao(e.target.value);setAbertas({})}}><option value="todos">Todas as seções</option>{secoes.map(s=><option key={s}>{s}</option>)}</select></label>
     <label className="min-w-0"><span className="mb-1.5 block text-[11px] font-semibold text-white/50">Status de produção</span><select className={campo} value={estado} onChange={e=>{setEstado(e.target.value as Estado|'todos');setAbertas({})}}><option value="todos">Aplique um filtro</option>{Object.entries(estados).filter(([id])=>id==='concluida').map(([id,s])=><option key={id} value={id}>{s.nome}</option>)}</select></label>
     <label className="min-w-0"><span className="mb-1.5 block text-[11px] font-semibold text-white/50">Responsável</span><select className={campo} value={responsavel} onChange={e=>{setResponsavel(e.target.value);setAbertas({})}}><option value="todos">Todos os responsáveis</option>{pessoas.map(p=><option key={p.usuario_id} value={p.usuario_id}>{p.nome}</option>)}</select></label>
    </div>
   </div>
  </section>
  {erro&&<p role="alert" className="mt-4 rounded-xl border border-red-400/25 bg-[#301719] p-4 text-sm text-red-200">{erro}</p>}
  <section aria-labelledby="titulo-secoes-internas" className="scc-glass-panel scc-materials-workspace mt-8 rounded-[26px] border border-white/[0.085] bg-[#050505] p-4 sm:p-6 xl:p-8">
   <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 id="titulo-secoes-internas" className="mt-2 text-[clamp(20px,1.5vw,32px)] font-extrabold tracking-tight text-white scc-ux-section-title">Seções e materiais</h2><p className="mt-1 text-xs text-white/45 scc-ux-subtitle">{carregando?'Carregando informações...':erro?'Dados indisponíveis':visiveis.length+' seções · '+filtrados.length+' materiais exibidos'}</p></div><div className="flex gap-2"><button type="button" className={botao} disabled={!visiveis.length} onClick={()=>setAbertas({})}>Expandir todas</button><button type="button" className={botao} disabled={!visiveis.length} onClick={()=>setAbertas(Object.fromEntries(visiveis.map(s=>[s,false])))}>Recolher todas</button></div></div>
   <div className="space-y-4">{visiveis.map(s=>{const itens=filtrados.filter(m=>m.secao_acervo===s).sort((a,b)=>(a.subsecao_acervo??'').localeCompare(b.subsecao_acervo??'','pt-BR')||b.dia_atividade.localeCompare(a.dia_atividade));const aberta=abertas[s]!==false;return <section key={s} className="overflow-hidden rounded-2xl border border-white/10 bg-[#191919]"><button type="button" aria-expanded={aberta} onClick={()=>setAbertas(v=>({...v,[s]:!aberta}))} className="flex w-full items-center gap-3 border-l-[3px] border-[#e2fa00] bg-[#202020] p-4 text-left"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#e2fa00]/25 bg-[#e2fa00]/10 text-[#e2fa00]"><FileVideo2 size={19}/></span><span className="min-w-0 flex-1"><strong className="block break-words text-lg font-extrabold uppercase">{s}</strong><span className="text-xs text-white/45">{itens.length} materiais nesta seção</span></span><ChevronDown size={17} className={'text-white/50 transition '+(aberta?'rotate-180':'')}/></button>
    {aberta&&<div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-xs"><thead className="border-y border-white/10 bg-[#181818] uppercase text-white/50"><tr>{['Título','Subseção','Data','Duração','Status de produção','Arquivo','Responsável','Ações'].map(h=><th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead><tbody>{itens.map(m=><tr key={m.id} className="scc-material-row border-t border-white/[0.06] bg-[#1f1f1f] hover:bg-[#292929]"><td className="max-w-[480px] px-4 py-4"><span className="block text-[10px] font-bold uppercase text-[#e2fa00]">{m.tipo_nome}</span><strong className="break-words text-sm">{m.titulo}</strong>{m.descricao&&<p className="mt-1 whitespace-pre-wrap break-words text-white/45">{m.descricao}</p>}</td><td className="px-4 py-4 text-white/60">{m.subsecao_acervo||'SEM CLASSIFICAÇÃO'}</td><td className="whitespace-nowrap px-4 py-4 text-white/75">{dataBr(m.dia_atividade)}</td><td className="px-4 py-4 text-white/75">{m.duracao_material_segundos===null?'—':tempo(m.duracao_material_segundos)}</td><td className="px-4 py-4"><span className="inline-block rounded-lg border px-3 py-2 font-semibold" style={{color:estados[m.estado]?.cor??'#aaa',borderColor:(estados[m.estado]?.cor??'#aaa')+'55'}}>{estados[m.estado]?.nome??m.estado}</span></td><td className="px-4 py-4">{m.link_material&&/^https?:\/\//i.test(m.link_material)?<a href={m.link_material} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-[#e2fa00]">Abrir arquivo <ArrowUpRight size={13}/></a>:<span className="text-white/35">—</span>}</td><td className="space-y-2 px-4 py-4">{m.atividade_producao_participantes.map(p=><div key={p.usuario_id} className="flex items-center gap-2"><Avatar id={p.usuario_id} nome={p.nome} tamanho={30}/><span className="font-semibold text-white/85">{p.nome}</span></div>)}</td><td className="px-4 py-4"><div className="flex gap-1">{podeEditar(m)&&<button type="button" aria-label="Editar material" title="Editar material" className={botao+' !p-2'} onClick={()=>abrir(m)}><Pencil size={14}/></button>}{podeCadastrar&&<button type="button" aria-label="Duplicar material" title="Duplicar material" className={botao+' !p-2'} onClick={()=>abrir(m,true)}><Copy size={14}/></button>}</div></td></tr>)}</tbody></table></div>}
   </section>})}</div>
   {!carregando&&!erro&&!visiveis.length&&<div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-sm text-white/45">Nenhum material interno encontrado.</div>}
  </section>
 {form&&<div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="titulo-form-acervo"><form onSubmit={salvar} className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#191919] shadow-2xl"><header className="flex items-center justify-between border-b border-white/10 p-5"><div><p className="text-[10px] font-bold tracking-widest text-[#e2fa00]">GRADE INTERNA</p><h2 id="titulo-form-acervo" className="mt-1 text-xl font-extrabold">{form.editar?'Editar material':'Adicionar material'}</h2></div><button type="button" aria-label="Fechar" disabled={salvando} onClick={()=>setForm(null)} className={botao}><X size={18}/></button></header><div className="min-h-0 flex-1 overflow-y-auto p-5"><fieldset disabled={salvando} className="grid gap-4 sm:grid-cols-2">
 <label className="text-xs text-white/65">Seção<input required list="secoes-acervo" maxLength={100} value={form.secao} onChange={e=>mudar('secao',e.target.value)} className={campo+' mt-1'} placeholder="Ex.: INSTITUCIONAIS"/><datalist id="secoes-acervo">{[...new Set(['INSTITUCIONAIS','EVENTOS','COMUNICAÇÃO INTERNA',...secoes])].map(s=><option key={s} value={s}/>)}</datalist></label>
 <label className="text-xs text-white/65">Subseção<input list="subsecoes-acervo" maxLength={100} value={form.subsecao} onChange={e=>mudar('subsecao',e.target.value)} className={campo+' mt-1'} placeholder="Ex.: NATAL 2026"/><datalist id="subsecoes-acervo">{[...new Set(materiais.filter(m=>normalizar(m.secao_acervo)===normalizar(form.secao)).map(m=>m.subsecao_acervo).filter(Boolean))].map(s=><option key={s} value={s??''}/>)}</datalist></label>
 <label className="text-xs text-white/65">Tipo de material<select required value={form.tipo} onChange={e=>mudar('tipo',e.target.value)} className={campo+' mt-1'}><option value="">Selecione</option>{tipos.map(t=><option key={t.id} value={t.id}>{t.nome}</option>)}</select></label>
 <CampoData portal permitirLimpar={false} label="Data da entrega" value={form.data} max={hoje()} onChange={v=>{if(v)mudar('data',v)}}/>
 <label className="sm:col-span-2 text-xs text-white/65">Título<input required minLength={2} maxLength={180} value={form.titulo} onChange={e=>mudar('titulo',e.target.value)} className={campo+' mt-1'} placeholder="Ex.: DEPOIMENTO - FELIZ NATAL"/></label>
 <label className="text-xs text-white/65">Duração em segundos<input required type="number" min={1} max={86400} step={1} value={form.duracao} onChange={e=>mudar('duracao',e.target.value)} className={campo+' mt-1'}/></label>
 <label className="text-xs text-white/65">Link do arquivo (Google Drive / HTTPS)<input required type="url" maxLength={2048} value={form.link} onChange={e=>mudar('link',e.target.value)} className={campo+' mt-1'} placeholder="https://drive.google.com/..."/></label>
 <label className="sm:col-span-2 text-xs text-white/65">Observações<textarea rows={3} maxLength={4000} value={form.descricao} onChange={e=>mudar('descricao',e.target.value)} className={campo+' mt-1 !h-auto py-3'}/></label>
 <div className="sm:col-span-2"><p className="mb-2 text-xs text-white/65">Responsáveis</p><div className="grid max-h-44 gap-2 overflow-y-auto sm:grid-cols-2">{equipe.map(p=><label key={p.id} className="flex items-center gap-2 rounded-lg border border-white/10 p-2 text-xs"><input type="checkbox" checked={form.participantes.includes(p.id)} onChange={e=>mudar('participantes',e.target.checked?[...form.participantes,p.id]:form.participantes.filter(i=>i!==p.id))}/><Avatar id={p.id} nome={p.nome} tamanho={28}/>{p.nome}</label>)}</div></div>
 <p className="sm:col-span-2 text-xs text-white/45">O arquivo permanece no acervo e a entrega entra automaticamente na performance do período informado. Utilize um link permanente de um arquivo já armazenado no Drive.</p>
 </fieldset>{erroForm&&<p role="alert" className="mt-3 text-sm text-red-300">{erroForm}</p>}</div><footer className="flex justify-end gap-2 border-t border-white/10 p-4"><button type="button" disabled={salvando} onClick={()=>setForm(null)} className={botao}>Cancelar</button><button disabled={salvando||!form.participantes.length} className="rounded-xl bg-[#e2fa00] px-5 py-3 text-sm font-bold text-black disabled:opacity-40">{salvando?'Salvando…':form.editar?'Salvar alterações':'Cadastrar material'}</button></footer></form></div>}
 </>
}
