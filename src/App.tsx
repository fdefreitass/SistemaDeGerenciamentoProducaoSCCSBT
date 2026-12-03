import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { ChevronDown, Clapperboard, LayoutDashboard, LibraryBig, LogOut, RefreshCcw, ArchiveX, Users, UserRound, ClipboardList, BarChart3, CalendarDays, Network, Mail, Search, PanelTop, Construction } from 'lucide-react'
import { useAuth } from './context/AuthContext'
import { modoDemo, supabase } from './lib/supabase'
import logoBranca from './assets/SCC SBT BRANCA.png'
import Avatar from './components/Avatar'
import AberturaAcesso from './components/AberturaAcesso'
import { IndicadorUploads } from './components/CentralUploads'
import MeuPerfil from './pages/MeuPerfil'
import BoasVindas from './pages/BoasVindas'
import Conteudos from './pages/Conteudos'
import Home from './pages/Home'
import Login from './pages/Login'
import Modulo from './pages/Modulo'
import Administracao from './pages/Administracao'
import CentralComunicacao from './pages/CentralComunicacao'
import Organizacao from './pages/Organizacao'
import DefinirSenha from './pages/DefinirSenha'
import PrimeiroAcesso from './pages/PrimeiroAcesso'
import { can } from './lib/permissoes'
import { useAcessosIndividuais } from './lib/acessosIndividuais'
import RelatoriosProducao from './pages/RelatoriosProducao'
import CentralNotificacoes from './components/CentralNotificacoes'
import { PaginaErro, AvisoSemConexao, useConexao } from './components/PaginaErro'
import NavegacaoRapida from './components/NavegacaoRapida'
import { useSccReveal } from './lib/useSccReveal'

const navegacao = [
  { rota: '/painel', texto: 'Visão geral', Icone: LayoutDashboard },
  { rota: '/conteudos', texto: 'Central de materiais', Icone: LibraryBig },
  { rota: '/gravacao', texto: 'Gravações', Icone: Clapperboard },
  { rota: '/atualizacao', texto: 'Atualizações', Icone: RefreshCcw },
  { rota: '/remocao', texto: 'Remoções', Icone: ArchiveX },
]

const titulos: Record<string, string> = {
  '/painel': 'VISÃO GERAL',
  '/conteudos': 'CENTRAL DE MATERIAIS',
  '/gravacao': 'GRAVAÇÕES',
  '/atualizacao': 'ATUALIZAÇÕES',
  '/remocao': 'REMOÇÕES',
  '/administracao': 'ADMINISTRAÇÃO',
  '/comunicacao': 'CENTRAL DE COMUNICAÇÃO',
  '/organizacao': 'ESTRUTURA ORGANIZACIONAL',
  '/perfil': 'MEU PERFIL',
  '/tarefas': 'GESTÃO DE TAREFAS',
  '/padronizacao': 'RELATÓRIOS DE PRODUÇÃO',
  '/relatorios': 'RELATÓRIOS DE PRODUÇÃO',
  '/agenda': 'MINHA AGENDA',
  '/grade': 'GRADE DA PROGRAMAÇÃO',
  '/montar-grade': 'MONTAR GRADE',
}

