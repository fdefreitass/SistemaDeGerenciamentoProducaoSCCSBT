import { Fragment, useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  Plus, Search, Palette, Pencil, Check, X, Copy, Trash2,
  ShieldAlert, ChevronDown, ArrowUpRight, FileVideo2, UserRound, LockKeyhole, UploadCloud, LibraryBig, ClipboardCheck, GripVertical,
} from 'lucide-react'
import { useLocation, useNavigate , Link } from 'react-router'
import { useCoresSecoes, corDaSecao, paletaSecoes } from '../lib/coresSecoes'
import { useConfigGrade, opcoesStatus, type StatusConfig, type IndicadorConfig } from '../lib/configGrade'
import PersonalizarGrade from '../components/PersonalizarGrade'
import OrdenarMateriais from '../components/OrdenarMateriais'
import SubsecoesGrade, { type ConfigSubsecoes } from '../components/SubsecoesGrade'
import StatusSecaoEmMassa from '../components/StatusSecaoEmMassa'
import { useAcessosIndividuais } from '../lib/acessosIndividuais'
import { useAprovacoesPendentes, type TotaisAprovacao } from '../lib/useAprovacoesPendentes'
import CentralUploads from '../components/CentralUploads'
import { useFilaUploads } from '../context/FilaUploads'
import { confirmarScc, useFeedbackScc, processarScc, erroScc } from '../components/FeedbackScc'
import Avatar from '../components/Avatar'
import { useAuth } from '../context/AuthContext'
import CampoData from '../components/CampoData'
import EnvioMaterialModal, { type EstadoEnvioMaterial } from '../components/EnvioMaterialModal'
import GerenciarCatalogoMaterial from '../components/GerenciarCatalogoMaterial'
import { dataLocal, normalizeName, nomeMaterial } from '../lib/nomeMaterial'
import { uploadDrive, type UploadDriveResultado } from '../services/uploadDrive'
import { demoMateriais, demoSecoes } from '../data/demo'
import { modoDemo, supabase } from '../lib/supabase'
import {
  atualizarMaterial, criarMaterial, criarSecao, listarDados, renomearSecao, removerSecaoSegura,
} from '../services/materiais'
import {
  statusGrade, statusProducao,
  type Material, type Secao, type StatusGrade, type StatusProducao,
} from '../types/materiais'

type FiltroProducao = StatusProducao | 'todos'
type AbaGrade='grade'|'interna'|'uploads'|'gerenciamento'
function abaInicial(params:URLSearchParams):AbaGrade{
  if(params.get('aba')==='interna')return 'interna'
  if(params.get('aba')==='uploads'||(params.get('aba')==='gerenciamento'&&params.get('fila')==='1'))return 'uploads'
  return params.get('aba')==='gerenciamento'||params.get('aba')==='aprovacao'?'gerenciamento':'grade'
}

function filtroProducaoInicial(params: URLSearchParams): FiltroProducao {
  const direto = params.get('producao')
  if (direto && (statusProducao.some(item => item.value === direto)||/^custom_[a-f0-9]{32}$/.test(direto))) return direto as StatusProducao
  const antigo = params.get('filtro')
  if (antigo === 'atualizar') return 'precisa_atualizar'
  if (antigo === 'gravar') return 'precisa_gravar'
  return 'todos'
}
function filtroGradeInicial(params: URLSearchParams): StatusGrade | 'todas' {
  const grade = params.get('grade')
  if (grade && (statusGrade.some(item => item.value === grade)||/^custom_[a-f0-9]{32}$/.test(grade))) return grade as StatusGrade
  return params.get('filtro') === 'uso' ? 'em_utilizacao' : 'todas'
}
type ModoFormulario = 'novo' | 'editar' | 'duplicar'
type Formulario = {
  secao_id: string
  codigo: string
  titulo: string
  duracao_segundos: string
  vigencia_inicio: string
  vigencia_fim: string
  status_grade: StatusGrade | ''
  status_producao: StatusProducao | ''
  link_externo: string
  observacoes: string
}
type Dialogo = { modo: ModoFormulario; original?: Material }
type Exclusao = { material: Material; etapa: 1 | 2 }
type ExclusaoSecao = { secao: Secao; etapa: 1 | 2; modo: 'transferir' | 'excluir'; quantidade?: number; pendencias?:number; assinatura?:string }
const hexValido = (valor: string) => /^#[0-9A-F]{6}$/i.test(valor)

const campo = 'w-full min-w-0 rounded-xl border border-white/15 bg-[#050505] px-4 py-3 text-sm text-white outline-none transition focus:border-[#ddfa00]/60 disabled:opacity-40'
const rotulo = 'mb-2 block text-xs font-semibold text-white/60'

const formularioInicial = (secao_id: string): Formulario => ({
  secao_id, codigo: '', titulo: '', duracao_segundos: '15', vigencia_inicio: '', vigencia_fim: '',
  status_grade: 'aguardando_entrada', status_producao: 'precisa_gravar',
  link_externo: '', observacoes: '',
})

// Apenas parâmetros reutilizáveis. Nunca guardar arquivo, link, código, complemento,
 // observações, vigência, status ou confirmação de revisão.
type PreferenciasNovoMaterial={secaoId:string;tipo:string;destinoId:string;duracao:string}
const chavePreferenciasMaterial=(usuario:string)=>'scc:novo-material:v1:'+usuario
function lerPreferenciasMaterial(usuario:string):PreferenciasNovoMaterial|null{
  try{
    const p=JSON.parse(localStorage.getItem(chavePreferenciasMaterial(usuario))??'null')
    if(!p||typeof p.secaoId!=='string'||typeof p.tipo!=='string'||typeof p.destinoId!=='string'||typeof p.duracao!=='string'||!/^\d{1,5}$/.test(p.duracao)||Number(p.duracao)<1||Number(p.duracao)>36000)return null
    return {secaoId:p.secaoId,tipo:p.tipo,destinoId:p.destinoId,duracao:p.duracao}
  }catch{return null}
}
function sugerirCodigo(original: Material, materiais: Material[]) {
  const existentes = new Set(materiais.filter(m => m.secao_id === original.secao_id).map(m => m.codigo))
  for (let n = 2; n < 10000; n++) {
    const sufixo = '-' + n
    const candidato = (original.codigo ?? 'SEM-COD').slice(0, 20 - sufixo.length) + sufixo
    if (!existentes.has(candidato)) return candidato
  }
  return ''
}

function erroAmigavel(erro: unknown, mensagem: string) {
  if (erro && typeof erro === 'object' && 'code' in erro && erro.code === '23505') {
    return 'Esse código já está cadastrado na seção escolhida.'
  }
  return mensagem
}


