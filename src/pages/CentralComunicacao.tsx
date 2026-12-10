import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Bell, Mail, Megaphone, History, Settings, Workflow, FileText, ArrowRight, RefreshCw, LockKeyhole } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { modoDemo, supabase } from '../lib/supabase'
import EditorModelosEmail from '../components/EditorModelosEmail'
import AutomacoesComunicacao from '../components/AutomacoesComunicacao'
import AuditoriaEmail, { type ResumoEmail } from '../components/AuditoriaEmail'
import ComunicadosAvancados from '../components/ComunicadosAvancados'

const abas = [
  { id: 'automacoes', titulo: 'Automações', descricao: 'Duplo envio, exceções e responsáveis por aprovação.', Icone: Workflow, versao: 'V7.8' },
  { id: 'modelos', titulo: 'Modelos de mensagens', descricao: 'Personalização, variáveis e prévia dos e-mails.', Icone: FileText, versao: 'V7.2' },
  { id: 'comunicados', titulo: 'Comunicados', descricao: 'Comunicados por pessoa, setor, cargo e canal.', Icone: Megaphone, versao: 'V7.5' },
  { id: 'historico', titulo: 'Histórico', descricao: 'Consulte os avisos publicados e acompanhe os canais.', Icone: History, versao: 'V7.4' },
  { id: 'configuracoes', titulo: 'Configurações', descricao: 'Infraestrutura e segurança da comunicação.', Icone: Settings, versao: 'V7.3' },
] as const

const alvos = { todos: 'Todos os colaboradores', producao: 'Produção', opec: 'OPEC', master: 'Master' } as const
type Alvo = keyof typeof alvos
type Aviso = { id: string; titulo: string; mensagem: string; alvo: string; criado_em: string }
type Indicadores = { avisos: number; pessoais: number; naoLidas: number }
const painel = 'rounded-2xl border border-white/10 bg-[#1f1f1f] p-4 sm:p-6'

const botao = 'inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-white/75 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#e2fa00] disabled:opacity-40'

function dataLocal(data: string) {
  return new Date(data).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
}

