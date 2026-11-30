import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { Bell, Mail, Megaphone, History, Settings, Workflow, FileText, ArrowRight, RefreshCw, LockKeyhole } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { modoDemo, supabase } from '../lib/supabase'
import EditorModelosEmail from '../components/EditorModelosEmail'
import AutomacoesComunicacao from '../components/AutomacoesComunicacao'
import AuditoriaEmail, { type ResumoEmail } from '../components/AuditoriaEmail'

const abas = [
  { id: 'automacoes', titulo: 'Automações', descricao: 'Eventos, destinatários e canais de comunicação.', Icone: Workflow, versao: 'V7.3' },
  { id: 'modelos', titulo: 'Modelos de mensagens', descricao: 'Personalização, variáveis e prévia dos e-mails.', Icone: FileText, versao: 'V7.2' },
  { id: 'comunicados', titulo: 'Comunicados', descricao: 'Publique avisos internos para a equipe.', Icone: Megaphone, versao: 'V7.5' },
  { id: 'historico', titulo: 'Histórico', descricao: 'Consulte os avisos publicados e acompanhe os canais.', Icone: History, versao: 'V7.4' },
  { id: 'configuracoes', titulo: 'Configurações', descricao: 'Infraestrutura e segurança da comunicação.', Icone: Settings, versao: 'V7.3' },
] as const