type PedidoGrade = {
  id: string; tipo: 'entrada' | 'exclusao'; material_id: string | null;
  dados: Pick<Material,'secao_id'|'codigo'|'titulo'|'duracao_segundos'|'link_externo'|'observacoes'|'vigencia_inicio'|'vigencia_fim'> & { secao_nome?: string; destino_padrao_id?: string; tipo_padrao?: string; complemento_padrao?: string; data_nome?: string };
  solicitante_id: string; solicitante_nome: string; motivo: string | null;
  estado: 'pendente' | 'aprovada' | 'devolvida' | 'cancelada'; criado_em: string; parecer: string | null;
  revisoes_solicitacao_grade?:{envio_id:string;parecer_anterior:string|null;reenviado_em:string}[];
}
function CorrigirSolicitacao({pedido}:{pedido:PedidoGrade}){
 const fila=useFilaUploads()
 const [aberto,setAberto]=useState(false),[arquivo,setArquivo]=useState<File|null>(null),[confirmado,setConfirmado]=useState(false),[ocupado,setOcupado]=useState(false)
 const emFila=fila.itens.find(i=>i.reenvio?.solicitacaoId===pedido.id&&i.reenvio?.linkAnterior===pedido.dados.link_externo&&i.estado!=='cancelado'&&i.estado!=='concluido')
 async function reenviar(){
  if(!supabase||!arquivo||!confirmado||ocupado||emFila)return
  const anterior=pedido.dados.link_externo, destinoId=pedido.dados.destino_padrao_id, duracao=pedido.dados.duracao_segundos
  if(!anterior||!destinoId||!duracao){erroScc('O material não possui um destino padronizado válido. Solicite suporte à coordenação.');return}
  setOcupado(true);const feedback=processarScc('Guardando a versão corrigida na fila.')
  try{
   const {data,error}=await supabase.from('destinos_padronizacao').select('id,tipo,nome,drive_folder_id,ativo').eq('id',destinoId).single()
   if(error||!data?.ativo||!data.drive_folder_id)throw new Error('O destino original não está disponível para upload.')
   const dataNome=dataLocal(),complemento=normalizeName(pedido.dados.complemento_padrao??'').slice(0,60).trim(),titulo=nomeMaterial(data.tipo,data.nome,complemento,String(duracao),dataNome)
   await fila.adicionar({arquivo,aprovacao:true,reenvio:{solicitacaoId:pedido.id,linkAnterior:anterior,tituloOriginal:pedido.dados.titulo},dados:{titulo,destino_padrao_id:destinoId,tipo_padrao:data.tipo,complemento_padrao:complemento,data_nome:dataNome,secao_id:pedido.dados.secao_id,duracao_segundos:duracao}})
   setAberto(false);setArquivo(null);setConfirmado(false);feedback.sucesso('Correção adicionada à fila. Este mesmo card voltará para aprovação após o upload.')
  }catch(e){feedback.erro(e instanceof Error?e.message:erroAmigavel(e,'Não foi possível guardar a correção.'))}finally{setOcupado(false)}
 }
 if(emFila)return <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 p-3 text-xs"><span className={emFila.estado==='erro'?'text-red-300':'text-amber-300'}>{emFila.estado==='erro'?'Correção com erro — tente novamente na fila':'Correção na fila · '+emFila.progresso+'%'}</span><Link to="/grade?aba=uploads" className="font-bold text-[#e2fa00]">Acompanhar upload</Link></div>
 return <div className="mt-4">{!aberto?<button type="button" onClick={()=>setAberto(true)} className="rounded-xl border border-white/20 px-4 py-2.5 text-xs font-bold">Corrigir e reenviar</button>:<div className="space-y-3 rounded-xl border border-white/15 bg-[#181818] p-4"><h4 className="text-sm font-bold">Reenviar versão corrigida</h4><p className="text-xs leading-5 text-white/60">O mesmo card, a duração e a identificação original serão mantidos. Selecione o MP4 corrigido; o arquivo anterior será preservado no Drive.</p><input aria-label="Vídeo corrigido" type="file" accept=".mp4,video/mp4" disabled={ocupado} onChange={e=>setArquivo(e.target.files?.[0]??null)} className="block w-full min-w-0 text-xs text-white/70 file:mr-2 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-white"/><label className="flex items-center gap-2 text-xs text-white/65"><input type="checkbox" checked={confirmado} disabled={ocupado} onChange={e=>setConfirmado(e.target.checked)} className="accent-[#e2fa00]"/> Confirmo que os ajustes solicitados foram realizados.</label><div className="flex flex-wrap gap-2"><button type="button" disabled={ocupado} onClick={()=>{setAberto(false);setArquivo(null);setConfirmado(false)}} className="rounded-xl border border-white/15 px-4 py-2.5 text-xs">Cancelar</button><button type="button" disabled={ocupado||!arquivo||!confirmado||!fila.pronta} onClick={()=>void reenviar()} className="rounded-xl bg-[#e2fa00] px-4 py-2.5 text-xs font-bold text-black disabled:opacity-40">Reenviar para aprovação</button></div></div>}</div>
}
function CentralAprovacao({ meuId, revisarEntrada, revisarExclusao, enviar, aoRevisar, referencia, podeCodigo, podeStatus, catalogoStatus, revisao, totaisGlobais, erroTotais }: {
  totaisGlobais:TotaisAprovacao|null; erroTotais:boolean; revisao:number; meuId?: string; revisarEntrada: boolean; revisarExclusao: boolean; enviar: boolean; referencia?: string; podeCodigo:boolean; podeStatus:boolean; catalogoStatus:StatusConfig[];
  aoRevisar: () => void;
}) {
  const [pedidos, setPedidos] = useState<PedidoGrade[]>([])
  const [carregando, setCarregando] = useState(true)
  const [filtroPedidos,setFiltroPedidos]=useState<'pendente'|'aprovada'|'devolvida'|'cancelada'|'todos'>('pendente')
  const referenciaVista=useRef<string|undefined>(undefined)
  const [falhaConsulta,setFalhaConsulta]=useState(false)
  const [decisao, setDecisao] = useState<{ pedido: PedidoGrade; estado: 'aprovada' | 'devolvida' } | null>(null)
  const [parecer, setParecer] = useState('')
  const [codigoAprovacao,setCodigoAprovacao]=useState('')
  const [gradeAprovacao,setGradeAprovacao]=useState<StatusGrade>('aguardando_entrada')
  const [producaoAprovacao,setProducaoAprovacao]=useState<StatusProducao>('precisa_gravar')
  const [confirmacao, setConfirmacao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')
  useFeedbackScc(erro,sucesso)
  async function consultar() {
    if (!supabase) throw new Error('Banco indisponível.')
    const resultado:PedidoGrade[]=[]
    for(let pagina=0;;pagina++){
      const {data,error}=await supabase.from('solicitacoes_grade')
        .select('id,tipo,material_id,dados,solicitante_id,solicitante_nome,motivo,estado,criado_em,parecer,revisoes_solicitacao_grade(envio_id,parecer_anterior,reenviado_em)')
        .order('criado_em',{ascending:false}).order('id').range(pagina*500,pagina*500+499)
      if(error)throw error
      resultado.push(...((data??[]) as PedidoGrade[]))
      if(!data||data.length<500)break
    }
    return resultado
  }
  async function carregar() {
    setCarregando(true); setErro('')
    try { setPedidos(await consultar()) }
    catch { setErro('Não foi possível carregar as solicitações.') }
    finally { setCarregando(false) }
  }
  useEffect(() => {
    let ativo=true,ocupado=false
    const atualizar=async()=>{
      if(ocupado)return
      ocupado=true
      try{const dados=await consultar();if(ativo){setPedidos(dados);setFalhaConsulta(false)}}
      catch{if(ativo)setFalhaConsulta(true)}
      finally{ocupado=false;if(ativo)setCarregando(false)}
    }
    void atualizar()
    const timer=window.setInterval(()=>void atualizar(),60000)
    const foco=()=>void atualizar()
    window.addEventListener('focus',foco);window.addEventListener('online',foco)
    return()=>{ativo=false;window.clearInterval(timer);window.removeEventListener('focus',foco);window.removeEventListener('online',foco)}
  }, [meuId, revisarEntrada, revisarExclusao, enviar,revisao])
  function abrir(pedido: PedidoGrade, estado: 'aprovada' | 'devolvida') {
    setDecisao({ pedido, estado }); setGradeAprovacao('aguardando_entrada'); setProducaoAprovacao('precisa_gravar'); setCodigoAprovacao(pedido.dados.codigo??''); setParecer(''); setConfirmacao(''); setErro(''); setSucesso('')
  }
  const exigeCodigo = decisao?.estado === 'aprovada' && decisao.pedido.tipo === 'exclusao'
  const codigoConfirmacao = decisao?.pedido.dados.codigo ?? decisao?.pedido.dados.titulo ?? ''
  async function decidir() {
    if (!supabase || !decisao || salvando || (decisao.estado === 'devolvida' && parecer.trim().length < 3) || (exigeCodigo && confirmacao !== codigoConfirmacao)) return
    if(decisao.estado==='aprovada'&&decisao.pedido.tipo==='entrada'&&podeCodigo&&codigoAprovacao.trim()&&!/^[A-Za-z0-9._-]{1,20}$/.test(codigoAprovacao.trim())){setErro('Informe um código válido de até 20 caracteres.');return}
    setSalvando(true); setErro('')
    try {
      const revisaoAtual = supabase.from('solicitacoes_grade')
        .update({ estado: decisao.estado, parecer: parecer.trim() || null, ...(decisao.estado==='aprovada'&&decisao.pedido.tipo==='entrada'&&podeCodigo?{codigo_aprovacao:codigoAprovacao.trim()||null}:{}), ...(decisao.estado==='aprovada'&&decisao.pedido.tipo==='entrada'&&podeStatus?{status_grade_aprovacao:gradeAprovacao,status_producao_aprovacao:producaoAprovacao}:{}) })
        .eq('id', decisao.pedido.id).eq('estado', 'pendente')
      const { error } = await (decisao.pedido.tipo==='entrada'?revisaoAtual.eq('dados->>link_externo',decisao.pedido.dados.link_externo??'').eq('dados->>titulo',decisao.pedido.dados.titulo):revisaoAtual).select('id').single()
      if (error) throw error
      setSucesso(decisao.estado === 'aprovada' ? 'Solicitação aprovada.' : 'Solicitação devolvida.')
      setDecisao(null)
      await carregar()
      aoRevisar()
    } catch (e) {
      setErro(erroAmigavel(e, 'Não foi possível concluir a revisão. Confira os dados; a lista será atualizada automaticamente.'))
    } finally { setSalvando(false) }
  }
  useEffect(()=>{if(!referencia){referenciaVista.current=undefined;return}if(referenciaVista.current===referencia)return;const p=pedidos.find(i=>i.id===referencia);if(p){setFiltroPedidos(p.estado);referenciaVista.current=referencia}},[referencia,pedidos])
  const visiveis=pedidos.filter(p=>filtroPedidos==='todos'||p.estado===filtroPedidos)
  function grupo(tipo: PedidoGrade['tipo'], titulo: string) {
    const itens = visiveis.filter(p => p.tipo === tipo)
    return <section className="mt-5 rounded-2xl border border-white/10 bg-[#1f1f1f] p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold scc-ux-section-title">{titulo}</h2><span className="rounded-lg bg-white/5 px-3 py-1 text-xs text-white/60">{itens.length}</span></div>
      {!itens.length && <p className="mt-4 text-sm text-white/45">Nenhuma solicitação nesta etapa.</p>}
      {itens.map(p => {
        const podeRevisar = p.estado === 'pendente' && p.solicitante_id !== meuId && (p.tipo === 'entrada' ? revisarEntrada : revisarExclusao)
        return <article key={p.id} className={'mt-4 rounded-xl border bg-[#101010] p-4 '+(referencia===p.id?'border-[#e2fa00]/65 ring-1 ring-[#e2fa00]/25':'border-white/10')}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><p className="text-xs font-semibold text-white/45">{p.dados.secao_nome ?? 'Seção'} · {p.dados.codigo ?? 'Sem código'} · {p.dados.duracao_segundos ?? '—'}s</p>
            <h3 className="mt-2 break-words text-base font-bold">{p.dados.titulo}</h3>
            <div className="mt-3 flex min-w-0 items-center gap-2.5"><Avatar id={p.solicitante_id} nome={p.solicitante_nome} tamanho={32}/><div className="min-w-0"><p className="break-words text-xs font-semibold text-white/80">{p.solicitante_nome}</p><p className="mt-0.5 text-[11px] text-white/50">{new Date(p.criado_em).toLocaleString('pt-BR')}</p></div></div></div>
            <span className={'rounded-lg px-3 py-1.5 text-xs font-semibold '+(p.estado==='pendente'?'bg-amber-400/10 text-amber-300':p.estado==='aprovada'?'bg-emerald-400/10 text-emerald-300':'bg-red-400/10 text-red-300')}>{p.estado==='pendente'?'Aguardando revisão':p.estado==='aprovada'?'Aprovada':p.estado==='cancelada'?'Cancelada':'Precisa de ajustes'}</span>
          </div>
          {(p.dados.vigencia_inicio || p.dados.vigencia_fim) && <p className="mt-2 text-xs text-white/60">Vigência: {dataGrade(p.dados.vigencia_inicio)} até {dataGrade(p.dados.vigencia_fim)}</p>}
          {p.dados.observacoes && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-white/65">{p.dados.observacoes}</p>}
          {p.motivo && <p className="mt-3 break-words text-sm text-red-200">Motivo da exclusão: {p.motivo}</p>}
          {p.parecer && <p className="mt-3 break-words text-sm text-white/65">Parecer: {p.parecer}</p>}
          {p.dados.link_externo && /^https:\/\/[^\s]+$/i.test(p.dados.link_externo) && <a href={p.dados.link_externo} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-blue-300"><ArrowUpRight size={15}/> Conferir arquivo</a>}
          {podeRevisar && <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={salvando} onClick={() => abrir(p,'aprovada')} className={'rounded-xl px-4 py-2.5 text-xs font-bold '+(tipo==='exclusao'?'bg-red-500 text-white':'bg-[#e2fa00] text-black')}>{tipo==='exclusao'?'Confirmar exclusão':'Aprovar entrada'}</button>
            <button type="button" disabled={salvando} onClick={() => abrir(p,'devolvida')} className="rounded-xl border border-white/20 px-4 py-2.5 text-xs font-bold text-white/75">{tipo==='exclusao'?'Restaurar material':'Devolver para ajustes'}</button>
          </div>}
          {Boolean(p.revisoes_solicitacao_grade?.length)&&<details className="mt-3 text-xs text-white/60"><summary className="cursor-pointer font-semibold text-white/75">Histórico de correções ({p.revisoes_solicitacao_grade?.length})</summary>{[...(p.revisoes_solicitacao_grade??[])].sort((a,b)=>b.reenviado_em.localeCompare(a.reenviado_em)).map(v=><p key={v.envio_id} className="mt-2 border-l border-white/15 pl-2 break-words">{new Date(v.reenviado_em).toLocaleString('pt-BR')} · Parecer anterior: {v.parecer_anterior??'—'}</p>)}</details>}
          {p.tipo==='entrada' && p.estado==='devolvida' && p.solicitante_id===meuId && enviar && <CorrigirSolicitacao key={p.id+String(p.dados.link_externo)} pedido={p}/>}
        </article>
      })}
    </section>
  }
  return <div>
    <div className="rounded-[22px] border border-white/10 bg-[#1f1f1f] p-4 sm:p-6">
      <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#e2fa00] scc-ux-eyebrow">SCC PRODUÇÃO / CONFERÊNCIA</p>
      <h1 className="mt-2 flex items-center gap-2 text-xl font-extrabold sm:text-2xl scc-ux-title"><ClipboardCheck size={22} className="shrink-0 text-[#e2fa00]"/> Central de Aprovação</h1>
      <p className="mt-2 text-xs leading-5 text-white/55 sm:text-sm scc-ux-subtitle">Acompanhe os totais de toda a operação. A lista abaixo mostra apenas as solicitações que você tem permissão para consultar.</p>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([{id:'pendente',nome:'Em aprovação',cor:'#fbbf24'},{id:'aprovada',nome:'Aprovados',cor:'#36d6ad'},{id:'devolvida',nome:'Precisa de ajustes',cor:'#f87171'},{id:'cancelada',nome:'Cancelados',cor:'#a3a3a3'},{id:'todos',nome:'Todos',cor:'#e2fa00'}] as const).map(k=><button key={k.id} type="button" aria-pressed={filtroPedidos===k.id} onClick={()=>setFiltroPedidos(k.id)} className={'relative min-w-0 rounded-xl border bg-[#141414] p-3 text-left transition '+(filtroPedidos===k.id?'border-white/45':'border-white/10 hover:border-white/25')}><span className="block text-[11px] font-semibold leading-tight text-white/60">{k.nome}</span><span className="mt-1 flex items-center justify-between gap-1 text-xl font-extrabold tabular-nums" style={{color:k.cor}}>{totaisGlobais?.[k.id]??'—'}{filtroPedidos===k.id&&<Check size={14}/>}</span></button>)}
      </div>
      <div className="mt-3 flex items-center gap-2 text-[11px] text-white/45" role="status"><span className={'h-2 w-2 shrink-0 rounded-full '+(falhaConsulta||erroTotais?'bg-amber-400':'bg-emerald-400')}/>{falhaConsulta||erroTotais?'Conexão instável. Tentaremos novamente automaticamente.':'Atualização automática a cada 60 segundos'}</div>
    </div>
    {erro && <p role="alert" className="mt-4 rounded-xl bg-red-400/10 p-3 text-sm text-red-200">{erro}</p>}
    {sucesso && <p role="status" className="mt-4 rounded-xl bg-emerald-400/10 p-3 text-sm text-emerald-200">{sucesso}</p>}
    {carregando ? <p className="p-8 text-center text-sm text-white/50">Carregando solicitações...</p> : <>
      {(enviar || revisarEntrada) && grupo('entrada','Novos materiais')}
      {revisarExclusao && grupo('exclusao','Solicitações de exclusão')}
    </>}
    {decisao && <div className="scc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-label="Confirmar revisão" className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#1f1f1f] p-6">
        <h2 className="text-xl font-bold scc-ux-section-title">{decisao.estado==='devolvida'?'Devolver solicitação':exigeCodigo?'Excluir definitivamente?':'Confirmar aprovação?'}</h2>
        <p className="mt-3 break-words text-sm text-white/65 scc-ux-subtitle">{decisao.pedido.dados.titulo}</p>
        <label className="mt-4 block text-xs text-white/65">Parecer {decisao.estado==='devolvida'?'(obrigatório)':'(opcional)'}
          <textarea value={parecer} onChange={e=>setParecer(e.target.value)} maxLength={2000} rows={3} className={campo+' mt-2'}/>
        </label>
        {decisao.estado==='aprovada'&&decisao.pedido.tipo==='entrada'&&podeCodigo&&<label className="mt-4 block text-xs text-white/65">Código do material (OPEC / Coordenação)<input maxLength={20} value={codigoAprovacao} onChange={e=>setCodigoAprovacao(e.target.value)} placeholder="0001" className={campo+' mt-2'}/><span className="mt-1 block text-white/40">Pode ser definido agora ou posteriormente na grade.</span></label>}
        {decisao.estado==='aprovada'&&decisao.pedido.tipo==='entrada'&&<div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-white/65">Situação na grade<select disabled={!podeStatus||salvando} value={gradeAprovacao} onChange={e=>setGradeAprovacao(e.target.value as StatusGrade)} className={campo+' mt-2 disabled:!opacity-70'}>{opcoesStatus(catalogoStatus,'grade',gradeAprovacao).map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
          <label className="block text-xs text-white/65">Status de produção<select disabled={!podeStatus||salvando} value={producaoAprovacao} onChange={e=>setProducaoAprovacao(e.target.value as StatusProducao)} className={campo+' mt-2 disabled:!opacity-70'}>{opcoesStatus(catalogoStatus,'producao',producaoAprovacao).map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
          {!podeStatus&&<p className="sm:col-span-2 flex items-center gap-2 text-xs text-white/45"><LockKeyhole size={13}/> Apenas coordenadores e ADM podem alterar os status.</p>}
        </div>}
        {exigeCodigo && <label className="mt-4 block text-xs text-red-200">Digite exatamente: {codigoConfirmacao}
          <input value={confirmacao} onChange={e=>setConfirmacao(e.target.value)} className={campo+' mt-2'}/>
        </label>}
        {erro && <p role="alert" className="mt-3 text-xs text-red-200">{erro}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" disabled={salvando} onClick={()=>setDecisao(null)} className="rounded-xl border border-white/15 px-4 py-3 text-xs font-bold">Cancelar</button>
          <button type="button" disabled={salvando || (decisao.estado==='devolvida' && parecer.trim().length<3) || (exigeCodigo && confirmacao!==codigoConfirmacao)} onClick={()=>void decidir()} className={'rounded-xl px-4 py-3 text-xs font-bold disabled:opacity-40 '+(exigeCodigo?'bg-red-500 text-white':'bg-white text-black')}>{salvando?'Processando...':'Confirmar decisão'}</button>
        </div>
      </section>
    </div>}
  </div>
}

function hojeGrade() {
  const partes = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date())
  const parte = (tipo: string) => partes.find(p=>p.type===tipo)?.value ?? ''
  return parte('year')+'-'+parte('month')+'-'+parte('day')
}
function dataGrade(data?: string | null) {
  return data ? data.split('-').reverse().join('/') : 'Sem prazo'
}
function vencidoGrade(m: Material, hoje: string) {
  return Boolean(m.vigencia_fim && m.vigencia_fim < hoje && m.status_grade !== 'removido')
}
function AtribuirMaterial({material,ancora,fechar,aoSalvar}:{material:Material;ancora:HTMLElement;fechar:()=>void;aoSalvar:(pessoa:{id:string;nome:string}|null)=>void}) {
  const [pessoas,setPessoas]=useState<{id:string;nome:string}[]>([])
  const [atual,setAtual]=useState('')
  const [carregando,setCarregando]=useState(true)
  const [salvando,setSalvando]=useState(false)
  const [erro,setErro]=useState('')
  const [falhaConsulta,setFalhaConsulta]=useState(false)
  const menu=useRef<HTMLDivElement>(null)
  const ocupado=useRef(false)
  const fecharRef=useRef(fechar)
  useEffect(()=>{fecharRef.current=fechar},[fechar])
  function calcularPosicao():CSSProperties {
    const rect=ancora.getBoundingClientRect()
    const largura=Math.min(280,window.innerWidth-16)
    const abaixo=window.innerHeight-rect.bottom-12
    const acima=rect.top-12
    const abrirAcima=abaixo<260&&acima>abaixo
    return {position:'fixed',width:largura,left:Math.max(8,Math.min(rect.left,window.innerWidth-largura-8)),...(abrirAcima?{bottom:window.innerHeight-rect.top+6}:{top:rect.bottom+6}),maxHeight:Math.max(60,Math.min(360,abrirAcima?acima:abaixo))}
  }
  const [posicao,setPosicao]=useState<CSSProperties>(calcularPosicao)
  useEffect(()=>{
    const atualizar=()=>{
      const rect=ancora.getBoundingClientRect()
      if(!ancora.isConnected||rect.bottom<0||rect.top>window.innerHeight){if(!ocupado.current)fecharRef.current();return}
      const largura=Math.min(280,window.innerWidth-16)
      const abaixo=window.innerHeight-rect.bottom-12,acima=rect.top-12
      const abrirAcima=abaixo<260&&acima>abaixo
      setPosicao({position:'fixed',width:largura,left:Math.max(8,Math.min(rect.left,window.innerWidth-largura-8)),...(abrirAcima?{bottom:window.innerHeight-rect.top+6}:{top:rect.bottom+6}),maxHeight:Math.max(60,Math.min(360,abrirAcima?acima:abaixo))})
    }
    const fora=(e:PointerEvent)=>{if(!ocupado.current&&!menu.current?.contains(e.target as Node)&&!ancora.contains(e.target as Node))fecharRef.current()}
    const tecla=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!ocupado.current){e.preventDefault();fecharRef.current();ancora.focus()}}
    window.addEventListener('resize',atualizar)
    window.addEventListener('scroll',atualizar,true)
    document.addEventListener('pointerdown',fora)
    document.addEventListener('keydown',tecla)
    menu.current?.focus()
    return()=>{window.removeEventListener('resize',atualizar);window.removeEventListener('scroll',atualizar,true);document.removeEventListener('pointerdown',fora);document.removeEventListener('keydown',tecla)}
  },[ancora])
  useEffect(()=>{
    if(!supabase)return
    let ativo=true
    Promise.all([supabase.rpc('listar_producao_atribuicao'),supabase.from('material_responsaveis').select('usuario_id').eq('material_id',material.id).maybeSingle()]).then(([p,a])=>{
      if(!ativo)return
      if(p.error||a.error){setFalhaConsulta(true);setErro('Não foi possível carregar os responsáveis.');return}
      setPessoas((p.data??[]) as {id:string;nome:string}[]);setAtual(a.data?.usuario_id??'')
    }).catch(()=>{if(ativo){setFalhaConsulta(true);setErro('Falha na consulta.')}}).finally(()=>{if(ativo)setCarregando(false)})
    return()=>{ativo=false}
  },[material.id])
  async function salvar(pessoa:{id:string;nome:string}|null){
    const selecionado=pessoa?.id??''
    if(!supabase||ocupado.current||carregando||falhaConsulta||selecionado===atual)return
    ocupado.current=true;setSalvando(true);setErro('')
    try{
      const db=supabase.from('material_responsaveis')
      const r=selecionado ? atual ? await db.update({usuario_id:selecionado}).eq('material_id',material.id).select('material_id').single() : await db.insert({material_id:material.id,usuario_id:selecionado}).select('material_id').single() : await db.delete().eq('material_id',material.id).select('material_id').single()
      if(r.error)throw r.error
      aoSalvar(pessoa)
    }catch{setErro('Não foi possível alterar a atribuição. Confira as permissões e o material.')}finally{ocupado.current=false;setSalvando(false)}
  }
  return createPortal(<div ref={menu} tabIndex={-1} role="group" aria-label="Atribuir responsável" aria-busy={carregando||salvando} style={posicao} className="z-[100] overflow-y-auto overscroll-contain rounded-xl border border-white/15 bg-[#1b1b1b] p-1.5 text-white shadow-2xl outline-none">
    <div className="px-2.5 py-2 text-[11px] font-semibold text-white/50">Responsável da Produção</div>
    {carregando?<p className="px-3 py-3 text-xs text-white/50">Carregando responsáveis...</p>:!falhaConsulta&&<>
      <button type="button" disabled={salvando||!atual} onClick={()=>void salvar(null)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-white/10 disabled:opacity-60"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/5 text-white/50"><UserRound size={15}/></span><span className="flex-1">Sem responsável</span>{!atual&&<Check size={15} className="text-[#e2fa00]"/>}</button>
      {atual&&!pessoas.some(p=>p.id===atual)&&<p className="px-3 py-2 text-xs text-white/45">Responsável anterior indisponível</p>}
      {pessoas.map(p=><button type="button" key={p.id} disabled={salvando||p.id===atual} onClick={()=>void salvar(p)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-white/10 disabled:opacity-60"><Avatar id={p.id} nome={p.nome} tamanho={28}/><span className="min-w-0 flex-1 break-words font-semibold">{p.nome}</span>{p.id===atual&&<Check size={15} className="shrink-0 text-[#e2fa00]"/>}</button>)}
    </>}
    {salvando&&<p role="status" className="px-3 py-2 text-xs text-[#e2fa00]">Salvando atribuição...</p>}
    {erro&&<p role="alert" className="px-3 py-2 text-xs text-red-300">{erro}</p>}
  </div>,document.body)
}
function CodigoMaterial({codigo}:{codigo:string|null}) {
  const [retorno,setRetorno]=useState<'copiado'|'erro'|null>(null)
  useEffect(()=>{
    if(!retorno)return
    const timer=window.setTimeout(()=>setRetorno(null),2200)
    return()=>window.clearTimeout(timer)
  },[retorno])
  useEffect(()=>{setRetorno(null)},[codigo])
  if(!codigo)return <span className="inline-flex min-h-9 min-w-[64px] items-center justify-center rounded-lg border border-white/10 bg-[#151515] px-3 text-sm text-white/35" title="Sem código">—</span>
  async function copiar(){
    if(!codigo)return
    try {
      if(!navigator.clipboard)throw new Error('Área de transferência indisponível')
      await navigator.clipboard.writeText(codigo)
      setRetorno('copiado')
    }catch{setRetorno('erro')}
  }
  return <div className="inline-flex max-w-full flex-col items-start gap-1">
    <button type="button" onClick={()=>void copiar()} aria-label={'Copiar código '+codigo} title={retorno==='copiado'?'Código copiado': 'Copiar código '+codigo} className={'group inline-flex min-h-9 max-w-full items-center justify-center gap-2 rounded-lg border px-2.5 py-1.5 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2fa00] '+(retorno==='copiado'?'border-emerald-400/50 bg-emerald-400/10 text-emerald-300':'border-white/15 bg-[#101010] text-white hover:border-[#e2fa00]/60 hover:bg-[#e2fa00]/5 hover:text-[#e2fa00]')}>
      <span className="min-w-0 break-all text-center font-mono text-[16px] font-bold leading-tight tracking-[.035em] tabular-nums lg:text-[18px]">{codigo}</span>
      {retorno==='copiado'?<Check size={14} className="shrink-0"/>:<Copy size={13} className="shrink-0 text-white/45 group-hover:text-[#e2fa00]"/>}
    </button>
    <span aria-live="polite" className={retorno==='erro'?'text-[10px] text-red-300':retorno==='copiado'?'text-[10px] text-emerald-300':'sr-only'}>{retorno==='copiado'?'Copiado!':retorno==='erro'?'Não foi possível copiar.':''}</span>
  </div>
}

export default function Conteudos() {
  const { search } = useLocation()
  const navegar=useNavigate()
  const { perfil } = useAuth()
  const acessos=useAcessosIndividuais(perfil?.ativo&&!perfil.troca_senha_pendente?perfil.id:undefined)
  const filaUploads=useFilaUploads()
  const { cores, definirCor } = useCoresSecoes()
  const { status: catalogoStatus, visores, pronto: configPronta, erro: erroConfig, carregar: carregarConfig } = useConfigGrade()
  const [hierarquiaGrade, setHierarquiaGrade] = useState<{ perfil_id: string; setor: string | null; cargo: string } | null>(null)
  useEffect(() => {
    let ativo = true
    setHierarquiaGrade(null)
    if (!modoDemo && supabase && perfil?.id && perfil.ativo && !perfil.troca_senha_pendente) {
      void supabase.from('hierarquia_perfis').select('perfil_id,setor,cargo').eq('perfil_id', perfil.id).maybeSingle().then(({ data, error }) => {
        if (ativo && !error && data) setHierarquiaGrade(data)
      })
    }
    return () => { ativo = false }
  }, [perfil?.id, perfil?.ativo, perfil?.troca_senha_pendente, perfil?.papel])
  const cargoGrade = perfil?.ativo && !perfil.troca_senha_pendente && hierarquiaGrade?.perfil_id === perfil.id ? hierarquiaGrade.cargo : null
  const liderGrade = cargoGrade === 'adm_desenvolvedor' || cargoGrade === 'diretor' || cargoGrade === 'coordenador'
  const podeEditar = modoDemo || liderGrade || (cargoGrade === 'colaborador' && hierarquiaGrade?.setor === 'opec')
  const podeEditarMaterial=modoDemo||acessos.permite('grade.editar_material')
  const podeCategorias = podeEditar
  const podeCores = modoDemo || liderGrade
  const podePersonalizar = !modoDemo && cargoGrade === 'adm_desenvolvedor'
  const administrador = modoDemo || cargoGrade === 'adm_desenvolvedor' || cargoGrade === 'coordenador'
  const podeCodigo = modoDemo || administrador || (cargoGrade!==null && hierarquiaGrade?.setor==='opec')
  const podeEnviar = !modoDemo && cargoGrade === 'colaborador' && hierarquiaGrade?.setor === 'producao'
  const podeExcluirIndividual=modoDemo||acessos.permite('grade.excluir_material')
  const podeSolicitarExclusao = !modoDemo && !podeExcluirIndividual && cargoGrade === 'colaborador' && hierarquiaGrade?.setor === 'opec'
  const podeRevisarEntrada = !modoDemo && acessos.permite('grade.aprovar')
  const podeRevisarExclusao = !modoDemo && acessos.permite('grade.revisar_exclusao')
  const acessoGerenciamento = podeEnviar || podeRevisarEntrada || podeRevisarExclusao
  const acessoUploads=podeEnviar||podeEditar||filaUploads.itens.length>0
  const [hoje, setHoje] = useState(hojeGrade)
  useEffect(() => {
    const atualizarHoje = () => setHoje(hojeGrade())
    const timer = window.setInterval(atualizarHoje, 30000)
    window.addEventListener('focus', atualizarHoje)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', atualizarHoje) }
  }, [])
  const [materialAtribuir,setMaterialAtribuir]=useState<{material:Material;ancora:HTMLElement}|null>(null)
  function abrirAtribuicao(material:Material,ancora:HTMLElement){setMaterialAtribuir(v=>v?.material.id===material.id&&v.ancora===ancora?null:{material,ancora})}
  const [responsaveisGrade,setResponsaveisGrade]=useState<Record<string,{usuario_id:string;nome:string}>>({})
  const [revisaoResponsaveis,setRevisaoResponsaveis]=useState(0)
  const [erroResponsaveis,setErroResponsaveis]=useState(false)
  const [responsaveisProntos,setResponsaveisProntos]=useState(modoDemo)
  useEffect(()=>{
    if(modoDemo||!supabase||!perfil?.id)return
    let ativo=true
    const db=supabase
    const atualizar=async()=>{
      try{
        const registros:{material_id:string;usuario_id:string;nome:string}[]=[]
        for(let pagina=0;;pagina++){
          const {data,error}=await db.from('responsaveis_visiveis_grade').select('material_id,usuario_id,nome').order('material_id').range(pagina*500,pagina*500+499)
          if(!ativo)return
          if(error)throw error
          registros.push(...(data??[]))
          if(!data||data.length<500)break
        }
        setResponsaveisGrade(Object.fromEntries(registros.map(r=>[r.material_id,{usuario_id:r.usuario_id,nome:r.nome}])))
        setResponsaveisProntos(true)
        setErroResponsaveis(false)
      }catch{if(ativo)setErroResponsaveis(true)}
    }
    const recarregar=()=>{void atualizar()}
    recarregar()
    const timer=window.setInterval(recarregar,15000)
    window.addEventListener('focus',recarregar)
    return()=>{ativo=false;window.clearInterval(timer);window.removeEventListener('focus',recarregar)}
  },[perfil?.id,revisaoResponsaveis])
  const [abaGrade,setAbaGrade]=useState<AbaGrade>(()=>abaInicial(new URLSearchParams(search)))
  const pendentesUpload=filaUploads.itens.filter(i=>['aguardando','enviando','registro','erro'].includes(i.estado)).length
  function abrirAba(aba:AbaGrade){setAbaGrade(aba);navegar('/grade'+(aba==='grade'?'':'?aba='+aba),{replace:true})}
  const alvoNotificacao=new URLSearchParams(search).get('material')
  const referenciaNotificacao=new URLSearchParams(search).get('referencia')??undefined
  const [motivoExclusao, setMotivoExclusao] = useState('')
  const [confirmouRevisao, setConfirmouRevisao] = useState(false)
  const [revisaoGrade, setRevisaoGrade] = useState(0)
  const aprovacoesPendentes=useAprovacoesPendentes(perfil?.id,!!perfil?.ativo&&!perfil.troca_senha_pendente,revisaoGrade)
  useEffect(()=>{if(filaUploads.revisao>0)setRevisaoGrade(n=>n+1)},[filaUploads.revisao])
  const [secoes, setSecoes] = useState<Secao[]>(modoDemo ? demoSecoes : [])
  const [materiais, setMateriais] = useState<Material[]>(modoDemo ? demoMateriais : [])
  const [ordensMateriais,setOrdensMateriais]=useState<Record<string,string[]>>({})
  const [ordenandoSecao,setOrdenandoSecao]=useState<string|null>(null)
  const [ordensProntas,setOrdensProntas]=useState(false)
  const [subsecoes,setSubsecoes]=useState<Record<string,ConfigSubsecoes>>({})
  const [subsecoesProntas,setSubsecoesProntas]=useState(false)
  const [erroSubsecoes,setErroSubsecoes]=useState(false)
  const [editandoSubsecoes,setEditandoSubsecoes]=useState<string|null>(null)
  const [movendoSubsecao,setMovendoSubsecao]=useState<{secao:string;material:string;origem:string;versao:string}|null>(null)
  const [alvoSubsecao,setAlvoSubsecao]=useState<string|null>(null)
  const [salvandoSubsecao,setSalvandoSubsecao]=useState(false)
  const bloqueioSubsecao=useRef(false)
  const rolagemSubsecao=useRef<{origem:HTMLElement;y:number}|null>(null)
  function cancelarMovimentoSubsecao(){rolagemSubsecao.current=null;setMovendoSubsecao(null);setAlvoSubsecao(null)}
  useEffect(()=>{
    let quadro=0
    const parar=()=>{rolagemSubsecao.current=null;if(quadro){window.cancelAnimationFrame(quadro);quadro=0}}
    const velocidade=(y:number,topo:number,base:number)=>{
      const margem=Math.min(110,(base-topo)/3)
      if(margem<=0||y<topo||y>base)return 0
      if(y<topo+margem)return -Math.ceil(22*(1-(y-topo)/margem))
      if(y>base-margem)return Math.ceil(22*(1-(base-y)/margem))
      return 0
    }
    const rolar=()=>{
      quadro=0
      const arraste=rolagemSubsecao.current
      if(!arraste)return
      let rolou=false
      for(let el=arraste.origem.parentElement;el&&el!==document.body&&el!==document.documentElement;el=el.parentElement){
        if(!/(auto|scroll|overlay)/.test(window.getComputedStyle(el).overflowY)||el.scrollHeight<=el.clientHeight+1)continue
        const rect=el.getBoundingClientRect()
        const delta=velocidade(arraste.y,Math.max(0,rect.top),Math.min(window.innerHeight,rect.bottom))
        if(delta&&((delta<0&&el.scrollTop>0)||(delta>0&&el.scrollTop+el.clientHeight<el.scrollHeight-1))){
          el.scrollTop+=delta;rolou=true;break
        }
      }
      if(!rolou){
        const delta=velocidade(arraste.y,0,window.innerHeight)
        if(delta)window.scrollBy(0,delta)
      }
      quadro=window.requestAnimationFrame(rolar)
    }
    const acompanhar=(e:DragEvent)=>{
      if(!rolagemSubsecao.current)return
      rolagemSubsecao.current.y=e.clientY
      if(!quadro)quadro=window.requestAnimationFrame(rolar)
    }
    const tecla=(e:KeyboardEvent)=>{if(e.key==='Escape'){parar();setMovendoSubsecao(null);setAlvoSubsecao(null)}}
    const sair=(e:DragEvent)=>{if(e.relatedTarget===null&&(e.target===document.documentElement||e.target===document)){if(quadro){window.cancelAnimationFrame(quadro);quadro=0}}}
    document.addEventListener('dragover',acompanhar,true)
    document.addEventListener('dragleave',sair,true)
    document.addEventListener('dragend',parar,true)
    document.addEventListener('drop',parar,true)
    window.addEventListener('blur',parar)
    window.addEventListener('keydown',tecla)
    return()=>{parar();document.removeEventListener('dragover',acompanhar,true);document.removeEventListener('dragleave',sair,true);document.removeEventListener('dragend',parar,true);document.removeEventListener('drop',parar,true);window.removeEventListener('blur',parar);window.removeEventListener('keydown',tecla)}
  },[])
  async function moverParaSubsecao(secaoId:string,destino:string){
    const movimento=movendoSubsecao
    if(!movimento||movimento.secao!==secaoId||movimento.origem===destino||bloqueioSubsecao.current||!podeCategorias||!subsecoesProntas||erroSubsecoes||!supabase)return
    const config=subsecoes[secaoId]
    cancelarMovimentoSubsecao()
    if(!config||config.versao!==movimento.versao){erroScc('A organização mudou. Selecione o material novamente.');return}
    if(!materiais.some(m=>m.id===movimento.material&&m.secao_id===secaoId)|| (destino!=='livres'&&!config.grupos.some(g=>g.id===destino))){erroScc('O material ou a subseção não está mais disponível.');return}
    const grupos=config.grupos.map(g=>({...g,materiais:[...g.materiais.filter(id=>id!==movimento.material),...(g.id===destino?[movimento.material]:[])]}))
    bloqueioSubsecao.current=true;setSalvandoSubsecao(true)
    const feedback=processarScc('Movendo material para a subseção.')
    try{
      const {data,error}=await supabase.rpc('salvar_subsecoes_grade',{p_secao:secaoId,p_versao:config.versao,p_grupos:grupos})
      if(error)throw error
      if(data?.secao_id!==secaoId||!Array.isArray(data.grupos)||!data.versao)throw new Error('O servidor não confirmou o movimento.')
      setSubsecoes(v=>({...v,[secaoId]:data as ConfigSubsecoes}))
      feedback.sucesso('Material reorganizado com sucesso.')
    }catch(e){feedback.erro(e&&typeof e==='object'&&'message' in e?String(e.message):'Não foi possível mover o material.')}
    finally{bloqueioSubsecao.current=false;setSalvandoSubsecao(false);setRevisaoGrade(n=>n+1)}
  }
  useEffect(()=>{
    rolagemSubsecao.current=null;setSubsecoes({});setSubsecoesProntas(false);setEditandoSubsecoes(null);setMovendoSubsecao(null);setAlvoSubsecao(null)
  },[perfil?.id])
  useEffect(()=>{
    if(modoDemo||!supabase||!perfil?.id)return
    const db=supabase
    let ativo=true,ocupado=false
    async function carregar(){
      if(ocupado)return
      ocupado=true
      try{
        const linhas:ConfigSubsecoes[]=[]
        for(let p=0;;p++){
          const {data,error}=await db.from('subsecoes_grade_config').select('secao_id,versao,grupos').order('secao_id').range(p*500,p*500+499)
          if(error)throw error
          linhas.push(...(data??[]) as ConfigSubsecoes[])
          if(!data||data.length<500)break
        }
        if(ativo){setSubsecoes(Object.fromEntries(linhas.map(x=>[x.secao_id,x])));setSubsecoesProntas(true);setErroSubsecoes(false)}
      }catch{if(ativo)setErroSubsecoes(true)}
      finally{ocupado=false}
    }
    const recarregar=()=>void carregar()
    recarregar();const timer=window.setInterval(recarregar,60000);window.addEventListener('focus',recarregar)
    return()=>{ativo=false;window.clearInterval(timer);window.removeEventListener('focus',recarregar)}
  },[perfil?.id,revisaoGrade])
  const [erroOrdens,setErroOrdens]=useState('')
  useEffect(()=>{
    if(modoDemo||!supabase||!perfil?.id)return
    let ativo=true
    const db=supabase
    const carregar=async()=>{
      const {data,error}=await db.from('ordem_materiais_secao').select('secao_id,material_ids')
      if(!ativo)return
      if(error){setErroOrdens('Não foi possível carregar a ordem personalizada.');return}
      setOrdensMateriais(Object.fromEntries((data??[]).map(r=>[r.secao_id,r.material_ids as string[]])))
      setOrdensProntas(true);setErroOrdens('')
    }
    const atualizar=()=>{void carregar().catch(()=>{if(ativo)setErroOrdens('Não foi possível carregar a ordem personalizada.')})}
    atualizar()
    const canal=db.channel('ordem-materiais-'+crypto.randomUUID()).on('postgres_changes',{event:'*',schema:'public',table:'ordem_materiais_secao'},atualizar).subscribe()
    const timer=window.setInterval(atualizar,30000)
    window.addEventListener('focus',atualizar)
    return()=>{ativo=false;window.clearInterval(timer);window.removeEventListener('focus',atualizar);void db.removeChannel(canal)}
  },[perfil?.id])
  function ordenarLista(secaoId:string,lista:Material[]){
    const pos=new Map((ordensMateriais[secaoId]??[]).map((id,i)=>[id,i]))
    return [...lista].sort((a,b)=>(pos.get(a.id)??Infinity)-(pos.get(b.id)??Infinity)||(a.codigo??'').localeCompare(b.codigo??'','pt-BR',{numeric:true})||a.titulo.localeCompare(b.titulo,'pt-BR')||a.id.localeCompare(b.id))
  }
  const [abertas, setAbertas] = useState<Record<string, boolean>>({})
  const [busca, setBusca] = useState(() => new URLSearchParams(search).get('busca') ?? '')
  const [filtroProducao, setFiltroProducao] = useState<FiltroProducao>(() => filtroProducaoInicial(new URLSearchParams(search)))
  const [filtroGrade, setFiltroGrade] = useState<StatusGrade | 'todas'>(() => filtroGradeInicial(new URLSearchParams(search)))
  const [filtroSecao,setFiltroSecao]=useState('todas')
  const [filtroResponsavel,setFiltroResponsavel]=useState('todos')
  const [personalizandoIndicadores, setPersonalizandoIndicadores] = useState(false)
  const [novaSecao, setNovaSecao] = useState('')
  const [adicionarSecaoModal,setAdicionarSecaoModal]=useState(false)
  const [nomeSecaoModal,setNomeSecaoModal]=useState('')
  const [erroSecaoModal,setErroSecaoModal]=useState('')
  const [secaoEditando, setSecaoEditando] = useState<string | null>(null)
  const [nomeSecaoEditando, setNomeSecaoEditando] = useState('')
  const [corSecaoEditando, setCorSecaoEditando] = useState('#E2FA00')
  const [exclusaoSecao, setExclusaoSecao] = useState<ExclusaoSecao | null>(null)
  const [destinoSecao, setDestinoSecao] = useState('')
  const [confirmacaoSecao, setConfirmacaoSecao] = useState('')
  const [dialogo, setDialogo] = useState<Dialogo | null>(null)
  const [formulario, setFormulario] = useState<Formulario>(formularioInicial(''))
  const [reaproveitouDados,setReaproveitouDados]=useState(false)
  const preferenciasMaterialRef=useRef<{usuario:string;dados:PreferenciasNovoMaterial|null}|null>(null)
  const formularioAberto=Boolean(dialogo)
  useEffect(()=>{setAdicionarSecaoModal(false);setNomeSecaoModal('');setErroSecaoModal('')},[dialogo])
  useEffect(()=>{
    if(!formularioAberto)return
    const anterior=document.body.style.overflow
    document.body.style.overflow='hidden'
    return()=>{document.body.style.overflow=anterior}
  },[formularioAberto])
  const [semPermissaoCodigo,setSemPermissaoCodigo]=useState(false)
  const [videoMaterial,setVideoMaterial]=useState<File|null>(null)
  const [uploadConcluido,setUploadConcluido]=useState<UploadDriveResultado|null>(null)
  const [progressoVideo,setProgressoVideo]=useState(0)
  const [enviandoVideo,setEnviandoVideo]=useState(false)
  const [estadoEnvio,setEstadoEnvio]=useState<EstadoEnvioMaterial|null>(null)
  const [tituloEnvio,setTituloEnvio]=useState('')
  const [mensagemEnvio,setMensagemEnvio]=useState('')
  const [chaveVideo,setChaveVideo]=useState(0)
  useEffect(()=>{setVideoMaterial(null);setUploadConcluido(null);setProgressoVideo(0);setEnviandoVideo(false);setChaveVideo(n=>n+1)},[dialogo])
  const [gerenciarCatalogo,setGerenciarCatalogo]=useState<'tipo'|'destino'|null>(null)
  const [revisaoCatalogo,setRevisaoCatalogo]=useState(0)
  const [catalogoOcupado,setCatalogoOcupado]=useState(false)
  useEffect(()=>{setGerenciarCatalogo(null);setCatalogoOcupado(false)},[dialogo])
  const [tiposNome,setTiposNome]=useState<{codigo:string;nome:string}[]>([])
  const [destinosNome,setDestinosNome]=useState<{id:string;tipo:string;nome:string;drive_folder_id:string|null}[]>([])
  const [tipoNome,setTipoNome]=useState('CH')
  const [destinoNome,setDestinoNome]=useState('')
  const [complementoNome,setComplementoNome]=useState('')
  const [dataNome,setDataNome]=useState(dataLocal)
  const [catalogoNomeErro,setCatalogoNomeErro]=useState('')
  const [catalogoNomeCarregando,setCatalogoNomeCarregando]=useState(false)
  const usarPadrao=dialogo?.modo==='novo'&&!modoDemo
  const destinoPadrao=tiposNome.some(t=>t.codigo===tipoNome)?destinosNome.find(d=>d.id===destinoNome&&d.tipo===tipoNome):undefined
  const complementoValido=/[A-Z0-9]/.test(normalizeName(complementoNome))
  const tituloPadrao=destinoPadrao&&complementoValido?nomeMaterial(tipoNome,destinoPadrao.nome,complementoNome,formulario.duracao_segundos,dataNome):''
  useEffect(()=>{
    if(!usarPadrao||!supabase)return
    let ativo=true
    setCatalogoNomeCarregando(true);setCatalogoNomeErro('')
    Promise.all([supabase.from('tipos_padronizacao').select('codigo,nome').eq('ativo',true).order('nome'),supabase.from('destinos_padronizacao').select('id,tipo,nome,drive_folder_id').eq('ativo',true).order('nome')]).then(([t,d])=>{
      if(!ativo)return
      if(t.error||d.error){setCatalogoNomeErro('Não foi possível carregar os tipos e destinos da padronização.');return}
      setTiposNome(t.data??[]);setDestinosNome(d.data??[])
      setTipoNome(v=>v&&!(t.data??[]).some(x=>x.codigo===v)?'':v)
      setDestinoNome(v=>v&&!(d.data??[]).some(x=>x.id===v)?'':v)
    }).catch(()=>{if(ativo)setCatalogoNomeErro('Não foi possível consultar a padronização.')}).finally(()=>{if(ativo)setCatalogoNomeCarregando(false)})
    return()=>{ativo=false}
  },[usarPadrao,revisaoCatalogo])
  const [exclusao, setExclusao] = useState<Exclusao | null>(null)
  const [confirmacao, setConfirmacao] = useState('')
  const [carregando, setCarregando] = useState(!modoDemo)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')
  useFeedbackScc(erro,sucesso,!!estadoEnvio)
  useFeedbackScc(erroSecaoModal)

  useEffect(() => {
    const params = new URLSearchParams(search)
    setAbaGrade(abaInicial(params))
    setBusca(params.get('busca') ?? '')
    setFiltroProducao(filtroProducaoInicial(params))
    setFiltroGrade(filtroGradeInicial(params))
    setFiltroSecao('todas')
    setFiltroResponsavel('todos')
  }, [search])

  useEffect(() => {
    if (modoDemo) return
    let ativo = true
    let ocupado=false
    const atualizar=async(inicial=false)=>{
      if(ocupado)return
      ocupado=true
      try{const dados=await listarDados();if(ativo){setSecoes(dados.secoes);setMateriais(dados.materiais)}}
      catch{if(ativo&&inicial)setErro('Não foi possível carregar os materiais. Verifique sua conexão e permissões.')}
      finally{ocupado=false;if(ativo)setCarregando(false)}
    }
    void atualizar(true)
    const timer=window.setInterval(()=>void atualizar(),60000)
    return()=>{ativo=false;window.clearInterval(timer)}
  }, [revisaoGrade])

  useEffect(() => {
    if (!dialogo && !exclusao && !exclusaoSecao) return
    const aoTeclar = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !salvando && !estadoEnvio && !catalogoOcupado) {
        setDialogo(null)
        setExclusao(null)
        setExclusaoSecao(null)
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [dialogo, exclusao, exclusaoSecao, salvando, estadoEnvio, catalogoOcupado])

  useEffect(()=>{if(!alvoNotificacao)return;const m=materiais.find(i=>i.id===alvoNotificacao);if(m)setAbertas(v=>({...v,[m.secao_id]:true}))},[alvoNotificacao,materiais])
  const mudar = <K extends keyof Formulario,>(chave: K, valor: Formulario[K]) => {
    setFormulario(atual => ({ ...atual, [chave]: valor }))
  }

  function guardarPreferenciasMaterial(entrada:Formulario){
    if(modoDemo||!perfil?.id||!usarPadrao||!destinoPadrao||!entrada.secao_id)return
    const dados:PreferenciasNovoMaterial={secaoId:entrada.secao_id,tipo:tipoNome,destinoId:destinoNome,duracao:entrada.duracao_segundos}
    preferenciasMaterialRef.current={usuario:perfil.id,dados}
    try{localStorage.setItem(chavePreferenciasMaterial(perfil.id),JSON.stringify(dados))}catch{/* mantém na memória desta página */}
  }
  function prepararNovoMaterial(){
    const id=!modoDemo?perfil?.id:undefined
    const memoria=preferenciasMaterialRef.current
    const p=id?(memoria?.usuario===id?memoria.dados:lerPreferenciasMaterial(id)):null
    const secao=p&&secoes.some(s=>s.id===p.secaoId)?p.secaoId:modoDemo?secoes[0]?.id??'':''
    setFormulario({...formularioInicial(secao),...(p?{duracao_segundos:p.duracao}:{})})
    setTipoNome(p?.tipo??'CH');setDestinoNome(p?.destinoId??'');setComplementoNome('');setDataNome(dataLocal())
    setConfirmouRevisao(false);setSemPermissaoCodigo(false);setReaproveitouDados(Boolean(p))
  }
  function limparPreferenciasMaterial(){
    if(!modoDemo&&perfil?.id){
      preferenciasMaterialRef.current={usuario:perfil.id,dados:null}
      try{localStorage.removeItem(chavePreferenciasMaterial(perfil.id))}catch{/* memória local permanece limpa */}
    }
    setFormulario(v=>({...v,secao_id:'',duracao_segundos:''}))
    setTipoNome('');setDestinoNome('');setReaproveitouDados(false)
  }

  function novoMaterial() {
    if ((!podeEditar && !podeEnviar) || (!secoes.length && !podeCategorias)) return
    prepararNovoMaterial()
    setDialogo({ modo: 'novo' })
    setErro('')
    setSucesso('')
  }

  function abrirMaterial(modo: 'editar' | 'duplicar', material: Material) {
    if (modo==='editar'?!podeEditarMaterial:!podeEditar) return
    setFormulario({
      secao_id: material.secao_id,
      codigo: modo === 'duplicar' ? (podeCodigo?sugerirCodigo(material, materiais):'') : material.codigo ?? '',
      titulo: material.titulo,
      duracao_segundos: material.duracao_segundos === null ? '' : String(material.duracao_segundos),
      vigencia_inicio: modo === 'duplicar' ? '' : material.vigencia_inicio ?? '', vigencia_fim: modo === 'duplicar' ? '' : material.vigencia_fim ?? '',
      status_grade: modo === 'duplicar' ? 'aguardando_entrada' : material.status_grade ?? '',
      status_producao: modo === 'duplicar' ? 'precisa_gravar' : material.status_producao ?? '',
      link_externo: material.link_externo ?? '',
      observacoes: material.observacoes ?? '',
    })
    setDialogo({ modo, original: material })
    setErro('')
    setSucesso('')
  }

  function solicitarExclusao(material: Material) {
    if (!podeExcluirIndividual && !podeSolicitarExclusao) return
    setMotivoExclusao('')
    setExclusao({ material, etapa: 1 })
    setConfirmacao('')
    setErro('')
    setSucesso('')
  }

  function finalizarEnvio(){const naFila=estadoEnvio==='fila';setEstadoEnvio(null);setDialogo(null);setErro('');if(naFila)abrirAba('uploads');else if(podeEnviar)abrirAba('gerenciamento')}
  function enviarOutroMaterial(){
    setEstadoEnvio(null);setMensagemEnvio('');setTituloEnvio('');setErro('');setSucesso('')
    prepararNovoMaterial()
    setVideoMaterial(null);setUploadConcluido(null);setProgressoVideo(0);setChaveVideo(n=>n+1)
    setDialogo({modo:'novo'})
    requestAnimationFrame(()=>{const secao=document.getElementById('material-secao') as HTMLSelectElement|null;document.getElementById(secao?.value?'nome-complemento':'material-secao')?.focus()})
  }
  async function salvarFormulario(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    if (!dialogo || salvando || (estadoEnvio==='sucesso'||estadoEnvio==='fila') || catalogoOcupado || (dialogo.modo==='editar'?!podeEditarMaterial:(!podeEditar && !(podeEnviar && dialogo.modo === 'novo')))) return
    const entrada = formulario
    if(!secoes.some(s=>s.id===entrada.secao_id)){erroScc('Selecione uma seção para o material.','Campo obrigatório');return}
    if(usarPadrao&&!complementoValido){erroScc('Informe o complemento do material antes de continuar.','Campo obrigatório');return}
    const codigo = podeCodigo ? entrada.codigo.trim() || null : dialogo.modo==='editar' ? dialogo.original?.codigo??null : null
    const titulo = usarPadrao ? tituloPadrao : entrada.titulo.trim()
    if(usarPadrao&&(!destinoPadrao||!tituloPadrao||catalogoNomeCarregando||catalogoNomeErro)){setErro('Selecione o tipo, programa ou produto e duração para gerar o nome padronizado.');return}
    const duracao = entrada.duracao_segundos.trim() ? Number(entrada.duracao_segundos) : null
    let link = entrada.link_externo.trim() || null
    const observacoes = entrada.observacoes.trim() || null
    if (!secoes.some(s => s.id === entrada.secao_id) ||
        (codigo !== null && !/^[a-zA-Z0-9._-]{1,20}$/.test(codigo)) ||
        titulo.length < 2 || titulo.length > 180 ||
        (duracao !== null && (!Number.isInteger(duracao) || duracao < 1 || duracao > 36000)) ||
        (observacoes?.length ?? 0) > 4000) {
      setErro('Revise a seção, o código (até 20 caracteres), o título e a duração.')
      return
    }
    if (entrada.vigencia_inicio && entrada.vigencia_fim && entrada.vigencia_inicio > entrada.vigencia_fim) {
      setErro('A data final não pode ser anterior à data inicial.'); return
    }
    if (dialogo.modo === 'editar' && dialogo.original && vencidoGrade(dialogo.original, hoje) && entrada.vigencia_fim !== (dialogo.original.vigencia_fim ?? '') && (!entrada.vigencia_fim || entrada.vigencia_fim >= hoje) && entrada.status_grade !== 'removido' && (!entrada.vigencia_fim || !link || link === dialogo.original.link_externo)) {
      setErro('Para renovar, informe uma nova data final e o link do material atualizado.'); return
    }
    if (podeEnviar && dialogo.modo==='novo' && ((!link && !videoMaterial) || duracao === null || !confirmouRevisao)) { setErro('Informe a duração, selecione um MP4 ou informe o link e confirme a revisão interna.'); return }
    if(videoMaterial&&(!usarPadrao||!destinoPadrao?.drive_folder_id||duracao===null)){setErro('Selecione um destino com pasta do Google Drive vinculada e informe a duração.');return}
    if(videoMaterial&&!uploadConcluido&&dataNome!==dataLocal()){setDataNome(dataLocal());setErro('A data do nome foi atualizada para hoje. Confira a prévia e envie novamente.');return}
    if (link) {
      try {
        if (link.length > 2048 || new URL(link).protocol !== 'https:') throw new Error('invalid URL')
      } catch {
        setErro('O link precisa ser HTTPS e ter até 2048 caracteres.')
        return
      }
    }
    if (materiais.some(m => m.secao_id === entrada.secao_id &&
      codigo !== null && m.codigo === codigo && m.id !== (dialogo.modo === 'editar' ? dialogo.original?.id : undefined))) {
      setErro('Já existe um material com esse código na seção escolhida.')
      return
    }
    const mostrarEnvio=dialogo.modo!=='editar'
    if(videoMaterial&&destinoPadrao&&duracao!==null&&!uploadConcluido&&usarPadrao){
      setSalvando(true);setErro('');setMensagemEnvio('');setTituloEnvio(titulo);setEstadoEnvio('armazenando')
      try{
        await filaUploads.adicionar({arquivo:videoMaterial,aprovacao:podeEnviar,dados:{
          secao_id:entrada.secao_id,codigo,titulo,duracao_segundos:duracao,observacoes,
          vigencia_inicio:entrada.vigencia_inicio||null,vigencia_fim:entrada.vigencia_fim||null,
          status_grade:administrador?entrada.status_grade||null:'aguardando_entrada',
          status_producao:administrador?entrada.status_producao||null:'precisa_gravar',
          destino_padrao_id:destinoNome,tipo_padrao:tipoNome,complemento_padrao:complementoNome,data_nome:dataNome
        }})
        guardarPreferenciasMaterial(entrada)
        setEstadoEnvio('fila')
      }catch(e){const msg=e instanceof Error?e.message:erroAmigavel(e,'Não foi possível guardar o vídeo na fila.');setMensagemEnvio(msg);setEstadoEnvio('erro')}
      finally{setSalvando(false)}
      return
    }
    setSalvando(true)
    setErro('');setMensagemEnvio('')
    if(mostrarEnvio){setTituloEnvio(titulo);setEstadoEnvio(videoMaterial&&!uploadConcluido?'upload':'registro')}
    try {
      if(videoMaterial&&destinoPadrao&&duracao!==null){
        if(uploadConcluido){if(uploadConcluido.nome!==titulo+'.mp4')throw new Error('O nome do vídeo enviado não corresponde mais à prévia. Use o arquivo já enviado ou reabra o formulário.');link=uploadConcluido.url}
        else {
          setEnviandoVideo(true);setProgressoVideo(0)
          const resultado=await uploadDrive({arquivo:videoMaterial,destinoId:destinoPadrao.id,complemento:complementoNome,duracao,nomePrevisto:titulo+'.mp4',progresso:setProgressoVideo})
          setUploadConcluido(resultado);setFormulario(v=>({...v,link_externo:resultado.url}));link=resultado.url;setEnviandoVideo(false);if(mostrarEnvio)setEstadoEnvio('registro')
        }
      }
      const campos = {
        secao_id: entrada.secao_id, codigo, titulo,
        duracao_segundos: duracao, link_externo: link, observacoes,
        vigencia_inicio: entrada.vigencia_inicio || null, vigencia_fim: entrada.vigencia_fim || null,
        status_grade: administrador ? entrada.status_grade || null : dialogo.modo==='editar' ? dialogo.original?.status_grade??null : 'aguardando_entrada' as const,
        status_producao: administrador ? entrada.status_producao || null : dialogo.modo==='editar' ? dialogo.original?.status_producao??null : 'precisa_gravar' as const,
      }
      if (podeEnviar && dialogo.modo === 'novo') {
        if (!supabase) throw new Error('Banco indisponível.')
        const { error } = await supabase.from('solicitacoes_grade').insert({ tipo: 'entrada', dados: {...campos,destino_padrao_id:destinoNome,tipo_padrao:tipoNome,complemento_padrao:complementoNome,data_nome:dataNome} })
        if (error) throw error
        setSucesso('Material enviado para conferência. Ainda não está na grade.')
        abrirAba('gerenciamento');setRevisaoGrade(n=>n+1)
      } else if (dialogo.modo === 'editar' && dialogo.original) {
        // Atualiza somente os campos realmente alterados: alterações comuns
        // continuam funcionando antes do grant para código e seção.
        const original = dialogo.original
        const alteracoes: Partial<typeof campos> = {}
        if (campos.secao_id !== original.secao_id) alteracoes.secao_id = campos.secao_id
        if (campos.codigo !== original.codigo) alteracoes.codigo = campos.codigo
        if (campos.titulo !== original.titulo) alteracoes.titulo = campos.titulo
        if (campos.duracao_segundos !== original.duracao_segundos) alteracoes.duracao_segundos = campos.duracao_segundos
        if (campos.link_externo !== original.link_externo) alteracoes.link_externo = campos.link_externo
        if (campos.observacoes !== original.observacoes) alteracoes.observacoes = campos.observacoes
        if (campos.vigencia_inicio !== (original.vigencia_inicio ?? null)) alteracoes.vigencia_inicio = campos.vigencia_inicio
        if (campos.vigencia_fim !== (original.vigencia_fim ?? null)) alteracoes.vigencia_fim = campos.vigencia_fim
        if (campos.status_grade !== original.status_grade) alteracoes.status_grade = campos.status_grade
        if (campos.status_producao !== original.status_producao) alteracoes.status_producao = campos.status_producao
        const atualizado = Object.keys(alteracoes).length
          ? (modoDemo ? { ...original, ...alteracoes } : await atualizarMaterial(original.id, alteracoes))
          : original
        setMateriais(atual => atual.map(m => m.id === atualizado.id ? atualizado : m))
        setSucesso(Object.keys(alteracoes).length ? 'Material atualizado com sucesso.' : 'Nenhuma alteração necessária.')
      } else {
        const novo: Material = modoDemo
          ? { ...campos, id: crypto.randomUUID() }
          : await criarMaterial(campos)
        setMateriais(atual => [...atual, novo])
        setSucesso(dialogo.modo === 'duplicar' ? 'Material duplicado com um novo código.' : 'Material cadastrado.')
      }
      if(dialogo.modo==='novo')guardarPreferenciasMaterial(entrada)
      setAbertas(atual => ({ ...atual, [campos.secao_id]: true }))
      if(mostrarEnvio)setEstadoEnvio('sucesso');else setDialogo(null)
      setBusca('')
      setFiltroProducao('todos')
      setFiltroGrade('todas')
      setFiltroResponsavel('todos')
    } catch (e) {
      const mensagem=e instanceof Error ? e.message : erroAmigavel(e, 'Não foi possível salvar. Verifique as permissões e tente novamente.')
      setErro(mensagem)
      if(mostrarEnvio){setMensagemEnvio(mensagem);setEstadoEnvio('erro')}
    } finally {
      setEnviandoVideo(false);setSalvando(false)
    }
  }

  async function atualizarStatus(
    material: Material, chave: 'status_grade' | 'status_producao',
    valor: StatusGrade | StatusProducao | null,
  ) {
    if (!administrador || !podeEditarMaterial || salvando) return
    setSalvando(true)
    setErro('')
    setSucesso('')
    const feedback=processarScc('Atualizando o status do material.')
    try {
      const atualizado = modoDemo
        ? { ...material, [chave]: valor }
        : await atualizarMaterial(material.id, { [chave]: valor })
      setMateriais(atual => atual.map(m => m.id === atualizado.id ? atualizado : m))
      feedback.sucesso('Status atualizado com sucesso.')
    } catch {
      feedback.fechar();setErro('Não foi possível atualizar o status; o valor anterior foi mantido.')
    } finally { setSalvando(false) }
  }

  async function confirmarExclusao() {
    if ((!podeExcluirIndividual && !podeSolicitarExclusao) || !exclusao || exclusao.etapa !== 2 || salvando || (podeSolicitarExclusao && motivoExclusao.trim().length < 3) ||
        confirmacao !== (exclusao.material.codigo ?? exclusao.material.titulo)) return
    setSalvando(true)
    setErro('')
    try {
      if (podeSolicitarExclusao) {
        if (!supabase) throw new Error('Banco indisponível.')
        const { error } = await supabase.from('solicitacoes_grade').insert({ tipo: 'exclusao', material_id: exclusao.material.id, motivo: motivoExclusao.trim() })
        if (error) throw error
      } else if (!modoDemo) {
        if(!supabase)throw new Error('Banco indisponível.')
        const {data,error}=await supabase.rpc('excluir_material_individual',{p_material:exclusao.material.id,p_confirmacao:confirmacao})
        if(error||data!==exclusao.material.id)throw error??new Error('Exclusão não confirmada.')
      }
      setMateriais(atual => atual.filter(m => m.id !== exclusao.material.id))
      setExclusao(null)
      setConfirmacao('')
      setSucesso(podeSolicitarExclusao ? 'Material retirado da grade e enviado para aprovação de exclusão.' : 'Material excluído. O histórico de auditoria foi preservado.')
    } catch {
      setErro('Não foi possível excluir. É necessário aplicar a migração de exclusão auditável no Supabase e possuir autorização de exclusão.')
    } finally { setSalvando(false) }
  }

  async function cadastrarSecao(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await salvarNovaSecao(novaSecao,false)
  }

  async function salvarNovaSecao(valor:string,noModal:boolean) {
    if (!podeCategorias || salvando || catalogoOcupado) return
    const informarErro=noModal?setErroSecaoModal:setErro
    const nome = valor.trim()
    if (nome.length < 2 || nome.length > 100) {
      informarErro('O nome da seção deve ter entre 2 e 100 caracteres.')
      return
    }
    if (secoes.some(s => s.nome.trim().toLocaleLowerCase('pt-BR') === nome.toLocaleLowerCase('pt-BR'))) {
      informarErro('Já existe uma seção com esse nome.')
      return
    }
    setSalvando(true)
    informarErro('')
    try {
      const criada = modoDemo ? { id: crypto.randomUUID(), nome } : await criarSecao(nome)
      setSecoes(atual => [...atual.filter(s=>s.id!==criada.id), criada].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')))
      if(noModal){mudar('secao_id',criada.id);setNomeSecaoModal('');setAdicionarSecaoModal(false)}else setNovaSecao('')
      setAbertas(atual => ({ ...atual, [criada.id]: true }))
      setSucesso('Seção criada com sucesso.')
    } catch {
      informarErro('Não foi possível cadastrar a seção. Confira se o nome já existe e se você tem permissão.')
    } finally { setSalvando(false) }
  }

  async function salvarNomeSecao(event: FormEvent<HTMLFormElement>, secao: Secao) {
    event.preventDefault()
    if (!podeCategorias || salvando) return
    const nome = nomeSecaoEditando.trim()
    if (nome.length < 2 || nome.length > 100 ||
        secoes.some(s => s.id !== secao.id && s.nome.toLowerCase() === nome.toLowerCase())) {
      setErro('Escolha um nome válido e diferente dos nomes já cadastrados.')
      return
    }
    if (nome === secao.nome) { setSecaoEditando(null); return }
    setSalvando(true)
    setErro('')
    try {
      const resultado = modoDemo ? { ...secao, nome } : await renomearSecao(secao.id, nome)
      setSecoes(atual => atual.map(s => s.id === secao.id ? resultado : s))
      setSecaoEditando(null)
      setSucesso('Seção renomeada.')
    } catch {
      setErro('Não foi possível alterar o nome. Verifique sua permissão administrativa.')
    } finally { setSalvando(false) }
  }

  async function salvarCorSecao(id: string, cor: string) {
    if (!podeCores || salvando) return
    setErro('')
    setSucesso('')
    setSalvando(true)
    try {
      await definirCor(id, cor)
      setCorSecaoEditando(cor.toUpperCase())
      setSucesso('Cor da seção salva para toda a equipe.')
    } catch {
      setErro('Não foi possível sincronizar a cor. Verifique a migração 03 e as permissões.')
    } finally {
      setSalvando(false)
    }
  }

  function solicitarExclusaoSecao(secao: Secao) {
    if (!administrador || salvando) return
    setExclusaoSecao({ secao, etapa: 1, modo:'transferir' })
    setDestinoSecao('')
    setConfirmacaoSecao('')
    setErro('')
    setSucesso('')
  }

  async function prepararExclusaoSecao(){
    if(!exclusaoSecao||salvando)return
    const atual=exclusaoSecao
    if(atual.modo!=='excluir'||modoDemo){setExclusaoSecao({...atual,etapa:2,quantidade:materiais.filter(m=>m.secao_id===atual.secao.id).length,pendencias:0});setErro('');return}
    if(!supabase)return
    setSalvando(true);setErro('')
    try{
      const {data,error}=await supabase.rpc('exclusao_secao_com_pendencias',{p_secao:atual.secao.id})
      if(error)throw error
      if(!Number.isInteger(data?.materiais)||!Number.isInteger(data?.solicitacoes)||typeof data?.assinatura!=='string'||data.nome!==atual.secao.nome)throw new Error('Não foi possível confirmar os dados da seção.')
      setExclusaoSecao({...atual,etapa:2,quantidade:data.materiais,pendencias:data.solicitacoes,assinatura:data.assinatura})
    }catch(e){setErro(e&&typeof e==='object'&&'message' in e?String(e.message):'Não foi possível conferir a seção.')}
    finally{setSalvando(false)}
  }

  async function confirmarExclusaoSecao() {
    if (!administrador || salvando || !exclusaoSecao || exclusaoSecao.etapa !== 2 ||
        confirmacaoSecao !== exclusaoSecao.secao.nome) return
    const origem = exclusaoSecao.secao
    const quantidade = exclusaoSecao.quantidade ?? materiais.filter(m => m.secao_id === origem.id).length
    const integral=exclusaoSecao.modo==='excluir'
    if (!integral && quantidade > 0 && (!destinoSecao || destinoSecao === origem.id ||
      !secoes.some(s => s.id === destinoSecao))) {
      setErro('Selecione outra seção para receber todos os materiais antes da exclusão.')
      return
    }
    setSalvando(true)
    setErro('')
    try {
      let transferidos=0,excluidos=0,cancelados=0
      if(integral){
        if(modoDemo)excluidos=quantidade
        else{
          if(!supabase)throw new Error('Banco indisponível.')
          if(!exclusaoSecao.assinatura)throw new Error('Confira novamente a seção antes de excluir.')
          const {data,error}=await supabase.rpc('exclusao_secao_com_pendencias',{p_secao:origem.id,p_nome:confirmacaoSecao,p_assinatura:exclusaoSecao.assinatura})
          if(error)throw error
          if(data?.materiais!==quantidade||data?.solicitacoes!==exclusaoSecao.pendencias)throw new Error('Não foi possível confirmar a exclusão.')
          excluidos=data.materiais;cancelados=data.solicitacoes
        }
        setMateriais(atual=>atual.filter(m=>m.secao_id!==origem.id))
      }else{
        transferidos=modoDemo?quantidade:await removerSecaoSegura(origem.id,quantidade>0?destinoSecao:undefined)
        setMateriais(atual => atual.map(m => m.secao_id === origem.id ? { ...m, secao_id: destinoSecao } : m))
      }
      setRevisaoGrade(n=>n+1)
      setSecoes(atual => atual.filter(s => s.id !== origem.id))
      setAbertas(atual => ({ ...atual, [destinoSecao]: true }))
      setSecaoEditando(null)
      setExclusaoSecao(null)
      setConfirmacaoSecao('')
      setDestinoSecao('')
      setBusca('')
      setFiltroProducao('todos')
      setFiltroGrade('todas')
      setFiltroSecao('todas')
      setSucesso(integral?`Seção excluída com ${excluidos} ${excluidos===1?'material':'materiais'}. ${cancelados} ${cancelados===1?'solicitação cancelada':'solicitações canceladas'}. Arquivos no Drive e histórico preservados.`:transferidos > 0
        ? `Seção removida. ${transferidos} ${transferidos === 1 ? 'material transferido' : 'materiais transferidos'} com histórico preservado.`
        : 'Seção vazia excluída com sucesso.')
    } catch (e) {
      const codigo = e && typeof e === 'object' && 'code' in e ? String(e.code) : ''
      setErro(codigo === '23505'
        ? 'Há códigos de materiais repetidos na seção de destino. Ajuste os códigos antes de transferir.'
        : codigo === '23503'
          ? 'A seção ainda contém materiais. Selecione uma seção de destino.'
          : ['55000','40001','22023','42501','P0002'].includes(codigo)&&e&&typeof e==='object'&&'message' in e?String(e.message):'Não foi possível excluir a seção. Nenhuma transferência ou exclusão parcial foi realizada.')
    } finally {
      setSalvando(false)
    }
  }

  const opcoesResponsaveis=[...new Map(materiais.flatMap(m=>{const r=responsaveisGrade[m.id];return r?[[r.usuario_id,r] as const]:[]})).values()].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'))
  const filtrados = materiais.filter(m => {
    const secao = secoes.find(s => s.id === m.secao_id)
    const texto = ((m.codigo ?? '') + ' ' + m.titulo + ' ' + (secao?.nome ?? '')).toLocaleLowerCase('pt-BR')
    const achou = texto.includes(busca.trim().toLocaleLowerCase('pt-BR'))
    return (filtroSecao==='todas'||m.secao_id===filtroSecao) && (!alvoNotificacao || m.id===alvoNotificacao) && achou && (filtroProducao === 'todos' || m.status_producao === filtroProducao) &&
      (filtroGrade === 'todas' || m.status_grade === filtroGrade) &&
      (filtroResponsavel==='todos'||(responsaveisProntos&&!erroResponsaveis&&(filtroResponsavel==='sem_responsavel'?!responsaveisGrade[m.id]:responsaveisGrade[m.id]?.usuario_id===filtroResponsavel)))
  })
  const secoesVisiveis = secoes.filter(secao =>
    (filtroSecao==='todas'||secao.id===filtroSecao) && ((!alvoNotificacao && !busca.trim() && filtroProducao === 'todos' && filtroGrade === 'todas' && filtroResponsavel==='todos') || filtrados.some(m => m.secao_id === secao.id))
  )
  const vencidos = materiais.filter(m => vencidoGrade(m, hoje))
  const nomeSecaoExclusao = exclusao ? secoes.find(s => s.id === exclusao.material.secao_id)?.nome : ''
  const indicadorAprovacao=(kpi:IndicadorConfig)=>kpi.grupo==='producao'&&kpi.valor==='aguardando_aprovacao'
  function contarVisor(kpi:IndicadorConfig){
    if(indicadorAprovacao(kpi))return aprovacoesPendentes.total
    return materiais.filter(m=>!kpi.grupo || (kpi.grupo==='grade' ? m.status_grade===kpi.valor && (kpi.valor!=='em_utilizacao'||(!vencidoGrade(m,hoje)&&(!m.vigencia_inicio||m.vigencia_inicio<=hoje))) : m.status_producao===kpi.valor)).length
  }
  function filtrarPorIndicador(kpi:IndicadorConfig){
    if(indicadorAprovacao(kpi)){if(acessoGerenciamento)abrirAba('gerenciamento');return}
    setBusca('');setFiltroSecao('todas');setFiltroResponsavel('todos')
    setFiltroGrade(kpi.grupo==='grade'?kpi.valor as StatusGrade:'todas')
    setFiltroProducao(kpi.grupo==='producao'?kpi.valor as StatusProducao:'todos')
    if(alvoNotificacao)navegar('/grade'+(kpi.grupo?'?'+kpi.grupo+'='+encodeURIComponent(kpi.valor??''):''))
  }

  return (
    <main className="scc-materials-page scc-fluid-content min-h-[calc(100svh-90px)] pb-20 pt-7 sm:pt-9">
      <nav aria-label="Grade de Programação" className="mb-4 grid w-full grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#1f1f1f] p-1 sm:flex sm:w-fit sm:flex-wrap">
        {([{id:'grade',nome:'Grade de Programação',curto:'Programação',Icone:LibraryBig,visivel:true,contador:0},{id:'interna',nome:'Grade interna',curto:'Interna',Icone:FileVideo2,visivel:true,contador:0},{id:'uploads',nome:'Central de Uploads',curto:'Uploads',Icone:UploadCloud,visivel:acessoUploads,contador:pendentesUpload},{id:'gerenciamento',nome:'Central de Aprovação',curto:'Aprovação',Icone:ClipboardCheck,visivel:acessoGerenciamento,contador:aprovacoesPendentes.total??0}] as const).filter(a=>a.visivel).map(a=><button key={a.id} type="button" aria-current={abaGrade===a.id?'page':undefined} onClick={()=>abrirAba(a.id)} className={'relative flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-[11px] font-bold leading-tight transition sm:flex-row sm:gap-2 sm:px-4 sm:text-xs '+(abaGrade===a.id?'bg-white text-black':'text-white/60 hover:bg-white/5')}><a.Icone size={17} className="shrink-0"/><span className="sm:hidden">{a.curto}</span><span className="hidden sm:inline">{a.nome}</span>{a.contador>0&&<span className="rounded-full bg-[#e2fa00] px-1.5 py-0.5 text-[10px] leading-none text-black">{a.contador}</span>}</button>)}
      </nav>
      {abaGrade==='interna'?<section className="scc-v8-reveal scc-materials-overview rounded-[26px] border border-white/[0.09] bg-[#1f1f1f] p-5 sm:p-7 xl:p-9"><p className="text-[11px] font-extrabold uppercase tracking-[.18em] text-[#e2fa00]">SCC PRODUÇÃO <span className="mx-2 text-white/30">/</span> PRODUÇÃO INTERNA</p><h1 className="mt-3 text-[clamp(26px,2.4vw,48px)] font-extrabold tracking-[-.045em] text-white scc-ux-title">Grade interna</h1><p className="mt-2 text-sm text-white/50">Materiais e atividades que não fazem parte da grade de programação.</p><div className="mt-6 rounded-xl border border-dashed border-white/15 bg-[#141414] p-8 text-center"><FileVideo2 size={28} className="mx-auto mb-3 text-white/40"/><p className="text-sm font-semibold text-white/80">Em desenvolvimento</p><p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-white/45">Área reservada para o futuro gerenciamento das produções internas, sem interferir na grade da emissora.</p></div></section>:abaGrade==='uploads'&&acessoUploads?<CentralUploads aoAdicionar={(podeEnviar||podeEditar)&&(secoes.length>0||podeCategorias)?novoMaterial:undefined}/>:abaGrade==='gerenciamento'&&acessoGerenciamento?<>
        {sucesso && <p role="status" className="mb-4 rounded-xl bg-emerald-400/10 p-3 text-sm text-emerald-200">{sucesso}</p>}
        <CentralAprovacao totaisGlobais={aprovacoesPendentes.totais} erroTotais={aprovacoesPendentes.erro} revisao={revisaoGrade} catalogoStatus={catalogoStatus} podeCodigo={podeCodigo} podeStatus={administrador} referencia={referenciaNotificacao} meuId={perfil?.id} revisarEntrada={podeRevisarEntrada} revisarExclusao={podeRevisarExclusao} enviar={podeEnviar}
          aoRevisar={()=>setRevisaoGrade(n=>n+1)}/>
        {podeRevisarEntrada && <section className="mt-5 rounded-2xl border border-white/10 bg-[#1f1f1f] p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold scc-ux-section-title">Vigência dos materiais</h2><span className="rounded-lg bg-red-400/10 px-3 py-1 text-xs font-bold text-red-300">{vencidos.length} vencidos</span></div>
          <p className="mt-2 text-sm text-white/50">Materiais com prazo encerrado aguardam renovação ou retirada. A data final é inclusiva.</p>
          {!vencidos.length && <p className="mt-4 text-sm text-white/45">Nenhum material com vigência vencida.</p>}
          {vencidos.map(m=><article key={m.id} className="mt-4 rounded-xl border border-red-400/20 bg-[#101010] p-4">
            <p className="text-xs text-white/50">{secoes.find(s=>s.id===m.secao_id)?.nome??'Seção'} · {m.codigo??'Sem código'}</p>
            <h3 className="mt-1 break-words text-sm font-bold">{m.titulo}</h3>
            <p className="mt-2 text-xs font-bold text-red-300">Vencido em {dataGrade(m.vigencia_fim)}</p>
            {administrador && <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={salvando} onClick={()=>abrirMaterial('editar',m)} className="rounded-xl bg-[#e2fa00] px-4 py-2.5 text-xs font-bold text-black">Renovar material</button>
              <button type="button" disabled={salvando} onClick={async()=>{if(await confirmarScc('Retirar este material da grade? O registro e o histórico serão preservados.')) void atualizarStatus(m,'status_grade','removido')}} className="rounded-xl border border-red-400/35 px-4 py-2.5 text-xs font-bold text-red-300">Retirar da grade</button>
            </div>}
          </article>)}
        </section>}
        {erro && <p role="alert" className="mt-4 rounded-xl bg-red-400/10 p-3 text-sm text-red-200">{erro}</p>}
      </> : <div>
      {/* ÁREA 01 — cabeçalho, indicadores e filtros. */}
      <section aria-labelledby="titulo-central" className="scc-v8-reveal scc-materials-overview relative isolate overflow-hidden rounded-[26px] border border-white/[0.09] bg-[#1f1f1f] p-5 shadow-[0_24px_80px_rgba(0,0,0,.16)] sm:p-7 xl:p-9">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-[.18em] text-[#e2fa00]">SCC PRODUÇÃO <span className="mx-2 text-white/30">/</span> GESTÃO DE CONTEÚDOS</p>
            <h1 id="titulo-central" className="mt-3 text-[clamp(26px,2.4vw,48px)] font-extrabold tracking-[-.045em] text-white scc-ux-title">Grade de Programação</h1>
            <p className="mt-2 max-w-3xl text-[clamp(13px,.85vw,18px)] leading-relaxed text-white/50 scc-ux-subtitle">Acompanhe sua programação, encontre pendências e mantenha os conteúdos organizados.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {podePersonalizar&&<button type="button" disabled={!configPronta} onClick={()=>setPersonalizandoIndicadores(v=>!v)} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/20 bg-[#151515] px-4 text-xs font-bold text-white/80 transition hover:border-white/40 hover:bg-[#292929] disabled:opacity-40"><Palette size={16}/> Personalizar</button>}
            {(podeEditar || podeEnviar) && <button type="button" onClick={novoMaterial} disabled={(!secoes.length&&!podeCategorias) || salvando}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#e2fa00] px-5 text-sm font-extrabold text-[#050505] transition hover:bg-[#efff70] disabled:cursor-not-allowed disabled:opacity-50">
              <Plus size={18} /> Adicionar material
            </button>}
          </div>
        </div>

        {erroConfig&&<p role="alert" className="mt-4 text-xs text-red-300">{erroConfig}</p>}
        {personalizandoIndicadores&&podePersonalizar&&configPronta&&<PersonalizarGrade status={catalogoStatus} visores={visores} recarregar={carregarConfig} fechar={()=>setPersonalizandoIndicadores(false)}/>}
        {visores.length>0&&<div className="relative z-10 mt-5 grid grid-cols-2 gap-3 md:gap-3" >
          <div className="col-span-2 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
          {visores.map(kpi=>{
            const cor=kpi.cor_hex
            const selecionado=!indicadorAprovacao(kpi)&&!busca.trim()&&!alvoNotificacao&&filtroSecao==='todas'&&filtroResponsavel==='todos'&&(kpi.grupo==='grade'?filtroGrade===kpi.valor&&filtroProducao==='todos':kpi.grupo==='producao'?filtroProducao===kpi.valor&&filtroGrade==='todas':filtroGrade==='todas'&&filtroProducao==='todos')
            return <button key={kpi.id} type="button" aria-label={'Filtrar materiais: ' + kpi.titulo}
              aria-pressed={selecionado} disabled={indicadorAprovacao(kpi)&&!acessoGerenciamento} onClick={() => filtrarPorIndicador(kpi)}
              style={{ '--kpi-cor': cor } as CSSProperties}
              className="scc-materials-stat relative flex min-h-[132px] cursor-pointer flex-col justify-between overflow-hidden rounded-[18px] border border-white/[0.085] bg-[#141414] px-5 py-5 text-left sm:px-6">
              <span className="absolute inset-x-0 top-0 h-[3px] opacity-80" style={{ backgroundColor: cor }} aria-hidden="true" />
              <p className="text-[clamp(11px,.7vw,15px)] font-semibold leading-snug text-white/55">{kpi.titulo}</p>
              <div className="mt-2 flex items-end justify-between gap-3">
                <strong className="text-[clamp(32px,2.55vw,56px)] font-extrabold leading-none tracking-tight tabular-nums text-white">{(indicadorAprovacao(kpi)?contarVisor(kpi)===null:carregando) ? '—' : String(contarVisor(kpi)).padStart(2, '0')}</strong>
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: cor }} aria-hidden="true" />
              </div>
            </button>
          })}
          </div>
        </div>}

        <div className="relative z-10 mt-5 border-t border-white/[0.085] pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white/90 scc-ux-section-title">Filtros</h2>
            </div>
            {(alvoNotificacao || busca || filtroSecao!=='todas' || filtroProducao !== 'todos' || filtroGrade !== 'todas' || filtroResponsavel!=='todos') && <button type="button" onClick={() => { setBusca(''); setFiltroSecao('todas'); setFiltroProducao('todos'); setFiltroGrade('todas'); setFiltroResponsavel('todos'); if(alvoNotificacao) navegar('/grade') }}
              className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/60 transition hover:bg-white/5 hover:text-white">
              Limpar filtros
            </button>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[minmax(200px,1fr)_repeat(4,minmax(140px,220px))]">
            <div className="relative min-w-0 sm:col-span-2 lg:col-span-4 xl:col-span-1 xl:mt-[21px]">
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/35" />
              <input aria-label="Pesquisar materiais" type="search" placeholder="Pesquisar materiais ou seções..." value={busca}
                onChange={e => setBusca(e.target.value)} className="scc-materials-input h-12 w-full rounded-xl border border-white/10 bg-[#050505] pl-12 pr-4 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-[#e2fa00]/45" />
            </div>
            <div className="min-w-0">
              <label htmlFor="filtro-secao" className="mb-1.5 block text-[11px] font-semibold text-white/50">Seção</label>
              <select id="filtro-secao" className="scc-materials-input h-12 w-full min-w-0 rounded-xl border border-white/10 bg-[#050505] px-4 text-sm text-white outline-none transition focus:border-[#e2fa00]/45" value={filtroSecao} onChange={e=>{const id=e.target.value;setFiltroSecao(id);if(id!=='todas')setAbertas(v=>({...v,[id]:true}))}}>
                <option value="todas">Todas as seções</option>
                {[...secoes].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')).map(secao=><option key={secao.id} value={secao.id}>{secao.nome}</option>)}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="filtro-situacao-grade" className="mb-1.5 block text-[11px] font-semibold text-white/50">Situação na grade</label>
              <select id="filtro-situacao-grade"
                className="scc-materials-input h-12 w-full min-w-0 rounded-xl border border-white/10 bg-[#050505] px-4 text-sm text-white outline-none transition focus:border-[#e2fa00]/45"
                value={filtroGrade}
                onChange={e => setFiltroGrade(e.target.value as StatusGrade | 'todas')}>
                <option value="todas">Aplique um filtro</option>
                {opcoesStatus(catalogoStatus,'grade',filtroGrade,true).map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="filtro-producao" className="mb-1.5 block text-[11px] font-semibold text-white/50">Status de produção</label>
              <select id="filtro-producao"
                className="scc-materials-input h-12 w-full min-w-0 rounded-xl border border-white/10 bg-[#050505] px-4 text-sm text-white outline-none transition focus:border-[#e2fa00]/45"
                value={filtroProducao}
                onChange={e => setFiltroProducao(e.target.value as FiltroProducao)}>
                <option value="todos">Aplique um filtro</option>
                {opcoesStatus(catalogoStatus,'producao',filtroProducao,true).map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="filtro-responsavel" className="mb-1.5 block text-[11px] font-semibold text-white/50">Responsável</label>
              <select id="filtro-responsavel" className="scc-materials-input h-12 w-full min-w-0 rounded-xl border border-white/10 bg-[#050505] px-4 text-sm text-white outline-none transition focus:border-[#e2fa00]/45 disabled:opacity-50" value={filtroResponsavel} disabled={!responsaveisProntos||erroResponsaveis} onChange={e=>{const id=e.target.value;setFiltroResponsavel(id);if(id!=='todos')setAbertas(v=>({...v,...Object.fromEntries(materiais.filter(m=>id==='sem_responsavel'?!responsaveisGrade[m.id]:responsaveisGrade[m.id]?.usuario_id===id).map(m=>[m.secao_id,true]))}))}}>
                <option value="todos">Todos os responsáveis</option>
                <option value="sem_responsavel">Sem responsável</option>
                {opcoesResponsaveis.map(r=><option key={r.usuario_id} value={r.usuario_id}>{r.nome}</option>)}
                {filtroResponsavel!=='todos'&&filtroResponsavel!=='sem_responsavel'&&!opcoesResponsaveis.some(r=>r.usuario_id===filtroResponsavel)&&<option value={filtroResponsavel}>Responsável sem materiais</option>}
              </select>
              {erroResponsaveis&&<p role="alert" className="mt-1 text-[11px] text-amber-300">Responsáveis indisponíveis. Limpe o filtro para ver todos os materiais.</p>}
            </div>
          </div>
          {podeCategorias && <details className="mt-3"><summary className="w-fit cursor-pointer text-xs font-semibold text-white/65 hover:text-white">+ Criar seção</summary><form onSubmit={cadastrarSecao} className="mt-3 flex flex-col gap-3 sm:flex-row">
            <input aria-label="Nome da nova seção" required minLength={2} maxLength={100} value={novaSecao}
              onChange={e => setNovaSecao(e.target.value)} placeholder="Nome da nova seção..."
              className="scc-materials-input h-12 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#050505] px-4 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-[#e2fa00]/45" />
            <button type="submit" disabled={salvando} className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.07] px-5 text-sm font-bold text-white transition hover:bg-white/[0.13] disabled:opacity-40">
              <Plus size={16} /> Criar seção
            </button>
          </form></details>}
        </div>
      </section>

      {erro && <div role="alert" className="mt-5 rounded-xl border border-red-400/25 bg-[#301719] p-4 text-sm text-red-200">{erro}</div>}
      {sucesso && <div role="status" className="mt-5 rounded-xl border border-emerald-400/20 bg-[#103025] p-4 text-sm text-emerald-200">{sucesso}</div>}

      {/* ÁREA 02 — seções e dados, visualmente independentes do cabeçalho. */}
      <section aria-labelledby="titulo-secoes" className="scc-glass-panel scc-materials-workspace mt-8 rounded-[26px] border border-white/[0.085] bg-[#050505] p-4 sm:p-6 xl:p-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="titulo-secoes" className="mt-2 text-[clamp(20px,1.5vw,32px)] font-extrabold tracking-tight text-white scc-ux-section-title">Seções e materiais</h2>
            <p className="mt-1 text-xs text-white/45 scc-ux-subtitle">{carregando ? 'Carregando informações...' : `${secoesVisiveis.length} ${secoesVisiveis.length === 1 ? 'seção' : 'seções'} · ${filtrados.length} ${filtrados.length === 1 ? 'material' : 'materiais'} exibidos`}</p>
          </div>
          {secoesVisiveis.length > 0 && <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setAbertas({})}
              className="rounded-lg border border-white/10 bg-white/[0.035] px-3.5 py-2.5 text-xs font-semibold text-white/60 transition hover:border-white/20 hover:text-white">Expandir todas</button>
            <button type="button" onClick={() => setAbertas(Object.fromEntries(secoesVisiveis.map(secao => [secao.id, false])))}
              className="rounded-lg border border-white/10 bg-white/[0.035] px-3.5 py-2.5 text-xs font-semibold text-white/60 transition hover:border-white/20 hover:text-white">Recolher todas</button>
          </div>}
        </div>
        {erroOrdens&&<p role="alert" className="mb-3 text-xs text-amber-300">{erroOrdens}</p>}
        {carregando && <p className="py-8 text-sm text-white/60">Carregando materiais...</p>}
        <div className="space-y-4">
        {secoesVisiveis.map(secao => {
          const itens = ordenarLista(secao.id,filtrados.filter(m=>m.secao_id===secao.id))
          const todosSecao=ordenarLista(secao.id,materiais.filter(m=>m.secao_id===secao.id))
          const grupos=subsecoes[secao.id]?.grupos??[]
          const agrupados=new Set(grupos.flatMap(g=>g.materiais))
          const livres=itens.filter(m=>!agrupados.has(m.id))
          const movimentando=movendoSubsecao?.secao===secao.id
          const podeMoverSubsecao=podeCategorias&&!modoDemo&&subsecoesProntas&&!erroSubsecoes&&grupos.length>0&&!salvandoSubsecao&&editandoSubsecoes!==secao.id&&ordenandoSecao!==secao.id&&!salvando
          const blocos=[...grupos.map(g=>({id:g.id,nome:g.nome,itens:itens.filter(m=>g.materiais.includes(m.id))})).filter(g=>g.itens.length>0||itens.length===todosSecao.length||movimentando),...(livres.length||!grupos.length||movimentando?[{id:'livres',nome:grupos.length?'SEM CLASSIFICAÇÃO':'',itens:livres}]:[])]
          const aberta = abertas[secao.id] !== false
          const cor = corDaSecao(cores, secao.id, Math.max(0, secoes.findIndex(s => s.id === secao.id)))
          const editandoSecao = secaoEditando === secao.id
          return <section key={secao.id} className="scc-glass-panel scc-section-card overflow-hidden rounded-[18px] border border-white/[0.09] bg-[#1f1f1f] shadow-[0_8px_24px_rgba(0,0,0,.12)]">
            <div className="scc-section-header relative flex min-h-[76px] flex-wrap items-center gap-3 border-b border-white/[0.075] bg-[#252525] px-4 py-3 sm:px-6" style={{ borderLeft: `4px solid ${cor}` }}>
              <button type="button" className="flex min-w-0 flex-1 items-center gap-3.5 py-1 text-left text-white"
                onClick={() => setAbertas(atual => ({ ...atual, [secao.id]: !aberta }))}
                aria-expanded={aberta} aria-label={(aberta ? 'Recolher ' : 'Expandir ') + secao.nome}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border" style={{ color: cor, borderColor: cor + '44', backgroundColor: cor + '16' }}>
                  <FileVideo2 size={19} strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block truncate text-[clamp(14px,1vw,22px)] font-extrabold tracking-tight" title={secao.nome}>{secao.nome}</strong>
                  <span className="mt-1 block text-[11px] font-medium text-white/40">{itens.length} {itens.length === 1 ? 'material' : 'materiais'} nesta seção</span>
                </span>
                <ChevronDown size={17} className={'shrink-0 text-white/45 transition-transform ' + (aberta ? 'rotate-180' : '')} />
              </button>
              {podePersonalizar&&ordensProntas&&todosSecao.length>0&&<button type="button" title="Reorganizar materiais" aria-label={'Reorganizar materiais de '+secao.nome} onClick={()=>{cancelarMovimentoSubsecao();setOrdenandoSecao(v=>v===secao.id?null:secao.id);setAbertas(v=>({...v,[secao.id]:true}))}} className={'inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition '+(ordenandoSecao===secao.id?'border-[#e2fa00]/50 text-[#e2fa00]':'border-white/10 bg-white/[0.045] text-white/65 hover:text-white')}><span aria-hidden="true">↕</span><span>Reorganizar</span></button>}
              {podeCategorias && <button type="button" title="Personalizar seção" aria-label={'Personalizar ' + secao.nome}
                onClick={() => { cancelarMovimentoSubsecao(); setEditandoSubsecoes(null); setSecaoEditando(editandoSecao ? null : secao.id); setNomeSecaoEditando(secao.nome); setCorSecaoEditando(cor.toUpperCase()) }}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.045] px-3.5 py-2.5 text-xs font-semibold text-white/65 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white">
                <Palette size={15} /><span className="hidden sm:inline">Personalizar</span>
              </button>}
            </div>

            {editandoSecao && podeCategorias && <div className="border-b border-white/10 bg-[#1f1f1f] px-5 py-5">
              <form onSubmit={e => void salvarNomeSecao(e, secao)} className="flex flex-wrap items-end gap-3">
                <div className="min-w-[200px] flex-1">
                  <label htmlFor={'nome-' + secao.id} className={rotulo}>Nome da seção</label>
                  <input id={'nome-' + secao.id} className={campo} required minLength={2} maxLength={100}
                    value={nomeSecaoEditando} onChange={e => setNomeSecaoEditando(e.target.value)} />
                </div>
                <button disabled={salvando} className="flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-bold text-black disabled:opacity-40"><Check size={15} /> Salvar nome</button>
                <button type="button" onClick={() => setSecaoEditando(null)} className="flex items-center gap-2 rounded-xl border border-white/20 px-4 py-3 text-xs text-white/70"><X size={15} /> Fechar</button>
              </form>
              {!modoDemo&&<div className="mt-4 flex flex-wrap items-center gap-3 border-t border-white/10 pt-4"><button type="button" disabled={!subsecoesProntas||erroSubsecoes} onClick={()=>{setEditandoSubsecoes(v=>v===secao.id?null:secao.id);setOrdenandoSecao(null);setAbertas(v=>({...v,[secao.id]:true}))}} className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#151515] px-4 py-2.5 text-xs font-bold text-white/80 disabled:opacity-40"><Plus size={15}/> Barras de separação</button><span className="text-xs text-white/50">{erroSubsecoes?'Não foi possível consultar as subseções.':grupos.length+' subseções configuradas'}</span></div>}
              {podeCores && <div className="mt-6 border-t border-white/10 pt-5">
                <p className="mb-3 text-xs font-semibold text-white/65">Cor da seção</p>
                <div className="flex flex-wrap items-center gap-2.5">
                  {paletaSecoes.map(tom => <button key={tom} type="button" style={{ backgroundColor: tom }}
                    title={'Aplicar cor ' + tom} aria-label={'Aplicar cor ' + tom}
                    aria-pressed={cor.toLowerCase() === tom.toLowerCase()}
                    disabled={salvando} onClick={() => void salvarCorSecao(secao.id, tom)}
                    className={'h-9 w-9 cursor-pointer rounded-full border-[3px] transition hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50 ' +
                      (cor.toLowerCase() === tom.toLowerCase() ? 'border-white' : 'border-transparent')} />)}
                </div>
                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="min-w-0 flex-1">
                    <label htmlFor={'cor-hex-' + secao.id} className="mb-2 block text-xs font-semibold text-white/65">Cor personalizada (HEX)</label>
                    <div className="flex h-12 min-w-0 items-center gap-3 rounded-xl border border-white/15 bg-[#101010] px-3 transition focus-within:border-[#e2fa00]/60">
                      <label title="Abrir seletor de cores" className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-white/25"
                        style={{ backgroundColor: hexValido(corSecaoEditando) ? corSecaoEditando : cor }}>
                        <input type="color" aria-label="Escolher cor com a paleta" value={hexValido(corSecaoEditando) ? corSecaoEditando : cor}
                          disabled={salvando} onChange={e => setCorSecaoEditando(e.target.value.toUpperCase())}
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                      </label>
                      <span className="text-sm font-semibold text-white/40">HEX</span>
                      <input id={'cor-hex-' + secao.id} type="text" inputMode="text"
                        autoComplete="off" spellCheck={false} maxLength={7}
                        aria-invalid={!hexValido(corSecaoEditando)}
                        aria-describedby={'cor-hex-ajuda-' + secao.id}
                        value={corSecaoEditando}
                        onChange={e => setCorSecaoEditando(e.target.value.toUpperCase())}
                        placeholder="#1F1F1F"
                        className="min-w-0 flex-1 bg-transparent font-mono text-sm font-semibold tracking-wider text-white outline-none placeholder:text-white/30" />
                    </div>
                    <p id={'cor-hex-ajuda-' + secao.id} className={'mt-2 text-[11px] ' +
                      (hexValido(corSecaoEditando) ? 'text-white/40' : 'text-amber-300')}>
                      {hexValido(corSecaoEditando) ? 'Exemplo: #E2FA00. A cor será sincronizada para todos.' : 'Informe # seguido de seis dígitos hexadecimais.'}
                    </p>
                  </div>
                  <button type="button" onClick={() => void salvarCorSecao(secao.id, corSecaoEditando)}
                    disabled={salvando || !hexValido(corSecaoEditando) || corSecaoEditando.toLowerCase() === cor.toLowerCase()}
                    className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 text-xs font-bold text-[#050505] transition hover:bg-[#e2fa00] disabled:cursor-not-allowed disabled:opacity-35">
                    <Check size={16}/> Aplicar cor
                  </button>
                </div>
              </div>}
              {administrador&&!modoDemo&&configPronta&&<StatusSecaoEmMassa key={secao.id} secaoId={secao.id} catalogo={catalogoStatus} desabilitado={salvando} aoConcluir={()=>setRevisaoGrade(n=>n+1)}/>}
              {administrador && <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-red-400/15 pt-5">
                <div>
                  <p className="text-sm font-bold text-white/80">Remover seção</p>
                  <p className="mt-1 text-xs text-white/40">Se houver materiais, eles serão transferidos antes da exclusão.</p>
                </div>
                <button type="button" onClick={() => solicitarExclusaoSecao(secao)} disabled={salvando}
                  className="inline-flex items-center gap-2 rounded-xl border border-red-400/35 px-4 py-3 text-xs font-bold text-red-300 transition hover:border-red-400 hover:bg-red-400/10 disabled:opacity-40">
                  <Trash2 size={15} /> Excluir seção
                </button>
              </div>}
            </div>}

            {editandoSecao&&editandoSubsecoes===secao.id&&podeCategorias&&subsecoesProntas&&<SubsecoesGrade key={secao.id} secaoId={secao.id} config={subsecoes[secao.id]} itens={todosSecao} fechar={()=>setEditandoSubsecoes(null)} aoSalvar={config=>{setSubsecoes(v=>({...v,[secao.id]:config}));setEditandoSubsecoes(null);setRevisaoGrade(n=>n+1)}}/>}
            {ordenandoSecao===secao.id&&podePersonalizar&&<OrdenarMateriais key={secao.id} secaoId={secao.id} itens={todosSecao} fechar={()=>setOrdenandoSecao(null)} aoSalvar={ids=>{setOrdensMateriais(v=>{const nova={...v};if(ids===null)delete nova[secao.id];else nova[secao.id]=ids;return nova});setOrdenandoSecao(null)}}/>}
            {aberta&&podeMoverSubsecao&&<div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#1b1b1b] px-4 py-2 text-[11px] text-white/50">{movimentando?<><span className="text-[#e2fa00]">Solte o material na barra ou em qualquer linha da subseção. Aproxime das bordas para rolar.</span><button type="button" className="text-white/70 underline" onClick={cancelarMovimentoSubsecao}>Cancelar movimento</button></>:<span className="inline-flex items-center gap-1.5"><GripVertical size={14}/> Arraste pela alça ao lado do título para alterar a subseção. No celular, toque na alça.</span>}</div>}
            {aberta && <div className="overflow-x-auto">
              <table className="scc-material-table min-w-[1120px] w-full table-fixed border-collapse text-left" aria-label={'Materiais da seção ' + secao.nome}>
                <colgroup>
                  <col style={{ width: '8%' }} />
                  <col style={{ width: '23%' }} />
                  <col style={{ width: '6%' }} />
                  <col style={{ width: '15%' }} />
                  <col style={{ width: '15%' }} />
                  <col style={{ width: '8%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '13%' }} />
                </colgroup>
                <thead><tr className="bg-[#181818] text-[11px] font-bold uppercase tracking-[.04em] text-white/50">
                  {['Código', 'Título', 'Duração', 'Situação na grade', 'Status produção', 'Arquivo', 'Responsável', 'Ações'].map(nome => <th key={nome} scope="col" className={'px-4 py-4 ' + (nome === 'Ações' ? 'text-center' : '')}>{nome}</th>)}
                </tr></thead>
                <tbody>
                  {blocos.map(bloco=><Fragment key={bloco.id}>
                    {bloco.nome&&<tr className="scc-subsecao-barra border-t border-white/10 bg-[#292929]"
                      onDragOver={e=>{if(podeMoverSubsecao&&movimentando&&movendoSubsecao?.origem!==bloco.id){e.preventDefault();e.dataTransfer.dropEffect='move';setAlvoSubsecao(bloco.id)}}}
                      onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setAlvoSubsecao(v=>v===bloco.id?null:v)}}
                      onDrop={e=>{if(!podeMoverSubsecao||!movimentando)return;e.preventDefault();if(e.dataTransfer.getData('text/plain')===movendoSubsecao?.material)void moverParaSubsecao(secao.id,bloco.id);else cancelarMovimentoSubsecao()}}>
                      <td colSpan={8} style={{textAlign:'left',gridColumn:'1/-1',borderLeft:'3px solid '+cor,background:movimentando&&alvoSubsecao===bloco.id?'#e2fa0020':undefined,outline:movimentando&&alvoSubsecao===bloco.id?'1px solid #e2fa00':undefined,outlineOffset:-1}} className="px-4 py-2.5"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-bold" style={{color:cor}}>{bloco.nome}</span><span className="text-[10px] text-white/45">{bloco.itens.length} {bloco.itens.length===1?'material':'materiais'}</span>{movimentando&&podeMoverSubsecao&&movendoSubsecao?.origem!==bloco.id&&<button type="button" onClick={()=>void moverParaSubsecao(secao.id,bloco.id)} className="ml-auto rounded-md border border-[#e2fa00]/40 px-2 py-1 text-xs font-semibold text-[#e2fa00]">Mover para cá</button>}</div></td></tr>}
                    {bloco.itens.map(m => <tr key={m.id} className="scc-material-row border-t border-white/[0.06] bg-[#1f1f1f] transition hover:bg-[#292929]"
                    style={movimentando&&alvoSubsecao===bloco.id&&movendoSubsecao?.origem!==bloco.id?{backgroundColor:'#e2fa0012'}:undefined}
                    onDragOver={e=>{if(podeMoverSubsecao&&movimentando&&movendoSubsecao?.origem!==bloco.id){e.preventDefault();e.dataTransfer.dropEffect='move';setAlvoSubsecao(bloco.id)}}}
                    onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setAlvoSubsecao(v=>v===bloco.id?null:v)}}
                    onDrop={e=>{if(!podeMoverSubsecao||!movimentando||movendoSubsecao?.origem===bloco.id)return;e.preventDefault();if(e.dataTransfer.getData('text/plain')===movendoSubsecao?.material)void moverParaSubsecao(secao.id,bloco.id);else cancelarMovimentoSubsecao()}}> 
                    <td className="px-3 py-3 sm:px-4"><CodigoMaterial codigo={m.codigo}/></td>
                    <td className="px-4 py-4 text-[12px] font-semibold text-white/90"><div className="flex min-w-0 items-center gap-1.5">{podeMoverSubsecao&&<button type="button" draggable title="Arraste ou toque para mover de subseção" aria-label={'Mover '+m.titulo+' para outra subseção'} aria-pressed={movendoSubsecao?.material===m.id} className={'shrink-0 cursor-grab rounded-md p-1.5 active:cursor-grabbing '+(movendoSubsecao?.material===m.id?'bg-[#e2fa00]/15 text-[#e2fa00]':'text-white/35 hover:bg-white/10 hover:text-[#e2fa00]')}
                      onClick={()=>{if(movendoSubsecao?.material===m.id)cancelarMovimentoSubsecao();else{setAlvoSubsecao(null);setMovendoSubsecao({secao:secao.id,material:m.id,origem:bloco.id,versao:subsecoes[secao.id].versao})}}}
                      onDragStart={e=>{e.dataTransfer.setData('text/plain',m.id);e.dataTransfer.effectAllowed='move';rolagemSubsecao.current={origem:e.currentTarget,y:e.clientY};setAlvoSubsecao(null);setMovendoSubsecao({secao:secao.id,material:m.id,origem:bloco.id,versao:subsecoes[secao.id].versao})}}
                      onDragEnd={cancelarMovimentoSubsecao}><GripVertical size={15}/></button>}<span className="block min-w-0 truncate" title={m.titulo}>{m.titulo}</span></div>
                      {(m.vigencia_inicio || m.vigencia_fim) && <span className="mt-1 block text-[10px] font-normal text-white/50">{dataGrade(m.vigencia_inicio)} até {dataGrade(m.vigencia_fim)}</span>}
                      {vencidoGrade(m,hoje) ? <span className="mt-1 inline-block rounded-md bg-red-400/15 px-2 py-1 text-[10px] font-bold text-red-300">VIGÊNCIA VENCIDA</span> : m.vigencia_inicio && m.vigencia_inicio>hoje && m.status_grade!=='removido' ? <span className="mt-1 inline-block rounded-md bg-blue-400/10 px-2 py-1 text-[10px] font-bold text-blue-300">VIGÊNCIA FUTURA</span> : null}
                    </td>
                    <td className="px-4 py-4 text-xs tabular-nums text-white/75">{m.duracao_segundos === null ? '—' : `${m.duracao_segundos}s`}</td>
                    <td className="px-4 py-3">
                      <select aria-label={'Situação na grade: ' + m.titulo} value={m.status_grade ?? ''}
                        disabled={!administrador || !podeEditarMaterial || salvando} onChange={e => void atualizarStatus(m, 'status_grade', e.target.value ? e.target.value as StatusGrade : null)}
                        style={{borderColor:catalogoStatus.find(s=>s.grupo==='grade'&&s.valor===m.status_grade)?.cor_hex+'66'}} className="w-full min-w-0 rounded-lg border border-white/10 bg-[#050505] px-2 py-2 text-xs text-white/85 outline-none focus:border-[#e2fa00]/50 disabled:opacity-55">
                        <option value="">Sem classificação</option>
                        {opcoesStatus(catalogoStatus,'grade',m.status_grade).map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select aria-label={'Status de produção: ' + m.titulo} value={m.status_producao ?? ''}
                        disabled={!administrador || !podeEditarMaterial || salvando} onChange={e => void atualizarStatus(m, 'status_producao', e.target.value ? e.target.value as StatusProducao : null)}
                        style={{borderColor:catalogoStatus.find(s=>s.grupo==='producao'&&s.valor===m.status_producao)?.cor_hex+'66'}} className="w-full min-w-0 rounded-lg border border-white/10 bg-[#050505] px-2 py-2 text-xs text-white/85 outline-none focus:border-[#e2fa00]/50 disabled:opacity-55">
                        <option value="">Sem classificação</option>
                        {opcoesStatus(catalogoStatus,'producao',m.status_producao).map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-4 text-xs">
                      {m.link_externo
                        ? <a href={m.link_externo} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-[#e2fa00] hover:underline">Abrir arquivo <ArrowUpRight size={13} /></a>
                        : <span className="text-white/35">Sem link</span>}
                    </td>
                    <td className="px-3 py-3">
                      {administrador&&!modoDemo&&m.status_grade!=='removido'?<button type="button" disabled={salvando} aria-label={'Alterar responsável de '+m.titulo} aria-expanded={materialAtribuir?.material.id===m.id} onClick={e=>abrirAtribuicao(m,e.currentTarget)} className="flex w-full min-w-0 items-center gap-2 rounded-lg px-1 py-1 text-left hover:bg-white/5 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#e2fa00] disabled:opacity-50">{responsaveisGrade[m.id]?<><Avatar id={responsaveisGrade[m.id].usuario_id} nome={responsaveisGrade[m.id].nome} tamanho={30}/><span className="min-w-0 flex-1 break-words text-xs font-semibold leading-tight text-white/85">{responsaveisGrade[m.id].nome}</span></>:<span className="min-w-0 flex-1 text-[11px] text-white/45">{erroResponsaveis?'Indisponível':'Sem responsável'}</span>}<ChevronDown size={13} className="shrink-0 text-white/35"/></button>:responsaveisGrade[m.id]?<div className="flex min-w-0 items-center gap-2" title={responsaveisGrade[m.id].nome}><Avatar id={responsaveisGrade[m.id].usuario_id} nome={responsaveisGrade[m.id].nome} tamanho={30}/><span className="min-w-0 break-words text-xs font-semibold leading-tight text-white/85">{responsaveisGrade[m.id].nome}</span></div>:<span className="text-[11px] text-white/35">{erroResponsaveis?'Indisponível':'Sem responsável'}</span>}
                    </td>
                    <td className="px-3 py-4 text-center">
                      {(podeEditar||podeEditarMaterial||podeExcluirIndividual||podeSolicitarExclusao) ? <div className="flex items-center justify-center gap-1.5">
                        {podeEditarMaterial&&<button type="button" disabled={salvando} onClick={() => abrirMaterial('editar', m)}
                          title={'Editar ' + m.titulo} aria-label={'Editar ' + m.titulo}
                          className="rounded-lg border border-white/10 p-2 text-white/70 transition hover:border-blue-400/50 hover:bg-blue-400/10 hover:text-blue-200 disabled:opacity-40"><Pencil size={15} /></button>}
                        {podeEditar&&<button type="button" disabled={salvando} onClick={() => abrirMaterial('duplicar', m)}
                          title={'Duplicar ' + m.titulo} aria-label={'Duplicar ' + m.titulo}
                          className="rounded-lg border border-white/10 p-2 text-white/70 transition hover:border-[#e2fa00]/50 hover:bg-[#e2fa00]/10 hover:text-[#e2fa00] disabled:opacity-40"><Copy size={15} /></button>}
                        {administrador && !modoDemo && m.status_grade!=='removido' && <button type="button" disabled={salvando} title="Atribuir responsável" aria-label={'Atribuir '+m.titulo} onClick={e=>abrirAtribuicao(m,e.currentTarget)} className="rounded-lg border border-white/10 p-2 text-white/70 hover:border-[#e2fa00]/50 hover:text-[#e2fa00]"><UserRound size={15}/></button>}
                        {(podeExcluirIndividual || podeSolicitarExclusao) && <button type="button" disabled={salvando} onClick={() => solicitarExclusao(m)}
                          title={(podeSolicitarExclusao?'Solicitar exclusão de ':'Excluir ') + m.titulo} aria-label={(podeSolicitarExclusao?'Solicitar exclusão de ':'Excluir ') + m.titulo}
                          className="rounded-lg border border-white/10 p-2 text-white/70 transition hover:border-red-400/50 hover:bg-red-400/10 hover:text-red-300 disabled:opacity-40"><Trash2 size={15} /></button>}
                      </div> : <span className="text-xs text-white/35">Leitura</span>}
                    </td>
                  </tr>)}
                  </Fragment>)}
                  {!itens.length && <tr><td colSpan={8} className="px-5 py-9 text-center text-sm text-white/45">Nenhum material nesta seção.</td></tr>}
                </tbody>
              </table>
            </div>}
          </section>
        })}
        {!carregando && !secoesVisiveis.length && <div className="rounded-xl border border-dashed border-white/15 bg-[#1f1f1f] p-12 text-center text-sm text-white/50">Nenhuma seção ou material encontrado.</div>}
        </div>
      </section>
      <p className="mt-8 text-center text-xs text-white/30">SCC Produção · {modoDemo ? 'Protótipo local' : 'Ambiente de desenvolvimento protegido'}</p>

      </div>}
      {semPermissaoCodigo&&dialogo&&createPortal(<div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"><section role="alertdialog" aria-modal="true" aria-label="Sem permissão para editar código" className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#1f1f1f] p-6 text-center shadow-2xl"><div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300"><LockKeyhole size={25}/></div><h2 className="text-lg font-bold scc-ux-section-title">Sem permissão</h2><p className="mt-3 text-sm leading-6 text-white/65 scc-ux-subtitle">O código do material é definido exclusivamente pelo OPEC, pelos coordenadores ou pelo ADM Desenvolvedor. Você pode continuar o cadastro normalmente.</p><button type="button" onClick={()=>setSemPermissaoCodigo(false)} className="mt-5 w-full rounded-xl bg-[#e2fa00] px-4 py-3 text-sm font-bold text-black">Entendi</button></section></div>,document.body)}
      {materialAtribuir&&administrador&&<AtribuirMaterial key={materialAtribuir.material.id} material={materialAtribuir.material} ancora={materialAtribuir.ancora} fechar={()=>setMaterialAtribuir(null)} aoSalvar={pessoa=>{const id=materialAtribuir.material.id;setResponsaveisGrade(v=>{const novo={...v};if(pessoa)novo[id]={usuario_id:pessoa.id,nome:pessoa.nome};else delete novo[id];return novo});setMaterialAtribuir(v=>v?.material.id===id?null:v);setRevisaoResponsaveis(n=>n+1)}}/>}
      {dialogo && createPortal(<div className="scc-modal-backdrop fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-black/85 p-2 backdrop-blur-md sm:p-4" role="presentation">
        <section role="dialog" aria-modal="true" aria-labelledby="titulo-formulario" className="scc-material-form flex max-h-[calc(100dvh-16px)] w-full max-w-[840px] min-h-0 flex-col overflow-hidden rounded-[22px] border border-white/15 bg-[#1f1f1f] shadow-2xl sm:max-h-[calc(100dvh-32px)]">
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-7 sm:py-4">
            <div>
              <p className="mb-2 text-[11px] font-bold tracking-widest text-[#e2fa00]">CENTRAL DE MATERIAIS</p>
              <h2 id="titulo-formulario" className="text-lg font-extrabold leading-tight sm:text-2xl scc-ux-section-title">{dialogo.modo === 'novo' ? (podeEnviar ? 'Enviar material para aprovação' : 'Novo material') : dialogo.modo === 'editar' ? 'Editar material' : 'Duplicar material'}</h2>
              {dialogo.modo === 'duplicar' && <p className="mt-2 text-xs leading-5 text-white/55">Os dados foram copiados. Escolha um código exclusivo. A nova cópia começa aguardando entrada e gravação.</p>}
            </div>
            <button type="button" aria-label="Fechar formulário" disabled={salvando||catalogoOcupado} onClick={() => { setDialogo(null); setErro('') }} className="rounded-lg border border-white/15 p-2 text-white/60 hover:text-white"><X size={20} /></button>
          </div>
          <form onSubmit={e => void salvarFormulario(e)} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-7 sm:py-5" style={{scrollbarGutter:"stable"}}>
            <fieldset disabled={salvando||!!estadoEnvio} className="grid min-w-0 gap-3 sm:grid-cols-2 sm:gap-4">
            {usarPadrao&&reaproveitouDados&&<div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-3 py-2.5"><p className="text-xs leading-5 text-white/65"><span className="font-semibold text-white/85">Dados do último envio reaproveitados.</span> Confira a seção, o destino e a duração antes de enviar.</p><button type="button" disabled={!!uploadConcluido||catalogoOcupado} onClick={limparPreferenciasMaterial} className="shrink-0 text-xs font-semibold text-[#e2fa00] hover:underline disabled:opacity-40">Limpar preenchimento</button></div>}
            <div className="min-w-0"><div className="flex flex-wrap items-start justify-between gap-x-2"><label htmlFor="material-secao" className={rotulo}>Seção <span className="text-[#e2fa00]">*</span></label>{podeCategorias&&<button type="button" disabled={salvando||catalogoOcupado} onClick={()=>{setAdicionarSecaoModal(v=>!v);setErroSecaoModal('')}} className="inline-flex items-center gap-1 text-xs font-bold text-blue-400 hover:text-blue-300 disabled:opacity-40">{adicionarSecaoModal?'Fechar cadastro':<><Plus size={13}/> Adicionar seção</>}</button>}</div>
              <select id="material-secao" className={campo} required onInvalid={e=>{e.preventDefault();erroScc('Selecione uma seção para o material.','Campo obrigatório')}} value={formulario.secao_id} onChange={e => mudar('secao_id', e.target.value)}>
                <option value="" disabled>Selecione uma seção</option>
                {secoes.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
              {podeCategorias&&adicionarSecaoModal&&<div className="mt-3 space-y-3 rounded-xl border border-blue-400/20 bg-[#111] p-3">
                <p className="text-xs font-bold text-white/70">Criar nova seção da grade</p>
                <div className="flex flex-wrap gap-2">
                  <input aria-label="Nome da nova seção no formulário" value={nomeSecaoModal} maxLength={100} onChange={e=>{setNomeSecaoModal(e.target.value);setErroSecaoModal('')}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void salvarNovaSecao(nomeSecaoModal,true)}}} placeholder="EX.: PROMOCIONAIS" className={campo+' min-w-0 flex-1'}/>
                  <button type="button" disabled={salvando||catalogoOcupado||nomeSecaoModal.trim().length<2} onClick={()=>void salvarNovaSecao(nomeSecaoModal,true)} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"><Plus size={14}/> Adicionar</button>
                </div>
                {erroSecaoModal&&<p role="alert" className="text-xs text-red-300">{erroSecaoModal}</p>}
                <p className="text-[11px] leading-5 text-white/45">A seção será criada e selecionada automaticamente, sem perder o preenchimento atual.</p>
              </div>}
            </div>
            <div><label htmlFor="material-codigo" className={rotulo}>Código</label>
              <div className="relative">{podeCodigo?<input id="material-codigo" className={campo} maxLength={20} value={formulario.codigo} onChange={e => mudar('codigo', e.target.value)} placeholder="0001" />:<button id="material-codigo" type="button" aria-label="Código: sem permissão de edição" onClick={()=>setSemPermissaoCodigo(true)} className={campo+' flex items-center justify-between gap-2 text-left text-white/40'}><span>{formulario.codigo||'Restrito ao OPEC e coordenação'}</span><LockKeyhole size={16} className="shrink-0 text-white/45"/></button>}</div>
            </div>
            <div className="sm:col-span-2">{usarPadrao?<div className="rounded-xl border border-white/10 bg-black/20 p-4">
                <h3 className="mb-3 text-sm font-bold">Identificação do material</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="min-w-0"><div className="flex flex-wrap items-start justify-between gap-x-2"><label htmlFor="nome-tipo" className={rotulo}>Tipo de material</label>{administrador&&!uploadConcluido&&<button type="button" disabled={catalogoOcupado} onClick={()=>setGerenciarCatalogo(v=>v==="tipo"?null:"tipo")} className="text-xs font-bold text-blue-400 hover:text-blue-300 disabled:opacity-40">{gerenciarCatalogo==="tipo"?"Fechar gerenciamento":"Gerenciar tipos"}</button>}</div><select id="nome-tipo" required value={tipoNome} disabled={catalogoNomeCarregando||!!uploadConcluido||catalogoOcupado} onChange={e=>{setTipoNome(e.target.value);setDestinoNome('');setGerenciarCatalogo(null)}} className={campo}><option value="">Selecione um tipo</option>{tiposNome.map(t=><option key={t.codigo} value={t.codigo}>{t.codigo} — {t.nome}</option>)}</select>{administrador&&gerenciarCatalogo==="tipo"&&!uploadConcluido&&<GerenciarCatalogoMaterial modo="tipo" tipo="" aoOcupar={setCatalogoOcupado} aoAlterar={()=>setRevisaoCatalogo(n=>n+1)} aoSelecionar={id=>{setTipoNome(id);setDestinoNome("")}}/>}</div>
                  <div><label htmlFor="nome-complemento" className={rotulo}>Complemento <span className="text-[#e2fa00]">*</span></label><input id="nome-complemento" required onInvalid={e=>{e.preventDefault();erroScc('Informe o complemento do material antes de continuar.','Campo obrigatório')}} disabled={!!uploadConcluido} value={complementoNome} maxLength={80} onChange={e=>setComplementoNome(e.target.value.toUpperCase())} placeholder="EX.: INSTITUCIONAL, EP02, CURIOSIDADE" className={campo}/></div>
                  <div className="sm:col-span-2 min-w-0"><div className="flex flex-wrap items-start justify-between gap-x-2"><label htmlFor="nome-destino" className={rotulo}>{tipoNome==='CALHAU'?'Série do calhau':'Programa ou produto'}</label>{administrador&&tiposNome.some(t=>t.codigo===tipoNome)&&!uploadConcluido&&<button type="button" disabled={catalogoOcupado} onClick={()=>setGerenciarCatalogo(v=>v==="destino"?null:"destino")} className="text-xs font-bold text-blue-400 hover:text-blue-300 disabled:opacity-40">{gerenciarCatalogo==="destino"?"Fechar gerenciamento":"Gerenciar destinos"}</button>}</div><select id="nome-destino" required value={destinoNome} disabled={catalogoNomeCarregando||!!uploadConcluido||catalogoOcupado} onChange={e=>{const id=e.target.value;setDestinoNome(id);const d=destinosNome.find(x=>x.id===id);const sec=d&&secoes.find(x=>normalizeName(x.nome)===normalizeName(d.nome));if(sec)mudar('secao_id',sec.id)}} className={campo}><option value="">Selecione um destino</option>{destinosNome.filter(d=>d.tipo===tipoNome).map(d=><option key={d.id} value={d.id}>{d.nome}</option>)}</select>{administrador&&gerenciarCatalogo==="destino"&&tiposNome.some(t=>t.codigo===tipoNome)&&!uploadConcluido&&<GerenciarCatalogoMaterial modo="destino" tipo={tipoNome} aoOcupar={setCatalogoOcupado} aoAlterar={()=>setRevisaoCatalogo(n=>n+1)} aoSelecionar={setDestinoNome}/>}</div>
                </div>
                {catalogoNomeErro&&<p role="alert" className="mt-3 text-xs text-red-300">{catalogoNomeErro}</p>}
                {!catalogoNomeCarregando&&!catalogoNomeErro&&tipoNome&&!destinosNome.some(d=>d.tipo===tipoNome)&&<p className="mt-3 text-xs text-amber-300">Nenhum destino ativo neste tipo. Solicite o cadastro à coordenação ou utilize Gerenciar destinos.</p>}
                <p className="mt-4 text-xs font-semibold text-white/55">Prévia do nome padronizado</p><div className="mt-2 break-all rounded-lg bg-[#050505] p-3 font-mono text-xs font-bold text-[#e2fa00]">{tituloPadrao?tituloPadrao+'.mp4':'Preencha os campos para gerar o nome'}</div>
              </div>:<><label htmlFor="material-titulo" className={rotulo}>Título</label>
              <input id="material-titulo" className={campo} required minLength={2} maxLength={180} value={formulario.titulo} onChange={e => mudar('titulo', e.target.value)} /></>}
            </div>
            <div><label htmlFor="material-duracao" className={rotulo}>Duração em segundos</label>
              <input id="material-duracao" disabled={!!uploadConcluido} className={campo} type="text" inputMode="numeric" pattern="[0-9]*" maxLength={5} autoComplete="off" value={formulario.duracao_segundos} onChange={e => {if (/^[0-9]{0,5}$/.test(e.target.value)) mudar('duracao_segundos', e.target.value)}} />
            </div>
            <CampoData portal label="Início da vigência (opcional)" value={formulario.vigencia_inicio} max={formulario.vigencia_fim||undefined} disabled={Boolean(dialogo.original && dialogo.modo==='editar' && vencidoGrade(dialogo.original,hoje) && !administrador)} onChange={v=>mudar('vigencia_inicio',v)}/>
            <CampoData portal label="Fim da vigência (opcional)" value={formulario.vigencia_fim} min={formulario.vigencia_inicio||undefined} alinhar="right" disabled={Boolean(dialogo.original && dialogo.modo==='editar' && vencidoGrade(dialogo.original,hoje) && !administrador)} onChange={v=>mudar('vigencia_fim',v)}/>
            {dialogo.original && dialogo.modo==='editar' && vencidoGrade(dialogo.original,hoje) && administrador && <p className="sm:col-span-2 rounded-xl bg-amber-400/10 p-3 text-xs text-amber-200">Para renovar o material vencido, informe uma nova data final e substitua o link pelo arquivo atualizado.</p>}
            <div><label htmlFor="material-grade" className={rotulo}>Situação na grade</label>
              <select id="material-grade" disabled={!administrador} title={!administrador?"Restrito à coordenação e ADM":undefined} className={campo+" disabled:!opacity-70"} value={formulario.status_grade} onChange={e => mudar('status_grade', e.target.value as StatusGrade)}>
                <option value="">Sem classificação</option>
                {opcoesStatus(catalogoStatus,'grade',formulario.status_grade).map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <div><label htmlFor="material-producao" className={rotulo}>Status de produção</label>
              <select id="material-producao" disabled={!administrador} title={!administrador?"Restrito à coordenação e ADM":undefined} className={campo+" disabled:!opacity-70"} value={formulario.status_producao} onChange={e => mudar('status_producao', e.target.value as StatusProducao)}>
                <option value="">Sem classificação</option>
                {opcoesStatus(catalogoStatus,'producao',formulario.status_producao).map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            {!administrador&&<p className="sm:col-span-2 flex items-center gap-2 text-xs text-white/45"><LockKeyhole size={13}/> Somente coordenadores e ADM podem alterar a situação na grade e o status de produção.</p>}
            <div><label htmlFor="material-link" className={rotulo}>Link do arquivo (HTTPS)</label>
              <input id="material-link" required={podeEnviar&&dialogo.modo==='novo'&&!videoMaterial} readOnly={!!videoMaterial} type="url" className={campo} placeholder={videoMaterial?"Preenchido automaticamente após o upload":"https://..."} value={formulario.link_externo} onChange={e => mudar('link_externo', e.target.value)} />
            </div>
            <div className="sm:col-span-2"><label htmlFor="material-observacoes" className={rotulo}>Observações</label>
              <textarea id="material-observacoes" rows={3} maxLength={4000} className={campo} value={formulario.observacoes} onChange={e => mudar('observacoes', e.target.value)} />
            </div>
            {podeEnviar && dialogo.modo==='novo' && <label className="sm:col-span-2 flex items-start gap-3 rounded-xl border border-white/10 p-3 text-sm text-white/70"><input type="checkbox" checked={confirmouRevisao} onChange={e=>setConfirmouRevisao(e.target.checked)} className="mt-1 accent-[#e2fa00]"/> Confirmo que o material foi revisado internamente e está pronto para conferência técnica.</label>}
            {usarPadrao&&<div className="sm:col-span-2 rounded-xl border border-white/10 bg-[#171717] p-4">
              <h3 className="flex items-center gap-2 text-sm font-bold"><UploadCloud size={19} className="text-blue-400"/> Enviar vídeo ao Google Drive</h3>
              <p className="mt-2 text-xs leading-5 text-white/55">Selecione o MP4 original. O vídeo será guardado na fila local e enviado ao Drive automaticamente, sem bloquear os próximos cadastros.</p>
              {!uploadConcluido&&<label className="mt-3 block cursor-pointer rounded-xl border border-dashed border-blue-400/35 bg-blue-400/5 p-4 text-center">
                <UploadCloud size={24} className="mx-auto text-blue-400"/>
                <span className="mt-2 block break-all text-sm font-semibold">{videoMaterial?videoMaterial.name:'Selecionar vídeo MP4 original'}</span>
                {videoMaterial&&<span className="mt-1 block text-xs text-white/50">{(videoMaterial.size/1024/1024).toFixed(1)} MB</span>}
                <input key={chaveVideo} type="file" accept=".mp4,video/mp4" aria-label="Selecionar vídeo MP4 original" className="mt-3 block w-full text-xs text-white/60 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-600 file:px-3 file:py-2 file:font-bold file:text-white" onChange={e=>{const f=e.target.files?.[0];if(!f)return;if(!f.name.toLowerCase().endsWith('.mp4')||f.size<=0){setErro('Selecione um vídeo MP4 válido.');e.target.value='';return}setVideoMaterial(f);setProgressoVideo(0);setDataNome(dataLocal());setErro('');mudar('link_externo','')}}/>
              </label>}
              {videoMaterial&&!uploadConcluido&&!salvando&&<button type="button" onClick={()=>{setVideoMaterial(null);setChaveVideo(n=>n+1);setProgressoVideo(0)}} className="mt-2 text-xs font-semibold text-white/55 hover:text-white">Remover arquivo</button>}
              {destinoPadrao&&!destinoPadrao.drive_folder_id&&<p className="mt-3 text-xs text-amber-300">Este destino ainda não possui pasta vinculada. Vincule em Gerenciar destinos ou use um link existente.</p>}
              {uploadConcluido&&<div className="mt-3 rounded-lg bg-emerald-500/10 p-3 text-xs text-emerald-300"><Check size={15} className="mr-1 inline"/> Vídeo enviado ao Drive. <a href={uploadConcluido.url} target="_blank" rel="noopener noreferrer" className="underline">Abrir arquivo</a><p className="mt-1 break-all">{uploadConcluido.nome}</p><p className="mt-1">Se o cadastro falhar, tente novamente sem reenviar o vídeo.</p></div>}
              {!videoMaterial&&<p className="mt-2 text-xs text-white/40">Se o vídeo já estiver no Drive, basta informar seu link no campo acima.</p>}
            </div>}
            </fieldset>
            </div>
            <div className="shrink-0 border-t border-white/10 bg-[#1f1f1f] px-4 py-3 sm:px-7 sm:py-4">
              {erro && <p role="alert" className="mb-2 max-h-20 overflow-y-auto rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-200">{erro}</p>}
              <div className="flex flex-wrap justify-end gap-2 sm:gap-3">
              <button type="button" disabled={salvando||catalogoOcupado} onClick={() => { setDialogo(null); setErro('') }} className="flex-1 rounded-xl border border-white/15 px-3 py-3 text-sm font-bold text-white/70 sm:flex-none sm:px-5">Cancelar</button>
              <button type="submit" disabled={salvando||catalogoOcupado||catalogoNomeCarregando} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#e2fa00] px-3 py-3 text-sm font-extrabold text-black disabled:opacity-50 sm:flex-none sm:px-6">
                <Check size={16} /> {enviandoVideo ? 'Enviando '+progressoVideo+'%' : salvando ? 'Salvando...' : videoMaterial&&usarPadrao&&!uploadConcluido ? 'Adicionar à fila de uploads' : dialogo.modo === 'editar' ? 'Salvar alterações' : dialogo.modo === 'duplicar' ? 'Criar cópia' : podeEnviar ? 'Enviar para aprovação' : 'Cadastrar material'}
              </button>
              </div>
            </div>
          </form>
        </section>
      </div>,document.body)}

      {estadoEnvio&&<EnvioMaterialModal estado={estadoEnvio} progresso={progressoVideo} titulo={tituloEnvio} aprovacao={podeEnviar} arquivoEnviado={!!uploadConcluido} mensagem={mensagemEnvio} aoOutro={enviarOutroMaterial} aoFinalizar={finalizarEnvio} aoTentar={()=>{setEstadoEnvio(null);void salvarFormulario()}} aoVoltar={()=>setEstadoEnvio(null)}/>}
      {exclusaoSecao && (() => {
        const origem = exclusaoSecao.secao
        const itensOrigem = materiais.filter(m => m.secao_id === origem.id)
        const opcoesDestino = secoes.filter(s => s.id !== origem.id)
        const colisao = destinoSecao && itensOrigem.some(m => materiais.some(outro =>
          outro.secao_id === destinoSecao && m.codigo !== null && outro.codigo === m.codigo))
        const integral=exclusaoSecao.modo==='excluir'
        const quantidadeConfirmada=exclusaoSecao.quantidade??itensOrigem.length
        const quantidadeMudou=!integral&&exclusaoSecao.etapa===2&&quantidadeConfirmada!==itensOrigem.length
        const destinoValido = !quantidadeMudou && (integral || itensOrigem.length === 0 ||
          (opcoesDestino.some(s => s.id === destinoSecao) && !colisao))

        return <div className="scc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-md">
          <section role="alertdialog" aria-modal="true" aria-labelledby="titulo-excluir-secao"
            aria-describedby="descricao-excluir-secao"
            className="w-full max-w-[570px] rounded-[22px] border border-red-400/30 bg-[#1f1f1f] p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <ShieldAlert size={32} className="text-red-400" />
                <p className="mt-4 text-xs font-extrabold uppercase tracking-wider text-red-300">
                  CONFIRMAÇÃO {exclusaoSecao.etapa} DE 2
                </p>
                <h2 id="titulo-excluir-secao" className="mt-2 text-2xl font-extrabold scc-ux-section-title">Excluir seção?</h2>
              </div>
              <button type="button" disabled={salvando}
                onClick={() => { setExclusaoSecao(null); setErro(''); setConfirmacaoSecao('') }}
                className="rounded-lg border border-white/15 p-2 text-white/60 transition hover:text-white disabled:opacity-40"
                aria-label="Fechar exclusão de seção"><X size={18}/></button>
            </div>
            <div className="mt-5 rounded-xl border border-white/10 bg-[#141414] p-4">
              <p className="break-words text-sm font-bold text-white">{origem.nome}</p>
              <p className="mt-1 text-xs text-white/50">
                {quantidadeConfirmada} {quantidadeConfirmada === 1 ? 'material cadastrado' : 'materiais cadastrados'}
              </p>
            </div>

            <p id="descricao-excluir-secao" className="mt-5 text-sm leading-6 text-white/65">
              {exclusaoSecao.etapa === 1
                ? itensOrigem.length > 0
                  ? 'Escolha o que deve acontecer com os materiais desta seção.'
                  : 'Não há materiais visíveis na grade. Você também pode conferir e cancelar solicitações em aberto nesta seção.'
                : integral ? 'A seção e todos os materiais listados serão excluídos da grade permanentemente. Digite o nome exato para confirmar.' : 'Para confirmar a exclusão, digite o nome exato da seção abaixo.'}
            </p>

            {<div className="mt-5 space-y-2">
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/15 bg-[#141414] p-3 text-sm"><input type="radio" name="modo-exclusao-secao" checked={!integral} disabled={salvando||exclusaoSecao.etapa===2} onChange={()=>setExclusaoSecao(v=>v&&({...v,modo:'transferir'}))} className="mt-1 accent-[#e2fa00]"/><span><strong className="block">Transferir materiais</strong><span className="mt-1 block text-xs text-white/55">Mover todos para outra seção e excluir apenas a seção atual.</span></span></label>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-red-400/30 bg-red-400/5 p-3 text-sm"><input type="radio" name="modo-exclusao-secao" checked={integral} disabled={salvando||exclusaoSecao.etapa===2||!podeExcluirIndividual} onChange={()=>{setDestinoSecao('');setExclusaoSecao(v=>v&&({...v,modo:'excluir'}))}} className="mt-1 accent-red-400"/><span><strong className="block text-red-200">Excluir seção e todos os materiais</strong><span className="mt-1 block text-xs text-white/55">Remove todos os materiais da grade e cancela as solicitações em aberto vinculadas. Arquivos no Drive e histórico serão preservados.</span></span></label>
            </div>}
            {integral&&exclusaoSecao.etapa===2&&<div className="mt-4 rounded-xl border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200"><strong>{quantidadeConfirmada} materiais serão excluídos e {exclusaoSecao.pendencias??0} solicitações em aberto serão canceladas.</strong><p className="mt-2 text-xs">Os colaboradores serão notificados. O histórico de produtividade e os arquivos no Drive permanecem.</p></div>}
            {quantidadeMudou&&<p role="alert" className="mt-3 text-sm text-amber-300">A quantidade de materiais mudou. Cancele e abra a confirmação novamente.</p>}
            {itensOrigem.length > 0 && !integral && <div className="mt-5">
              <label htmlFor="destino-exclusao-secao" className={rotulo}>Transferir materiais para</label>
              <select id="destino-exclusao-secao" value={destinoSecao}
                disabled={salvando || exclusaoSecao.etapa === 2}
                onChange={e => setDestinoSecao(e.target.value)}
                className={campo}>
                <option value="">Selecione outra seção...</option>
                {opcoesDestino.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
              {opcoesDestino.length === 0 && <p className="mt-2 text-xs text-amber-300">
                Crie outra seção antes de excluir esta.
              </p>}
              {Boolean(colisao) && <p role="alert" className="mt-2 text-xs leading-5 text-amber-300">
                Existem códigos repetidos no destino. Altere os códigos dos materiais antes de transferir.
              </p>}
            </div>}

            {exclusaoSecao.etapa === 2 && <div className="mt-5">
              <label htmlFor="confirmar-nome-secao" className={rotulo}>
                Digite exatamente: <strong className="text-white">{origem.nome}</strong>
              </label>
              <input id="confirmar-nome-secao" type="text" autoComplete="off" spellCheck={false}
                value={confirmacaoSecao} onChange={e => setConfirmacaoSecao(e.target.value)}
                className={campo} />
            </div>}

            {erro && <p role="alert" className="mt-5 rounded-xl border border-red-400/25 bg-red-400/10 p-3 text-sm text-red-200">{erro}</p>}
            <div className="mt-7 flex flex-wrap justify-end gap-3">
              <button type="button" disabled={salvando}
                onClick={() => { setExclusaoSecao(null); setConfirmacaoSecao(''); setErro('') }}
                className="rounded-xl border border-white/15 px-5 py-3 text-sm font-bold text-white/70">
                Cancelar
              </button>
              {exclusaoSecao.etapa === 1
                ? <button type="button" disabled={!destinoValido || salvando}
                    onClick={() => void prepararExclusaoSecao()}
                    className="rounded-xl border border-red-400/50 px-5 py-3 text-sm font-bold text-red-200 transition hover:bg-red-400/10 disabled:cursor-not-allowed disabled:opacity-35">
                    Continuar para confirmação
                  </button>
                : <button type="button" disabled={salvando || confirmacaoSecao !== origem.nome || !destinoValido}
                    onClick={() => void confirmarExclusaoSecao()}
                    className="inline-flex items-center gap-2 rounded-xl bg-red-500 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-35">
                    <Trash2 size={16}/>{salvando ? 'Processando...' : integral?'Excluir seção e materiais':'Excluir seção com segurança'}
                  </button>}
            </div>
          </section>
        </div>
      })()}

      {exclusao && <div className="scc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-md">
        <section role="alertdialog" aria-modal="true" aria-labelledby="titulo-excluir" aria-describedby="descricao-excluir"
          className="w-full max-w-[530px] rounded-[22px] border border-red-500/35 bg-[#1b1718] p-6 shadow-2xl sm:p-8">
          <ShieldAlert size={34} className="text-red-400" />
          <p className="mt-4 text-xs font-bold uppercase tracking-[.14em] text-red-300">CONFIRMAÇÃO {exclusao.etapa} DE 2</p>
          <h2 id="titulo-excluir" className="mt-2 text-2xl font-extrabold scc-ux-section-title">{podeSolicitarExclusao?'Solicitar exclusão?':'Excluir permanentemente?'}</h2>
          <p id="descricao-excluir" className="mt-4 text-sm leading-6 text-white/65">
            {exclusao.etapa === 1
              ? (podeSolicitarExclusao ? 'O material será retirado da grade e ficará pendente de decisão do coordenador. Nenhum arquivo será apagado agora.' : 'Você está prestes a excluir este material do banco. A ação é irreversível. O histórico de auditoria será preservado.')
              : 'Para confirmar, digite exatamente o código (ou o título, caso não exista código) do material abaixo.'}
          </p>
          <div className="mt-5 rounded-xl border border-white/10 bg-black/25 p-4">
            <p className="break-words text-sm font-semibold text-white">{exclusao.material.titulo}</p>
            <p className="mt-2 text-xs text-white/55">Seção: {nomeSecaoExclusao ?? '—'}</p>
            <p className="mt-1 font-mono text-sm font-bold text-red-300">{exclusao.material.codigo ? `Código: ${exclusao.material.codigo}` : 'Sem código — confirmar pelo título'}</p>
          </div>
          {podeSolicitarExclusao && <label className="mt-4 block text-xs text-white/65">Motivo da exclusão (obrigatório)<textarea value={motivoExclusao} onChange={e=>setMotivoExclusao(e.target.value)} rows={3} maxLength={2000} className={campo+' mt-2'}/></label>}
          {exclusao.etapa === 2 && <div className="mt-5">
            <label className={rotulo} htmlFor="confirmacao-exclusao">Digite {exclusao.material.codigo ? 'o código' : 'o título'}: {exclusao.material.codigo ?? exclusao.material.titulo}</label>
            <input id="confirmacao-exclusao" autoComplete="off" spellCheck={false}
              value={confirmacao} onChange={e => setConfirmacao(e.target.value)} className={campo} />
          </div>}
          {erro && <p role="alert" className="mt-4 rounded-xl bg-red-400/10 p-3 text-xs text-red-200">{erro}</p>}
          <div className="mt-7 flex flex-wrap justify-end gap-3">
            <button type="button" disabled={salvando} onClick={() => { setExclusao(null); setConfirmacao(''); setErro('') }}
              className="rounded-xl border border-white/15 px-5 py-3 text-sm font-bold text-white/75">Cancelar</button>
            {exclusao.etapa === 1
              ? <button type="button" onClick={() => setExclusao({ ...exclusao, etapa: 2 })}
                  className="rounded-xl border border-red-400/45 px-5 py-3 text-sm font-bold text-red-200 hover:bg-red-400/10">Continuar para confirmação</button>
              : <button type="button" disabled={salvando || (podeSolicitarExclusao && motivoExclusao.trim().length<3) || confirmacao !== (exclusao.material.codigo ?? exclusao.material.titulo)}
                  onClick={() => void confirmarExclusao()}
                  className="inline-flex items-center gap-2 rounded-xl bg-red-500 px-5 py-3 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-35">
                  <Trash2 size={16}/>{salvando ? 'Processando...' : podeSolicitarExclusao ? 'Enviar solicitação' : 'Excluir definitivamente'}
                </button>}
          </div>
        </section>
      </div>}
    </main>
  )
}