export default function CentralComunicacao() {
  const { perfil } = useAuth()
  const { search } = useLocation()
  const aba = abas.find(item => item.id === new URLSearchParams(search).get('aba'))
  const administrador = Boolean(!modoDemo && perfil?.ativo && perfil.papel === 'admin' && perfil.troca_senha_pendente === false)
  const usuarioId = perfil?.id
  const [indicadores, setIndicadores] = useState<Indicadores | null>(null)
  const [totalAvancados,setTotalAvancados]=useState<number|null>(null)
  const [resumoEmail, setResumoEmail] = useState<ResumoEmail | null>(null)
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const carregar = useCallback(async (valido: () => boolean = () => true) => {
    if (!administrador || !usuarioId || !supabase) return
    setCarregando(true)
    setErro('')
    try {
      const db = supabase
      const [total, pessoais, naoLidas, recentes, email, avancados] = await Promise.all([
        db.from('avisos_central').select('id', { count: 'exact', head: true }),
        db.from('notificacoes_central').select('id', { count: 'exact', head: true }).eq('usuario_id', usuarioId),
        db.from('notificacoes_central').select('id', { count: 'exact', head: true }).eq('usuario_id', usuarioId).is('lida_em', null),
        db.from('avisos_central').select('id,titulo,mensagem,alvo,criado_em').order('criado_em', { ascending: false }).order('id', { ascending: false }).limit(30),
        db.rpc('scc_email_painel',{p_estado:'todos',p_offset:0,p_limite:0}),
        db.rpc('scc_comunicados_total'),
      ])
      if (!valido()) return
      setResumoEmail(email.error ? null : email.data?.resumo ?? null)
      setTotalAvancados(avancados.error ? null : Number(avancados.data))
      if (total.error || pessoais.error || naoLidas.error || recentes.error || total.count === null || pessoais.count === null || naoLidas.count === null) throw Error('Consulta indisponível')
      setIndicadores({ avisos: total.count, pessoais: pessoais.count, naoLidas: naoLidas.count })
      setAvisos((recentes.data ?? []) as Aviso[])
    } catch {
      if (valido()) { setIndicadores(null); setAvisos([]); setResumoEmail(null); setErro('Não foi possível consultar os indicadores internos. Tente atualizar.') }
    } finally {
      if (valido()) setCarregando(false)
    }
  }, [administrador, usuarioId])

  useEffect(() => {
    let ativo = true
    void carregar(() => ativo)
    return () => { ativo = false }
  }, [carregar])

  if (!administrador) return <section className="scc-fluid-content py-20"><h1 className="text-3xl font-bold scc-ux-title">Acesso restrito</h1><p className="mt-3 text-white/50">Esta área é exclusiva para administradores.</p></section>

  const valor = (n: number | undefined) => carregando ? '…' : n === undefined ? '—' : n.toLocaleString('pt-BR')

  return <main className="scc-fluid-content min-w-0 pb-20 pt-5 sm:pt-10">
    <div className="scc-v8-reveal flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-widest text-[#e2fa00]">Administração · V7.8</p>
        <h1 className="mt-3 text-3xl font-black sm:text-4xl scc-ux-title">Central de Comunicação</h1>
        <p className="mt-3 text-sm leading-6 text-white/55 scc-ux-subtitle">Gerencie a comunicação interna e a infraestrutura de e-mails em um só lugar.</p>
      </div>
      <button type="button" disabled={carregando} onClick={() => void carregar()} className={botao}><RefreshCw size={16} className={carregando ? 'animate-spin' : ''}/> Atualizar</button>
    </div>

    <section aria-label="Canais de comunicação" className="scc-v8-reveal mt-6 grid gap-3 sm:grid-cols-2">
      <article className={painel}><div className="flex items-start gap-3"><span className="rounded-xl bg-[#e2fa00]/10 p-3 text-[#e2fa00]"><Bell size={21}/></span><div className="min-w-0"><h2 className="font-bold">Notificações internas</h2><p className="mt-1 text-xs leading-5 text-white/55">Sino individual e avisos operacionais existentes.</p></div></div></article>
      <article className={painel}><div className="flex items-start gap-3"><span className="rounded-xl bg-white/5 p-3 text-white/70"><Mail size={21}/></span><div className="min-w-0"><h2 className="font-bold">E-mail institucional</h2><p className="mt-1 text-xs leading-5 text-white/55">Gmail API · envio global {resumoEmail ? (resumoEmail.global ? 'habilitado' : 'desativado') : 'não consultado'}. Aceite não confirma entrega.</p></div></div></article>
    </section>

    <section aria-label="Indicadores" className="scc-v8-reveal mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[
        { nome: 'Comunicados publicados', n: valor(indicadores && totalAvancados!==null ? indicadores.avisos+totalAvancados : undefined), detalhe: 'Total institucional' },
        { nome: 'Minhas notificações', n: valor(indicadores?.pessoais), detalhe: 'Somente sua conta' },
        { nome: 'Minhas não lidas', n: valor(indicadores?.naoLidas), detalhe: 'Somente sua conta' },
        { nome: 'Envios de e-mail', n: valor(resumoEmail?.aceito_mes), detalhe: 'Aceitos pelo Gmail neste mês' },
      ].map(item => <article key={item.nome} className={painel}><p className="text-xs font-semibold text-white/65">{item.nome}</p><p className="mt-3 text-3xl font-black tabular-nums">{item.n}</p><p className="mt-2 text-[11px] text-white/45">{item.detalhe}</p></article>)}
    </section>
    {erro && <p role="alert" className="mt-3 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-200">{erro}</p>}

    <nav aria-label="Áreas da Central de Comunicação" className="mt-6 flex flex-wrap gap-2">
      <Link to="/comunicacao" aria-current={!aba ? 'page' : undefined} className={botao + (!aba ? ' bg-white !text-black' : '')}>Visão geral</Link>
      {abas.map(({ id, titulo: nome, Icone }) => <Link key={id} to={'/comunicacao?aba=' + id} aria-current={aba?.id === id ? 'page' : undefined} className={botao + (aba?.id === id ? ' bg-white !text-black' : '')}><Icone size={15}/>{nome}</Link>)}
    </nav>

    {!aba && <section className="scc-v8-reveal mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {abas.map(({ id, titulo: nome, descricao, Icone, versao }) => <Link key={id} to={'/comunicacao?aba=' + id} className={painel + ' group flex items-start gap-3 transition hover:border-white/25 focus-visible:outline-2 focus-visible:outline-[#e2fa00]'}><span className="rounded-xl bg-white/5 p-3 text-white/80"><Icone size={21}/></span><span className="min-w-0 flex-1"><span className="block font-bold">{nome}</span><span className="mt-2 block text-xs leading-5 text-white/55">{descricao}</span><span className="mt-3 block text-[10px] font-bold uppercase tracking-wide text-white/45">{id === 'automacoes' ? 'Disponível · governança de canais' : id === 'modelos' ? 'Disponível · rascunhos e teste' : id === 'historico' ? 'Disponível · fila e auditoria' : id === 'comunicados' ? 'Disponível · público e canais' : id === 'configuracoes' ? 'Consulta · controle ' + versao : 'Planejado · ' + versao}</span></span><ArrowRight size={17} className="mt-2 shrink-0 text-white/40 group-hover:text-white"/></Link>)}
    </section>}

    {aba?.id === 'comunicados' && <ComunicadosAvancados key={usuarioId} onPublicado={()=>void carregar()}/>}

    {aba?.id === 'historico' && <AuditoriaEmail key={usuarioId}/>}
    {aba?.id === 'historico' && <ComunicadosAvancados key={usuarioId} somenteHistorico/>}
    {aba?.id === 'historico' && <section className={painel + ' mt-4'}>
      <h2 className="text-xl font-extrabold scc-ux-section-title">Comunicados internos anteriores</h2>
      <p className="mt-2 text-xs text-white/55">Últimos 30 avisos internos. Não representa entregas individuais nem envios de e-mail.</p>
      {carregando ? <p className="py-8 text-sm text-white/50">Carregando histórico…</p> : erro ? <p className="py-8 text-sm text-white/50">Histórico indisponível.</p> : avisos.length === 0 ? <p className="py-8 text-sm text-white/50">Nenhum comunicado publicado.</p> : <div className="mt-4 space-y-2">{avisos.map(aviso => <details key={aviso.id} className="rounded-xl border border-white/10 bg-[#101010] p-4"><summary className="cursor-pointer break-words text-sm font-bold">{aviso.titulo}<span className="mt-1 block text-xs font-normal text-white/50">{alvos[aviso.alvo as Alvo] ?? aviso.alvo} · {dataLocal(aviso.criado_em)}</span></summary><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-white/70">{aviso.mensagem}</p></details>)}</div>}
    </section>}

    {aba?.id === 'configuracoes' && <section className={painel + ' mt-4'}>
      <h2 className="text-xl font-extrabold scc-ux-section-title">Infraestrutura de comunicação</h2>
      <div className="mt-4 space-y-3 text-sm">
        <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><h3 className="font-bold">Canal interno</h3><p className="mt-2 text-white/60">Notificações e comunicados utilizam o fluxo existente e as permissões do banco.</p></div>
        <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><h3 className="font-bold">Gmail API</h3><p className="mt-2 text-white/60">Worker executado no backend. Consulte o histórico para verificar a fila, as cotas internas e os testes manuais. Esta página não inicia disparos.</p></div>
        <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#101010] p-4"><LockKeyhole size={18} className="shrink-0 text-white/60"/><div><h3 className="font-bold">Segurança</h3><p className="mt-2 text-white/60">Acesso administrativo. Segredos e tokens permanecem no servidor. Os controles globais estão na aba Automações.</p></div></div>
      </div>
    </section>}

    {aba?.id === 'modelos' && <EditorModelosEmail key={usuarioId}/>}
    {aba?.id === 'automacoes' && <AutomacoesComunicacao key={usuarioId}/>}

    <footer className="mt-8 text-center text-[10px] text-white/35">Todos direitos reservados ao SCC SBT ®</footer>
  </main>
}