const alvos = { todos: 'Todos os colaboradores', producao: 'Produção', opec: 'OPEC', master: 'Master' } as const
type Alvo = keyof typeof alvos
type Aviso = { id: string; titulo: string; mensagem: string; alvo: string; criado_em: string }
type Indicadores = { avisos: number; pessoais: number; naoLidas: number }
const painel = 'rounded-2xl border border-white/10 bg-[#1f1f1f] p-4 sm:p-6'
const campo = 'mt-2 w-full rounded-xl border border-white/15 bg-[#101010] px-3 py-3 text-sm text-white outline-none focus:border-[#e2fa00]'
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
  const [resumoEmail, setResumoEmail] = useState<ResumoEmail | null>(null)
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [titulo, setTitulo] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [alvo, setAlvo] = useState<Alvo>('todos')
  const [confirmar, setConfirmar] = useState(false)
  const [publicando, setPublicando] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [erroPublicacao, setErroPublicacao] = useState('')

  const carregar = useCallback(async (valido: () => boolean = () => true) => {
    if (!administrador || !usuarioId || !supabase) return
    setCarregando(true)
    setErro('')
    try {
      const db = supabase
      const [total, pessoais, naoLidas, recentes, email] = await Promise.all([
        db.from('avisos_central').select('id', { count: 'exact', head: true }),
        db.from('notificacoes_central').select('id', { count: 'exact', head: true }).eq('usuario_id', usuarioId),
        db.from('notificacoes_central').select('id', { count: 'exact', head: true }).eq('usuario_id', usuarioId).is('lida_em', null),
        db.from('avisos_central').select('id,titulo,mensagem,alvo,criado_em').order('criado_em', { ascending: false }).order('id', { ascending: false }).limit(30),
        db.rpc('scc_email_painel',{p_estado:'todos',p_offset:0,p_limite:0}),
      ])
      if (!valido()) return
      setResumoEmail(email.error ? null : email.data?.resumo ?? null)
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

  const valido = titulo.trim().length >= 3 && titulo.trim().length <= 120 && mensagem.trim().length >= 3 && mensagem.trim().length <= 2000

  async function publicar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!administrador || !supabase || !valido || publicando) return
    if (!confirmar) { setConfirmar(true); setFeedback(''); setErroPublicacao(''); return }
    setPublicando(true)
    setErroPublicacao('')
    try {
      // Reutiliza a política RLS e o fluxo de avisos já existentes. Nenhum envio Gmail.
      const { error } = await supabase.from('avisos_central').insert({ titulo: titulo.trim(), mensagem: mensagem.trim(), alvo })
      if (error) throw error
      setTitulo(''); setMensagem(''); setAlvo('todos'); setConfirmar(false)
      setFeedback('Comunicado interno publicado com sucesso.')
      await carregar()
    } catch { setErroPublicacao('Não foi possível confirmar a publicação. Confira o histórico antes de tentar novamente.'); setConfirmar(false) }
    finally { setPublicando(false) }
  }

  if (!administrador) return <section className="scc-fluid-content py-20"><h1 className="text-3xl font-bold scc-ux-title">Acesso restrito</h1><p className="mt-3 text-white/50">Esta área é exclusiva para administradores.</p></section>

  const valor = (n: number | undefined) => carregando ? '…' : n === undefined ? '—' : n.toLocaleString('pt-BR')

  return <main className="scc-fluid-content min-w-0 pb-20 pt-5 sm:pt-10">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-widest text-[#e2fa00]">Administração · V7.4</p>
        <h1 className="mt-3 text-3xl font-black sm:text-4xl scc-ux-title">Central de Comunicação</h1>
        <p className="mt-3 text-sm leading-6 text-white/55 scc-ux-subtitle">Gerencie a comunicação interna e a infraestrutura de e-mails em um só lugar.</p>
      </div>
      <button type="button" disabled={carregando || publicando} onClick={() => void carregar()} className={botao}><RefreshCw size={16} className={carregando ? 'animate-spin' : ''}/> Atualizar</button>
    </div>

    <section aria-label="Canais de comunicação" className="mt-6 grid gap-3 sm:grid-cols-2">
      <article className={painel}><div className="flex items-start gap-3"><span className="rounded-xl bg-[#e2fa00]/10 p-3 text-[#e2fa00]"><Bell size={21}/></span><div className="min-w-0"><h2 className="font-bold">Notificações internas</h2><p className="mt-1 text-xs leading-5 text-white/55">Sino individual e avisos operacionais existentes.</p></div></div></article>
      <article className={painel}><div className="flex items-start gap-3"><span className="rounded-xl bg-white/5 p-3 text-white/70"><Mail size={21}/></span><div className="min-w-0"><h2 className="font-bold">E-mail institucional</h2><p className="mt-1 text-xs leading-5 text-white/55">Gmail API · envio global {resumoEmail ? (resumoEmail.global ? 'habilitado' : 'desativado') : 'não consultado'}. Aceite não confirma entrega.</p></div></div></article>
    </section>

    <section aria-label="Indicadores" className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[
        { nome: 'Comunicados publicados', n: valor(indicadores?.avisos), detalhe: 'Total institucional' },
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

    {!aba && <section className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {abas.map(({ id, titulo: nome, descricao, Icone, versao }) => <Link key={id} to={'/comunicacao?aba=' + id} className={painel + ' group flex items-start gap-3 transition hover:border-white/25 focus-visible:outline-2 focus-visible:outline-[#e2fa00]'}><span className="rounded-xl bg-white/5 p-3 text-white/80"><Icone size={21}/></span><span className="min-w-0 flex-1"><span className="block font-bold">{nome}</span><span className="mt-2 block text-xs leading-5 text-white/55">{descricao}</span><span className="mt-3 block text-[10px] font-bold uppercase tracking-wide text-white/45">{id === 'automacoes' ? 'Disponível · regras e publicação' : id === 'modelos' ? 'Disponível · rascunhos e teste' : id === 'historico' ? 'Disponível · fila e auditoria' : id === 'comunicados' ? 'Disponível · ampliação ' + versao : id === 'configuracoes' ? 'Consulta · controle ' + versao : 'Planejado · ' + versao}</span></span><ArrowRight size={17} className="mt-2 shrink-0 text-white/40 group-hover:text-white"/></Link>)}
    </section>}

    {aba?.id === 'comunicados' && <section className={painel + ' mt-4'}>
      <h2 className="text-xl font-extrabold scc-ux-section-title">Novo comunicado interno</h2>
      <p className="mt-2 text-xs leading-5 text-white/55">Utiliza o mecanismo de avisos já disponível no sino. Comunicados por e-mail e destinatários individuais serão acrescentados na V7.5.</p>
      <form onSubmit={e => void publicar(e)} className="mt-5 max-w-2xl space-y-4">
        <label className="block text-xs font-semibold text-white/70">Destinatários<select disabled={publicando || confirmar} value={alvo} onChange={e => setAlvo(e.target.value as Alvo)} className={campo}>{Object.entries(alvos).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select></label>
        <label className="block text-xs font-semibold text-white/70">Título<input required minLength={3} maxLength={120} disabled={publicando || confirmar} value={titulo} onChange={e => setTitulo(e.target.value)} className={campo}/></label>
        <label className="block text-xs font-semibold text-white/70">Mensagem<textarea required minLength={3} maxLength={2000} rows={5} disabled={publicando || confirmar} value={mensagem} onChange={e => setMensagem(e.target.value)} className={campo}/><span className="mt-1 block text-right text-white/45">{mensagem.length}/2000</span></label>
        {confirmar && <div role="status" className="rounded-xl border border-[#e2fa00]/30 bg-[#e2fa00]/5 p-4 text-sm">Confirme a publicação no sino para: <strong>{alvos[alvo]}</strong>. Nenhum e-mail será enviado por esta ação.</div>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={!valido || publicando} className="rounded-xl bg-[#e2fa00] px-5 py-3 text-sm font-bold text-black disabled:opacity-40">{publicando ? 'Publicando…' : confirmar ? 'Confirmar publicação' : 'Revisar comunicado'}</button>
          {confirmar && <button type="button" disabled={publicando} onClick={() => setConfirmar(false)} className={botao}>Voltar à edição</button>}
        </div>
        {feedback && <p role="status" className="text-sm text-emerald-300">{feedback}</p>}
        {erroPublicacao && <p role="alert" className="text-sm text-red-300">{erroPublicacao}</p>}
      </form>
    </section>}

    {aba?.id === 'historico' && <AuditoriaEmail key={usuarioId}/>}
    {aba?.id === 'historico' && <section className={painel + ' mt-4'}>
      <h2 className="text-xl font-extrabold scc-ux-section-title">Comunicados publicados</h2>
      <p className="mt-2 text-xs text-white/55">Últimos 30 avisos internos. Não representa entregas individuais nem envios de e-mail.</p>
      {carregando ? <p className="py-8 text-sm text-white/50">Carregando histórico…</p> : erro ? <p className="py-8 text-sm text-white/50">Histórico indisponível.</p> : avisos.length === 0 ? <p className="py-8 text-sm text-white/50">Nenhum comunicado publicado.</p> : <div className="mt-4 space-y-2">{avisos.map(aviso => <details key={aviso.id} className="rounded-xl border border-white/10 bg-[#101010] p-4"><summary className="cursor-pointer break-words text-sm font-bold">{aviso.titulo}<span className="mt-1 block text-xs font-normal text-white/50">{alvos[aviso.alvo as Alvo] ?? aviso.alvo} · {dataLocal(aviso.criado_em)}</span></summary><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-white/70">{aviso.mensagem}</p></details>)}</div>}
    </section>}

    {aba?.id === 'configuracoes' && <section className={painel + ' mt-4'}>
      <h2 className="text-xl font-extrabold scc-ux-section-title">Infraestrutura de comunicação</h2>
      <div className="mt-4 space-y-3 text-sm">
        <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><h3 className="font-bold">Canal interno</h3><p className="mt-2 text-white/60">Notificações e comunicados utilizam o fluxo existente e as permissões do banco.</p></div>
        <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><h3 className="font-bold">Gmail API</h3><p className="mt-2 text-white/60">Worker executado no backend. Consulte o histórico para verificar a fila, as cotas internas e os testes manuais. Esta página não inicia disparos.</p></div>
        <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#101010] p-4"><LockKeyhole size={18} className="shrink-0 text-white/60"/><div><h3 className="font-bold">Segurança</h3><p className="mt-2 text-white/60">Acesso administrativo. Segredos e tokens permanecem no servidor. Os controles de disparo serão liberados após validação.</p></div></div>
      </div>
    </section>}

    {aba?.id === 'modelos' && <EditorModelosEmail key={usuarioId}/>}
    {aba?.id === 'automacoes' && <AutomacoesComunicacao key={usuarioId}/>}

    <footer className="mt-8 text-center text-[10px] text-white/35">Todos direitos reservados ao SCC SBT ®</footer>
  </main>
}