const modulosEmDesenvolvimento=new Set(['/tarefas','/agenda','/montar-grade'])
function ModuloEmDesenvolvimento({titulo}:{titulo:string}){return <main className="scc-fluid-content pb-16 pt-8"><section className="mx-auto max-w-xl rounded-[22px] border border-white/10 bg-[#1f1f1f] p-8 text-center sm:p-12"><div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-[#e2fa00]/30 bg-[#e2fa00]/10 text-[#e2fa00]"><Construction size={30}/></div><p className="mt-6 text-xs font-bold uppercase tracking-widest text-[#e2fa00]">Em desenvolvimento</p><h1 className="mt-3 text-3xl font-extrabold scc-ux-title">{titulo}</h1><p className="mt-3 text-sm leading-6 text-white/55">Esta área está temporariamente indisponível enquanto projetamos uma nova experiência. Os dados existentes foram preservados.</p><Link to="/painel" className="mt-6 inline-flex rounded-xl bg-[#e2fa00] px-5 py-3 text-sm font-bold text-black">Voltar à visão geral</Link></section></main>}
export default function App() {
  const { carregando, faseAcesso, email, perfil, erro, sair } = useAuth()
  const { pathname } = useLocation()
  const acessos=useAcessosIndividuais(perfil?.ativo&&!perfil.troca_senha_pendente?perfil.id:undefined)
  const online=useConexao()
  const [menuAberto, setMenuAberto] = useState(false)
  const [visualClassico,setVisualClassico]=useState(()=>{try{return localStorage.getItem('scc-visual')==='classico'}catch{return false}})
  const [buscaAberta,setBuscaAberta]=useState(false)
  const painelDisponivel=pathname!=='/'&&pathname!=='/login'&&pathname!=='/definir-senha'&&pathname!=='/primeiro-acesso'&&(modoDemo||Boolean(perfil?.ativo&&perfil.troca_senha_pendente===false&&!carregando&&!erro&&email))
  useSccReveal(painelDisponivel&&!visualClassico,pathname)
  useEffect(()=>{try{localStorage.setItem('scc-visual',visualClassico?'classico':'v8')}catch{/* preferência local opcional */}},[visualClassico])
  useEffect(()=>{if(!painelDisponivel||visualClassico)return;const onKey=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='k'&&!document.querySelector('[aria-modal="true"],dialog[open]')){e.preventDefault();setMenuAberto(false);setBuscaAberta(true)}};document.addEventListener('keydown',onKey);return()=>document.removeEventListener('keydown',onKey)},[painelDisponivel,visualClassico])
  const [hierarquiaBreak, setHierarquiaBreak] = useState<{perfil_id:string;setor:string|null;cargo:string}|null>(null)
  const [carregandoBreak,setCarregandoBreak] = useState(true)
  useEffect(()=>{
    let ativo=true
    setHierarquiaBreak(null)
    setCarregandoBreak(true)
    if(!supabase || !perfil?.id || !perfil.ativo || perfil.troca_senha_pendente) {
      setCarregandoBreak(false)
      return
    }
    void supabase.from('hierarquia_perfis').select('perfil_id,setor,cargo').eq('perfil_id',perfil.id).maybeSingle().then(({data,error})=>{
      if(ativo){if(!error&&data)setHierarquiaBreak(data);setCarregandoBreak(false)}
    })
    return ()=>{ativo=false}
  },[perfil?.id,perfil?.ativo,perfil?.troca_senha_pendente,perfil?.papel,pathname])
  const hBreak = perfil?.ativo && !perfil.troca_senha_pendente && hierarquiaBreak?.perfil_id===perfil.id ? hierarquiaBreak : null
  const acessoBreak = acessos.permite('break.ler')
  const menuContaRef = useRef<HTMLDivElement>(null)
  const botaoPerfilRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setMenuAberto(false)
    setBuscaAberta(false)
  }, [pathname])

  useEffect(() => {
    if (!menuAberto) return

    const aoClicarFora = (evento: PointerEvent) => {
      if (evento.target instanceof Node && !menuContaRef.current?.contains(evento.target)) {
        setMenuAberto(false)
      }
    }
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        setMenuAberto(false)
        botaoPerfilRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', aoClicarFora)
    document.addEventListener('keydown', aoTeclar)
    return () => {
      document.removeEventListener('pointerdown', aoClicarFora)
      document.removeEventListener('keydown', aoTeclar)
    }
  }, [menuAberto])

  // A manutenção é opcional e desativada por padrão.
  if (import.meta.env.VITE_MAINTENANCE_MODE === 'true' || pathname === '/manutencao') return <PaginaErro tipo="503" />

  // Ativação por e-mail conserva a validação interna do Supabase Auth.
  if (pathname === '/definir-senha') return <DefinirSenha />

  // Página institucional pública, separada do painel operacional.
  if (pathname === '/') return <BoasVindas />

  const rotaConhecida=Object.hasOwn(titulos,pathname.toLowerCase().replace(/\/+$/,'')) || ['/login','/primeiro-acesso'].includes(pathname.toLowerCase().replace(/\/+$/,''))
  if (!rotaConhecida) return <PaginaErro tipo="404" />

  if (!modoDemo) {
    if (!supabase) return <PaginaErro tipo="500" descricao="Não foi possível inicializar o sistema. Tente novamente ou informe a equipe responsável." />
    if (!online && !perfil?.ativo) return <PaginaErro tipo="offline" />
    if (carregando) return <AberturaAcesso fase={faseAcesso} />
    if (erro && !email) return <PaginaErro tipo={!online?'offline':'500'} descricao="Não foi possível validar a sessão. Tente novamente." />
    if (!email) return pathname === '/login' ? <Login /> : <Navigate to="/login" replace />
    if (erro) return <PaginaErro tipo={!online?'offline':'500'} descricao="Não foi possível validar seu acesso. Tente novamente." aoSair={()=>void sair()} />
    if (!perfil?.ativo) return <PaginaErro tipo="403" aoSair={()=>void sair()} />
    // A troca de senha continua obrigatória antes de acessar os módulos.
    if (perfil.troca_senha_pendente !== false) {
      return pathname === '/primeiro-acesso'
        ? <PrimeiroAcesso />
        : <Navigate to="/primeiro-acesso" replace />
    }
    if (pathname === '/primeiro-acesso') return <Navigate to="/painel" replace />
  }

  if (pathname === '/login') return modoDemo ? <Navigate to="/painel" replace /> : <Navigate to="/painel" replace />

  const administrador = !modoDemo && perfil?.papel === 'admin'
  const acessoTarefas = modoDemo || administrador || can(perfil?.papel, 'tasks.read')
  const gestaoRelatorios = Boolean(hBreak && ['adm_desenvolvedor','diretor','coordenador'].includes(hBreak.cargo))
  const acessoRelatorios = modoDemo || hBreak?.setor==='producao' || hBreak?.cargo==='adm_desenvolvedor' || hBreak?.cargo==='diretor'
  const acessoGrade = modoDemo || administrador || can(perfil?.papel, 'grade.read')
  const itensMenu = [
    { rota: '/painel', texto: 'Visão geral', Icone: LayoutDashboard },
    ...(acessoTarefas ? [{ rota: '/tarefas', texto: 'Gestão de Tarefas', Icone: ClipboardList }] : []),
    { rota: '/agenda', texto: 'Minha agenda', Icone: CalendarDays },
    ...(hBreak?.cargo==='adm_desenvolvedor' ? [{rota:'/organizacao',texto:'Estrutura organizacional',Icone:Network}] : []),
    ...(acessoRelatorios ? [{ rota: '/relatorios', texto: 'Relatórios de Produção', Icone: BarChart3 }] : []),
    ...(acessoBreak ? [{ rota: '/montar-grade', texto: 'Montar Grade', Icone: CalendarDays }] : []),
    ...(acessoGrade ? [
      { rota: '/grade', texto: 'Grade da Programação', Icone: LibraryBig },
      ...navegacao.filter(item => !['/painel', '/conteudos'].includes(item.rota)),
    ] : []),
  ]
  const nome = modoDemo ? 'Demonstração local' : perfil?.nome || email || 'Colaborador'
  const atalhos=[...itensMenu.filter(i=>!modulosEmDesenvolvimento.has(i.rota)),{rota:'/perfil',texto:'Meu Perfil',Icone:UserRound},...(administrador?[{rota:'/comunicacao',texto:'Central de Comunicação',Icone:Mail},{rota:'/administracao',texto:'Usuários e acessos',Icone:Users}]:[])]
  const abrirBusca=()=>{setMenuAberto(false);setBuscaAberta(true)}

  return (
    <div className={`scc-app-body relative isolate min-h-screen bg-[#050505] text-white ${visualClassico?'scc-classico':'scc-v8'}`}>
      <header className="scc-v8-header sticky top-0 z-30 border-b border-white/[0.07] bg-[#050505]/95 backdrop-blur-xl">
        <div className="scc-app-header-inner grid min-h-[82px] grid-cols-[1fr_auto] items-center gap-4 lg:grid-cols-[1fr_minmax(300px,1.65fr)_1fr]">
          <Link to="/" className="flex w-fit items-center" aria-label="Voltar à apresentação SCC Produção">
            <img src={logoBranca} alt="SCC SBT" className="scc-brand-logo w-auto object-contain" />
          </Link>
          <div className="hidden h-[48px] items-center justify-center rounded-xl border border-white/[0.06] bg-[#1f1f1f] text-[12px] font-extrabold tracking-[.08em] lg:flex">
            {visualClassico?(titulos[pathname.toLowerCase()] ?? 'PRODUÇÃO SCC SBT'):<button type="button" onClick={abrirBusca} className="scc-v8-header-search" aria-label="Buscar módulo (Ctrl ou Command K)"><Search size={17}/><span>{titulos[pathname.toLowerCase()] ?? 'PRODUÇÃO SCC SBT'}</span><kbd>Ctrl K</kbd></button>}
          </div>
          <div className="flex items-center justify-end gap-2.5">
            {!visualClassico&&<button type="button" onClick={abrirBusca} aria-label="Buscar módulo" className="scc-v8-mobile-search lg:hidden"><Search size={19}/></button>}
            {!modoDemo && perfil?.id && <IndicadorUploads />}
            {!modoDemo && perfil?.id && <CentralNotificacoes key={perfil.id} usuarioId={perfil.id} podePublicar={administrador} />}
            <div className="relative" ref={menuContaRef}>
              <button
                type="button"
                ref={botaoPerfilRef}
                aria-label={menuAberto ? 'Fechar menu da conta' : 'Abrir menu da conta'}
                aria-haspopup="true"
                aria-controls="menu-conta"
                aria-expanded={menuAberto}
                onClick={() => setMenuAberto(aberto => !aberto)}
                className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] p-1 pr-2 text-white transition hover:border-white/35 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2fa00]"
              >
                <Avatar id={perfil?.id} nome={nome} tamanho={42} />
                <span className="hidden max-w-[160px] truncate pl-1 text-xs font-semibold text-white/80 sm:inline">{nome}</span>
                <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-white/50 transition-transform ${menuAberto ? 'rotate-180' : ''}`} />
              </button>
              {menuAberto && (
                <nav
                  id="menu-conta"
                  aria-label="Menu da conta e navegação"
                  className="absolute right-0 top-[calc(100%+12px)] z-40 w-[min(300px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-white/15 bg-[#1f1f1f] p-2 shadow-2xl shadow-black/80"
                >
                  <div className="mb-2 border-b border-white/10 px-3 pb-3 pt-2">
                    <p className="truncate text-sm font-bold text-white">{nome}</p>
                    {!modoDemo && email && <p className="mt-1 truncate text-xs text-white/45">{email}</p>}
                  </div>
                  {itensMenu.map(({ rota, texto, Icone }) => (
                    <NavLink
                      key={rota}
                      to={rota}
                      onClick={() => setMenuAberto(false)}
                      className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${isActive ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/[0.07] hover:text-white'}`}
                    >
                      <Icone size={17} /><span className="min-w-0 flex-1">{texto}{modulosEmDesenvolvimento.has(rota)&&<span className="mt-0.5 block text-[10px] font-medium text-white/40">Em desenvolvimento</span>}</span>{modulosEmDesenvolvimento.has(rota)&&<Construction size={14} className="shrink-0 text-white/35"/>}
                    </NavLink>
                  ))}
                  <div className="mt-2 border-t border-white/10 pt-2">
                    <NavLink to="/perfil" onClick={() => setMenuAberto(false)} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${isActive ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/[0.07] hover:text-white'}`}>
                      <UserRound size={17} /> Meu Perfil
                    </NavLink>
                    {administrador && (
                      <NavLink to="/comunicacao" onClick={() => setMenuAberto(false)} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${isActive ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/[0.07] hover:text-white'}`}>
                        <Mail size={17} /> Central de Comunicação
                      </NavLink>
                    )}
                    {administrador && (
                      <NavLink to="/administracao" onClick={() => setMenuAberto(false)} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${isActive ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/[0.07] hover:text-white'}`}>
                        <Users size={17} /> Usuários e acessos
                      </NavLink>
                    )}
                  </div>
                  <div className="mt-2 border-t border-white/10 pt-2"><button type="button" onClick={()=>{setVisualClassico(v=>!v);setMenuAberto(false)}} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-white/65 transition hover:bg-white/[0.07] hover:text-white"><PanelTop size={17}/><span>{visualClassico?'Usar visual V8.0':'Usar visual clássico'}</span></button></div>
                  {!modoDemo && (
                    <div className="mt-2 border-t border-white/10 pt-2">
                      <button
                        type="button"
                        onClick={() => { setMenuAberto(false); void sair() }}
                        aria-label={`Sair da conta de ${nome}`}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-red-300 transition hover:bg-red-500/10 hover:text-red-200"
                      >
                        <LogOut size={17} /> Sair
                      </button>
                    </div>
                  )}
                </nav>
              )}
            </div>
          </div>
        </div>
      </header>

      {!visualClassico&&<NavegacaoRapida itens={atalhos} aberto={buscaAberta} onFechar={()=>setBuscaAberta(false)}/>}
      {!online && <AvisoSemConexao />}
      <div className="scc-app-content relative z-10">
      <Routes>
        <Route path="/painel" element={<Home />} />
        <Route path="/tarefas" element={acessoTarefas ? <ModuloEmDesenvolvimento titulo="Gestão de Tarefas"/> : <PaginaErro tipo="403" interno />} />
        <Route path="/padronizacao" element={<Navigate to="/relatorios" replace />} />
        <Route path="/agenda" element={<ModuloEmDesenvolvimento titulo="Minha agenda"/>} />
        <Route path="/relatorios" element={(carregandoBreak||acessos.carregando)&&!modoDemo ? <AberturaAcesso compacta fase="permissoes" /> : acessoRelatorios ? <RelatoriosProducao gestao={gestaoRelatorios||modoDemo} podeClassificar={acessos.permite('relatorios.classificar')} adm={hBreak?.cargo==='adm_desenvolvedor'} /> : <PaginaErro tipo="403" interno />} />
        <Route path="/montar-grade" element={carregandoBreak||acessos.carregando ? <AberturaAcesso compacta fase="permissoes" /> : acessoBreak ? <ModuloEmDesenvolvimento titulo="Montar Grade"/> : <PaginaErro tipo="403" interno />} />
        <Route path="/grade" element={acessoGrade ? <Conteudos /> : <PaginaErro tipo="403" interno />} />
        <Route path="/conteudos" element={acessoGrade ? <Conteudos /> : <PaginaErro tipo="403" interno />} />
        <Route path="/gravacao" element={acessoGrade ? <Modulo titulo="Gravação" descricao="Controle de novas gravações e demandas." cor="#FF6900" /> : <PaginaErro tipo="403" interno />} />
        <Route path="/atualizacao" element={acessoGrade ? <Modulo titulo="Atualização" descricao="Materiais que precisam ser atualizados." cor="#B900E5" /> : <PaginaErro tipo="403" interno />} />
        <Route path="/remocao" element={acessoGrade ? <Modulo titulo="Remoção" descricao="Controle de materiais que devem sair da grade." cor="#E90058" /> : <PaginaErro tipo="403" interno />} />
        <Route path="/organizacao" element={carregandoBreak&&!modoDemo?<AberturaAcesso compacta fase="permissoes"/>:hBreak?.cargo==='adm_desenvolvedor'?<Organizacao/>:<PaginaErro tipo="403" interno/>} />
        <Route path="/comunicacao" element={administrador ? <CentralComunicacao /> : <PaginaErro tipo="403" interno />} />
        <Route path="/administracao" element={administrador ? <Administracao /> : <PaginaErro tipo="403" interno />} />
        <Route path="/perfil" element={<MeuPerfil />} />
        <Route path="*" element={<PaginaErro tipo="404" interno />} />
      </Routes>
      </div>
    </div>
  )
}
