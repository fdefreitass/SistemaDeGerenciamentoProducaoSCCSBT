import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowRight, ArrowUpRight, CheckCircle2, Clapperboard, Clock3, FolderOpen, Layers3, RefreshCcw, Search, ClipboardCheck } from 'lucide-react'
import { demoMateriais, demoSecoes } from '../data/demo'
import { modoDemo } from '../lib/supabase'
import { useCoresSecoes, corDaSecao } from '../lib/coresSecoes'
import { useCoresIndicadores } from '../lib/coresIndicadores'
import { listarDados } from '../services/materiais'
import type { Material, Secao } from '../types/materiais'
import { useAuth } from '../context/AuthContext'
import { useAcessosIndividuais } from '../lib/acessosIndividuais'
import { useAprovacoesPendentes } from '../lib/useAprovacoesPendentes'

const descricoesStatus: Record<string, string> = {
  em_dia: 'Em dia',
  precisa_atualizar: 'Precisa atualizar',
  precisa_gravar: 'Precisa gravar',
  em_producao: 'Em produção',
  aguardando_aprovacao: 'Aguardando aprovação',
  pronto_para_envio: 'Pronto para envio',
}

export default function Home() {
  const navigate = useNavigate()
  const { perfil } = useAuth()
  const acessos=useAcessosIndividuais(perfil?.ativo&&!perfil.troca_senha_pendente?perfil.id:undefined)
  const acessoAprovacao=!modoDemo&&!!perfil?.ativo&&!perfil.troca_senha_pendente&&(perfil.papel==='producao'||acessos.permite('grade.aprovar')||acessos.permite('grade.revisar_exclusao'))
  const mostrarAprovacao=!modoDemo&&!!perfil?.ativo&&!perfil.troca_senha_pendente
  const aprovacoes=useAprovacoesPendentes(perfil?.id,mostrarAprovacao)
  const { cores } = useCoresSecoes()
  const { cores: coresIndicadores } = useCoresIndicadores()
  const [materiais, setMateriais] = useState<Material[]>(modoDemo ? demoMateriais : [])
  const [secoes, setSecoes] = useState<Secao[]>(modoDemo ? demoSecoes : [])
  const [carregando, setCarregando] = useState(!modoDemo)
  const [erro, setErro] = useState('')
  const [pesquisa, setPesquisa] = useState('')

  useEffect(() => {
    if (modoDemo) return
    let ativo = true
    listarDados().then(dados => {
      if (!ativo) return
      setMateriais(dados.materiais)
      setSecoes(dados.secoes)
    }).catch(() => {
      if (ativo) setErro('Não foi possível carregar os indicadores. Confira a conexão e suas permissões.')
    }).finally(() => { if (ativo) setCarregando(false) })
    return () => { ativo = false }
  }, [])

  const contagem = useMemo(() => ({
    total: materiais.length,
    uso: materiais.filter(m => m.status_grade === 'em_utilizacao').length,
    atualizar: materiais.filter(m => m.status_producao === 'precisa_atualizar').length,
    gravar: materiais.filter(m => m.status_producao === 'precisa_gravar').length,
  }), [materiais])

  function pesquisar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    navigate(`/conteudos?busca=${encodeURIComponent(pesquisa.trim())}`)
  }

  return (
    <main className="scc-fluid-content scc-ux-home pb-20 pt-7">
      <div className="scc-ux-welcome scc-v8-reveal flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="scc-ux-title">Bem-vindo ao SCC Produção<span className="text-[#e2fa00]">.</span></h1>
          <p className="scc-ux-subtitle mt-2 max-w-xl">
            {perfil?.nome ? `Olá, ${perfil.nome}. ` : ''}Uma visão clara dos conteúdos e demandas da programação do SCC SBT.
          </p>
        </div>
        <Link to="/conteudos" className="inline-flex h-12 items-center gap-2.5 rounded-xl bg-[#ddf900] px-6 text-sm font-extrabold text-black transition hover:bg-[#edff71]">
          Abrir central de materiais <ArrowUpRight size={17} />
        </Link>
      </div>

      {modoDemo && <p className="mt-7 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs font-semibold text-amber-300">Demonstração local: alterações não persistidas no servidor.</p>}
      {erro && <p role="alert" className="mt-7 rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-300">{erro}</p>}

      <div className={'scc-ux-home-kpis mt-5 grid grid-cols-2 gap-3 '+(mostrarAprovacao?'lg:grid-cols-3 xl:grid-cols-5':'xl:grid-cols-4')}>
        {[
          { nome: 'Materiais cadastrados', numero: contagem.total, cor: coresIndicadores.total, Icone: Layers3, rota: '/conteudos' },
          { nome: 'Em utilização', numero: contagem.uso, cor: coresIndicadores.em_utilizacao, Icone: CheckCircle2, rota: '/conteudos?filtro=uso' },
          { nome: 'Precisam atualizar', numero: contagem.atualizar, cor: coresIndicadores.precisa_atualizar, Icone: RefreshCcw, rota: '/conteudos?filtro=atualizar' },
          { nome: 'Precisam gravar', numero: contagem.gravar, cor: coresIndicadores.precisa_gravar, Icone: Clapperboard, rota: '/conteudos?filtro=gravar' },
          ...(mostrarAprovacao?[{nome:'Em aprovação',numero:aprovacoes.total,cor:'#fbbf24',Icone:ClipboardCheck,rota:'/grade?aba=gerenciamento'}]:[]),
        ].map(kpi => {
          const semAcesso=kpi.rota==='/grade?aba=gerenciamento'&&!acessoAprovacao
          const Cartao=semAcesso?'div':Link
          return <Cartao key={kpi.nome} to={kpi.rota} className="scc-ux-home-kpi scc-v8-reveal group relative overflow-hidden rounded-2xl border border-white/[0.085] bg-[#1f1f1f] p-4 transition hover:border-white/25 hover:bg-[#292929] sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[12px] font-semibold text-white/50">{kpi.nome}</p>
              <kpi.Icone size={19} style={{ color: kpi.cor }} />
            </div>
            <p className="scc-ux-kpi-number mt-3 leading-none tabular-nums">{(kpi.rota==='/grade?aba=gerenciamento'?kpi.numero===null:carregando) ? '—' : kpi.numero}</p>
            <div className="mt-3 flex items-center justify-between">
              <span className="scc-v8-kpi-track h-[3px] w-12 rounded-full" style={{ backgroundColor: kpi.cor }} />
              {!semAcesso&&<ArrowUpRight size={16} className="text-white/25 transition group-hover:text-white" />}
            </div>
            {kpi.rota!=='/grade?aba=gerenciamento'&&!carregando&&!erro&&contagem.total>0&&<div className="scc-v8-kpi-share"><div className="scc-v8-kpi-bar" role="presentation"><span style={{width:Math.min(100,Number(kpi.numero)/contagem.total*100)+'%',backgroundColor:kpi.cor}}/></div><span>{Math.round(Number(kpi.numero)/contagem.total*100)}% do total cadastrado</span></div>}
          </Cartao>
        })}
      </div>

      <div className="scc-ux-section-heading scc-v8-reveal mt-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="scc-ux-section-title">Programas e seções</h2>
          <p className="scc-ux-subtitle mt-1">Cada seção reúne os materiais da sua produção.</p>
        </div>
        <Link to="/conteudos" className="flex items-center gap-2 text-xs font-bold text-[#e2fa4a] hover:text-white">Gerenciar seções <ArrowRight size={15} /></Link>
      </div>

      <div className="scc-ux-program-grid mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {carregando ? <p className="col-span-full py-10 text-sm text-white/45">Carregando seções...</p> : secoes.length ? secoes.map((secao, indice) => {
          const cor = corDaSecao(cores, secao.id, indice)
          const itens = materiais.filter(m => m.secao_id === secao.id)
          const emUso = itens.filter(m => m.status_grade === 'em_utilizacao').length
          return (
            <Link key={secao.id} to={`/conteudos?busca=${encodeURIComponent(secao.nome)}`} className="scc-v8-reveal scc-v8-program-card group relative overflow-hidden rounded-xl border border-white/[0.085] bg-[#1f1f1f] p-4 transition hover:border-white/25 hover:bg-[#292929]">
              <span className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: cor }} />
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/20" style={{ color: cor }}>
                  <FolderOpen size={18} strokeWidth={1.8}/>
                </span>
                <ArrowUpRight size={18} className="text-white/30 transition group-hover:text-white" />
              </div>
              <h3 className="mt-3 truncate text-[15px] font-semibold">{secao.nome}</h3>
              <p className="mt-2 text-xs text-white/40">{itens.length} {itens.length === 1 ? 'material cadastrado' : 'materiais cadastrados'}</p>
              <div className="mt-3 flex items-center justify-between border-t border-white/[0.07] pt-2 text-xs text-white/55">
                <span>{emUso} em utilização</span>
                <span className="font-semibold" style={{ color: cor }}>Abrir seção <ArrowRight size={12} className="ml-1 inline" /></span>
              </div>
            </Link>
          )
        }) : (
          <div className="col-span-full rounded-2xl border border-dashed border-white/15 bg-[#1f1f1f] px-6 py-12 text-center">
            <FolderOpen size={32} className="mx-auto text-white/25"/>
            <p className="mt-4 text-sm font-semibold">Nenhuma seção cadastrada</p>
            <p className="mt-2 text-xs text-white/40">Crie sua primeira seção na Central de Materiais.</p>
          </div>
        )}
      </div>

      <div className="scc-ux-home-work mt-5 grid gap-3 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section className="scc-v8-reveal rounded-2xl border border-white/[.085] bg-[#1f1f1f]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.07] px-4 py-3 sm:px-5">
            <div>
              <h2 className="scc-ux-section-title">Materiais em destaque</h2>
              <p className="scc-ux-subtitle mt-1">Visão rápida dos registros cadastrados.</p>
            </div>
            <Link to="/conteudos" className="flex items-center gap-1 text-xs font-bold text-[#e2fa4a] hover:text-white">Ver todos <ArrowRight size={14}/></Link>
          </div>
          {carregando ? <p className="px-6 py-12 text-sm text-white/45">Carregando materiais...</p> : materiais.length ? (
            <div className="divide-y divide-white/[0.055]">
              {materiais.slice(0, 5).map(material => (
                <div key={material.id} className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.025] sm:px-5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[.05] text-[#e2fa4a]"><Clapperboard size={18}/></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white/85">{material.titulo}</p>
                    <p className="mt-1 text-[11px] text-white/40">{secoes.find(s => s.id === material.secao_id)?.nome ?? 'Seção'} · {material.codigo ?? 'Sem código'} · {material.duracao_segundos === null ? 'Duração pendente' : `${material.duracao_segundos}s`}</p>
                  </div>
                  <span className="hidden shrink-0 rounded-lg border border-white/10 bg-black/15 px-2.5 py-2 text-[11px] text-white/60 sm:block">{material.status_producao ? (descricoesStatus[material.status_producao] ?? material.status_producao) : 'Sem classificação'}</span>
                </div>
              ))}
            </div>
          ) : <p className="px-6 py-12 text-center text-sm text-white/40">Nenhum material cadastrado.</p>}
        </section>
        <section className="scc-v8-reveal flex min-w-0 flex-col rounded-2xl border border-white/[.085] bg-[#1f1f1f] p-4 sm:p-5">
          <h2 className="scc-ux-section-title">Acesso rápido</h2>
          <p className="scc-ux-subtitle mt-1">Encontre exatamente o que precisa.</p>
          <form onSubmit={pesquisar} className="mt-4 flex gap-2">
            <label htmlFor="pesquisa-dashboard" className="sr-only">Buscar material</label>
            <input id="pesquisa-dashboard" value={pesquisa} onChange={e => setPesquisa(e.target.value)} placeholder="Buscar material..." className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#050505] px-3.5 py-3 text-sm outline-none focus:border-[#e2fa4a]/50" />
            <button type="submit" aria-label="Pesquisar" className="rounded-xl bg-white px-3.5 text-black transition hover:bg-[#e2fa4a]"><Search size={19}/></button>
          </form>
          <div className="mt-4 space-y-2">
            {[
              ...(import.meta.env.VITE_REVOLUX_LAB !== 'false' ? [{ rota: '/revolux', nome: 'Revolux · BETA', Icone: Clapperboard }] : []),
              { rota: '/gravacao', nome: 'Gravação', Icone: Clapperboard },
              { rota: '/atualizacao', nome: 'Atualização', Icone: RefreshCcw },
              { rota: '/remocao', nome: 'Remoção', Icone: Clock3 },
            ].map(item => (
              <Link key={item.rota} to={item.rota} className="flex items-center gap-3 rounded-xl border border-white/[.08] bg-[#171717] p-3.5 text-sm text-white/70 transition hover:border-white/20 hover:text-white">
                <item.Icone size={17} className="text-[#e2fa4a]"/><span className="flex-1">{item.nome}</span><ArrowRight size={15} className="text-white/30"/>
              </Link>
            ))}
          </div>
          <p className="mt-auto pt-4 text-xs leading-5 text-white/50">Os dados exibidos respeitam as permissões do usuário conectado.</p>
        </section>
      </div>

      <footer className="mt-11 flex items-center justify-between border-t border-white/[0.06] pt-6 text-[11px] text-white/25">
        <span>SCC Produção · SCC SBT</span>
        <span>Gestão de conteúdos</span>
      </footer>
    </main>
  )
}
