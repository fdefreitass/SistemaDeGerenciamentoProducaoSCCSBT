import { useFeedbackScc, sucessoScc } from '../components/FeedbackScc'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Check, Copy, KeyRound, LockKeyhole, RefreshCw, Search, ShieldAlert, ShieldCheck, Trash2, UserRoundX, UserRoundCheck, Pencil, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { modoDemo, obterSupabase } from '../lib/supabase'
import { listarUsuarios, redefinirSenhaUsuario, gerenciarUsuario, renomearUsuario, alterarEmailUsuario, consultarVinculosUsuario, type VinculosUsuario, type AcaoGerenciamento, type UsuarioResumo } from '../services/usuarios'
import ConviteUsuario from '../components/ConviteUsuario'
import Avatar from '../components/Avatar'
import TransferenciaPendencias from '../components/TransferenciaPendencias'

type AcaoConta = Exclude<AcaoGerenciamento, 'alterar_papel'>


type SetorOrganizacional = 'producao' | 'master' | 'opec'
type CargoOrganizacional = 'adm_desenvolvedor' | 'diretor' | 'coordenador' | 'colaborador'
type Hierarquia = { perfil_id: string; setor: SetorOrganizacional | null; cargo: CargoOrganizacional }
const setores: Record<SetorOrganizacional, string> = { producao: 'Produção', master: 'Master', opec: 'OPEC' }
const cargos: Record<CargoOrganizacional, string> = { adm_desenvolvedor: 'ADM Desenvolvedor', diretor: 'Diretor', coordenador: 'Coordenador', colaborador: 'Colaborador' }

function HierarquiaOrganizacional({ usuarios, meuId, aoAtualizar }: { usuarios: UsuarioResumo[]; meuId?: string; aoAtualizar: (dados: Hierarquia[]) => void }) {
  const [registros, setRegistros] = useState<Hierarquia[]>([])
  const [selecionado, setSelecionado] = useState('')
  const [cargo, setCargo] = useState<Exclude<CargoOrganizacional, 'adm_desenvolvedor'>>('colaborador')
  const [setor, setSetor] = useState<SetorOrganizacional>('producao')
  const [ocupado, setOcupado] = useState(false)
  const [pronto, setPronto] = useState(false)
  const [mensagem, setMensagem] = useState('')
  const [falha, setFalha] = useState(false)

  async function consultar() {
    const { data, error } = await obterSupabase().from('hierarquia_perfis').select('perfil_id,setor,cargo')
    if (error) throw new Error('Não foi possível consultar a hierarquia.')
    return (data ?? []) as Hierarquia[]
  }
  useEffect(() => {
    let ativo = true
    setPronto(false)
    void consultar().then(dados => {
      if (ativo) { setRegistros(dados); aoAtualizar(dados); setPronto(true) }
    }).catch(() => {
      if (ativo) { setFalha(true); setMensagem('Não foi possível carregar a hierarquia.') }
    })
    return () => { ativo = false }
  }, [usuarios, aoAtualizar])

  function selecionar(id: string) {
    setSelecionado(id)
    setMensagem('')
    setFalha(false)
    const atual = registros.find(item => item.perfil_id === id)
    setCargo(atual?.cargo === 'diretor' || atual?.cargo === 'coordenador' ? atual.cargo : 'colaborador')
    setSetor(atual?.setor ?? 'producao')
  }

  const alvoHierarquia = usuarios.find(u => u.id === selecionado)
  const registroAtual = registros.find(item => item.perfil_id === selecionado)
  const podeSalvar = pronto && Boolean(alvoHierarquia) && selecionado !== meuId && registroAtual?.cargo !== 'adm_desenvolvedor' && !ocupado

  async function salvar() {
    if (!podeSalvar) return
    setOcupado(true)
    setMensagem('')
    setFalha(false)
    try {
      const valores = { setor: cargo === 'diretor' ? null : setor, cargo }
      const tabela = obterSupabase().from('hierarquia_perfis')
      const resultado = registroAtual
        ? await tabela.update(valores).eq('perfil_id', selecionado).select('perfil_id').single()
        : await tabela.insert({ perfil_id: selecionado, ...valores }).select('perfil_id').single()
      if (resultado.error || !resultado.data) throw new Error('Não foi possível salvar. Verifique sua autorização.')
      const dados = await consultar()
      setRegistros(dados)
      aoAtualizar(dados)
      setMensagem('Cargo e setor atualizados. O acesso compatível foi sincronizado no banco.')
    } catch (e) {
      setFalha(true)
      setMensagem(e instanceof Error ? e.message : 'Falha ao salvar a hierarquia.')
    } finally { setOcupado(false) }
  }

  function grupo(titulo: string, pessoas: UsuarioResumo[]) {
    return <div className="rounded-xl border border-white/10 bg-[#050505]/50 p-4">
      <h3 className="text-xs font-bold uppercase tracking-wider text-white/65">{titulo}</h3>
      {pessoas.length === 0 ? <p className="mt-3 text-xs text-white/40">Nenhum colaborador</p> :
        pessoas.map(u => {
          const h = registros.find(r => r.perfil_id === u.id)
          return <button key={u.id} type="button" disabled={ocupado || u.id === meuId || h?.cargo === 'adm_desenvolvedor'}
            onClick={() => selecionar(u.id)}
            className="mt-3 flex w-full items-center gap-2 rounded-lg p-2 text-left hover:bg-white/10 disabled:cursor-default">
            <Avatar id={u.id} nome={u.nome} tamanho={32}/>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{u.nome}</span>
              <span className="block text-xs text-white/50">{h ? cargos[h.cargo] : 'Não definido'}{!u.ativo ? ' · Inativo' : ''}</span></span>
          </button>
        })}
    </div>
  }
  const ordenados = [...usuarios].sort((a,b) => {
    const nivel = (u: UsuarioResumo) => registros.find(r => r.perfil_id === u.id)?.cargo === 'coordenador' ? 0 : 1
    return nivel(a) - nivel(b) || a.nome.localeCompare(b.nome, 'pt-BR')
  })
  return <section className="mt-7 rounded-2xl border border-white/10 bg-[#1f1f1f] p-5 sm:p-6">
    <h2 className="text-xl font-extrabold scc-ux-section-title">Hierarquia organizacional</h2>
    <p className="mt-2 text-xs leading-5 text-white/55 scc-ux-subtitle">Defina setor e cargo em um único lugar. Os acessos compatíveis são atualizados automaticamente.</p>
    {pronto && <>
      <div className="mt-5 space-y-3">
        {grupo('ADM Desenvolvedor', ordenados.filter(u => registros.some(h => h.perfil_id === u.id && h.cargo === 'adm_desenvolvedor')))}
        {grupo('Diretoria', ordenados.filter(u => registros.some(h => h.perfil_id === u.id && h.cargo === 'diretor')))}
        <div className="grid gap-3 lg:grid-cols-3">
          {(Object.keys(setores) as SetorOrganizacional[]).map(s => <div key={s}>{grupo(setores[s], ordenados.filter(u => registros.some(h => h.perfil_id === u.id && h.setor === s)))}</div>)}
        </div>
        {grupo('Sem hierarquia definida', ordenados.filter(u => !registros.some(h => h.perfil_id === u.id)))}
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-semibold text-white/65">Colaborador
          <select value={selecionado} disabled={ocupado} onChange={e => selecionar(e.target.value)} className="mt-2 w-full rounded-xl border border-white/15 bg-[#050505] px-3 py-3 text-sm text-white">
            <option value="">Selecione...</option>
            {ordenados.filter(u => u.id !== meuId && !registros.some(h => h.perfil_id === u.id && h.cargo === 'adm_desenvolvedor')).map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-white/65">Cargo
          <select value={cargo} disabled={ocupado || !selecionado} onChange={e => setCargo(e.target.value as typeof cargo)} className="mt-2 w-full rounded-xl border border-white/15 bg-[#050505] px-3 py-3 text-sm text-white">
            <option value="diretor">Diretor</option><option value="coordenador">Coordenador</option><option value="colaborador">Colaborador</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-white/65">Setor
          <select value={cargo === 'diretor' ? '' : setor} disabled={ocupado || !selecionado || cargo === 'diretor'} onChange={e => setSetor(e.target.value as SetorOrganizacional)} className="mt-2 w-full rounded-xl border border-white/15 bg-[#050505] px-3 py-3 text-sm text-white disabled:opacity-40">
            {cargo === 'diretor' && <option value="">Todos os setores</option>}
            {(Object.keys(setores) as SetorOrganizacional[]).map(s => <option key={s} value={s}>{setores[s]}</option>)}
          </select>
        </label>
      </div>
      <button type="button" disabled={!podeSalvar} onClick={() => void salvar()} className="mt-4 rounded-xl bg-white px-5 py-3 text-sm font-bold text-black disabled:opacity-35">{ocupado ? 'Salvando...' : 'Salvar hierarquia'}</button>
    </>}
    {mensagem && <p role={falha ? 'alert' : 'status'} className={`mt-4 text-sm ${falha ? 'text-red-300' : 'text-emerald-300'}`}>{mensagem}</p>}
  </section>
}

export default function Administracao() {
  const { perfil } = useAuth()
  const administrador = Boolean(!modoDemo && perfil?.ativo && perfil.papel === 'admin')
  const [usuarios, setUsuarios] = useState<UsuarioResumo[]>([])
  const [hierarquia, setHierarquia] = useState<Hierarquia[]>([])
  function descricaoCargo(id: string) {
    const h = hierarquia.find(item => item.perfil_id === id)
    return h ? cargos[h.cargo] + (h.setor ? ' · ' + setores[h.setor] : '') : 'Não definido'
  }
  const [carregando, setCarregando] = useState(true)
  const [atualizando, setAtualizando] = useState(false)
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [edicaoNome,setEdicaoNome]=useState<UsuarioResumo|null>(null)
  const [novoNome,setNovoNome]=useState('')
  const [novoEmail,setNovoEmail]=useState('')
  const [confirmarEmail,setConfirmarEmail]=useState(false)
  const emailAlterado=Boolean(edicaoNome&&novoEmail.trim().toLowerCase()!==(edicaoNome.email??'').toLowerCase())
  const podeEditarEmail=Boolean(edicaoNome&&edicaoNome.papel!=='admin'&&edicaoNome.id!==perfil?.id)
  const emailValido=novoEmail.trim().length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(novoEmail.trim())
  const [salvandoNome,setSalvandoNome]=useState(false)
  const [erroNome,setErroNome]=useState('')
  function abrirNome(usuario:UsuarioResumo){setEdicaoNome(usuario);setNovoNome(usuario.nome);setNovoEmail(usuario.email??'');setConfirmarEmail(false);setErroNome('');setErro('');setSucesso('')}
  async function salvarNome(){
    if(!administrador||!edicaoNome||salvandoNome||novoNome.trim().length<2||novoNome.trim().length>100)return
    setSalvandoNome(true);setErroNome('')
    try{await renomearUsuario(edicaoNome.id,edicaoNome.nome,novoNome);setEdicaoNome(v=>v?{...v,nome:novoNome.trim()}:v);await carregar();setSucesso('Nome do colaborador atualizado.');if(!emailAlterado)setEdicaoNome(null)}
    catch(e){setErroNome(e instanceof Error?e.message:'Não foi possível atualizar o nome.')}
    finally{setSalvandoNome(false)}
  }
  async function salvarEmail(){
    if(!administrador||!edicaoNome||!podeEditarEmail||salvandoNome||!emailAlterado||!emailValido||!confirmarEmail)return
    setSalvandoNome(true);setErroNome('')
    try{
      const email=await alterarEmailUsuario(edicaoNome.id,edicaoNome.email,novoEmail)
      setEdicaoNome(v=>v?{...v,email}:v);setNovoEmail(email);setConfirmarEmail(false)
      await carregar();setSucesso('E-mail de acesso atualizado.')
      if(novoNome.trim()===edicaoNome.nome)setEdicaoNome(null)
    }catch(e){setErroNome(e instanceof Error?e.message:'Não foi possível atualizar o e-mail.')}
    finally{setSalvandoNome(false)}
  }
  const [alvo, setAlvo] = useState<UsuarioResumo | null>(null)
  const [confirma, setConfirma] = useState(false)
  const [senhaProvisoria, setSenhaProvisoria] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [processando, setProcessando] = useState(false)
  const [alvoGestao, setAlvoGestao] = useState<UsuarioResumo | null>(null)
  const [acaoGestao, setAcaoGestao] = useState<AcaoConta>('desativar')
  const [confirmaGestao, setConfirmaGestao] = useState(false)
  const [nomeDigitado, setNomeDigitado] = useState('')
  const [processandoGestao, setProcessandoGestao] = useState(false)
  const [transferindoPendencias,setTransferindoPendencias]=useState(false)
  const [transferenciaConcluida,setTransferenciaConcluida]=useState('')
  const [previaVinculos,setPreviaVinculos]=useState<{id:string;dados:VinculosUsuario}|null>(null)
  const [erroVinculos,setErroVinculos]=useState('')
  const [revisaoVinculos,setRevisaoVinculos]=useState(0)
  const idPrevia=acaoGestao==='excluir'?alvoGestao?.id:undefined
  const vinculos=previaVinculos?.id===idPrevia?previaVinculos?.dados:undefined
  useEffect(()=>{
    let vigente=true
    if(!administrador||!idPrevia)return
    void consultarVinculosUsuario(idPrevia).then(dados=>{if(vigente)setPreviaVinculos({id:idPrevia,dados})}).catch(e=>{if(vigente)setErroVinculos(e instanceof Error?e.message:'Consulta indisponível.')})
    return()=>{vigente=false}
  },[administrador,idPrevia,revisaoVinculos])
  function atualizarVinculos(){setPreviaVinculos(null);setErroVinculos('');setConfirmaGestao(false);setRevisaoVinculos(v=>v+1)}
  const [sucesso, setSucesso] = useState('')
  useFeedbackScc(erro,sucesso)

  async function carregar() {
    if (!administrador) return
    setAtualizando(true)
    try {
      const dados = await listarUsuarios()
      setUsuarios(dados)
      setErro('')
    } catch {
      setErro('Não foi possível carregar a lista de usuários.')
    } finally {
      setCarregando(false)
      setAtualizando(false)
    }
  }

  useEffect(() => {
    let ativo = true
    if (administrador) {
      void listarUsuarios()
        .then(dados => { if (ativo) { setUsuarios(dados); setErro('') } })
        .catch(() => { if (ativo) setErro('Não foi possível carregar a lista de usuários.') })
        .finally(() => { if (ativo) setCarregando(false) })
    }
    return () => { ativo = false }
  }, [administrador])

  function fecharDialogo() {
    if (processando) return
    setAlvo(null)
    setConfirma(false)
    setSenhaProvisoria('')
    setCopiado(false)
  }

  async function confirmarRedefinicao() {
    if (!administrador || !alvo || !confirma || processando || alvo.papel === 'admin') return
    setProcessando(true)
    setErro('')
    try {
      const nova = await redefinirSenhaUsuario(alvo.id)
      setSenhaProvisoria(nova)
      setConfirma(false)
      await carregar()
      sucessoScc('Senha redefinida. Copie a senha provisória na tela anterior.')
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao redefinir senha.')
    } finally {
      setProcessando(false)
    }
  }

  async function copiarSenha() {
    if (!senhaProvisoria) return
    try {
      await navigator.clipboard.writeText(senhaProvisoria)
      setCopiado(true)
    } catch {
      setErro('Não foi possível copiar automaticamente. Selecione e copie a senha manualmente.')
    }
  }

  function abrirGestao(usuario: UsuarioResumo, acao: AcaoConta) {
    if (usuario.id === perfil?.id) return
    setPreviaVinculos(null)
    setErroVinculos('')
    setTransferenciaConcluida('')
    setTransferindoPendencias(false)
    setAlvoGestao(usuario)
    setAcaoGestao(acao)
    setConfirmaGestao(false)
    setNomeDigitado('')
    setErro('')
    setSucesso('')
  }

  function fecharGestao() {
    if (processandoGestao || transferindoPendencias) return
    setAlvoGestao(null)
    setConfirmaGestao(false)
    setNomeDigitado('')
  }

  async function executarGestao() {
    if (!administrador || !alvoGestao || !confirmaGestao || processandoGestao || transferindoPendencias || alvoGestao.id === perfil?.id) return
    if (acaoGestao === 'excluir' && (nomeDigitado !== alvoGestao.nome || !vinculos)) return

    const confirmacao = acaoGestao === 'excluir' ? nomeDigitado
      : acaoGestao === 'desativar' ? 'DESATIVAR' : 'REATIVAR'

    setProcessandoGestao(true)
    setErro('')
    setSucesso('')
    try {
      const resultado = await gerenciarUsuario(alvoGestao.id, acaoGestao, confirmacao)
      await carregar()
      setAlvoGestao(null)
      setSucesso(resultado.mensagem)
    } catch (e) {
      await carregar()
      setErro(e instanceof Error ? e.message : 'Não foi possível executar a ação.')
    } finally {
      setProcessandoGestao(false)
    }
  }

  if (!administrador) {
    return <section className="scc-fluid-content py-20">
      <h1 className="text-3xl font-bold scc-ux-title">Acesso restrito</h1>
      <p className="mt-3 text-white/50 scc-ux-subtitle">Esta área é exclusiva para administradores.</p>
      <Link to="/" className="mt-6 inline-block text-blue-400">Voltar ao início</Link>
    </section>
  }

  const termo = busca.trim().toLocaleLowerCase('pt-BR')
  const filtrados = usuarios.filter(u => (u.nome + ' ' + (u.email ?? '') + ' ' + descricaoCargo(u.id)).toLocaleLowerCase('pt-BR').includes(termo))
  const ativos = usuarios.filter(u => u.ativo).length
  const pendentes = usuarios.filter(u => u.troca_senha_pendente).length

  return (
    <main className="scc-fluid-content pb-20 pt-10">
      <Link to="/painel" className="text-sm text-white/50 hover:text-white">← Voltar ao painel</Link>
      <div className="scc-v8-reveal mt-8 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-xs font-bold tracking-widest text-blue-400">ADMINISTRAÇÃO SCC SBT</p>
          <h1 className="mt-3 text-3xl font-black sm:text-4xl scc-ux-title">Gerenciamento de Usuários</h1>
          <p className="mt-3 text-sm text-white/50 scc-ux-subtitle">Convites, fotos, permissões e recuperação segura de acesso.</p>
        </div>
        <button type="button" onClick={() => void carregar()} disabled={atualizando}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm text-white/70 transition hover:bg-white/5 disabled:opacity-40">
          <RefreshCw size={16} className={atualizando ? 'animate-spin' : ''} /> Atualizar lista
        </button>
      </div>
      <ConviteUsuario aoConvidar={() => void carregar()} />
      <HierarquiaOrganizacional usuarios={usuarios} meuId={perfil?.id} aoAtualizar={setHierarquia} />

      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { titulo: 'TOTAL DE USUÁRIOS', valor: usuarios.length },
          { titulo: 'USUÁRIOS ATIVOS', valor: ativos },
          { titulo: 'USUÁRIOS INATIVOS', valor: usuarios.length - ativos },
          { titulo: 'ATIVAÇÃO PENDENTE', valor: pendentes },
        ].map(indicador => <div key={indicador.titulo} className="rounded-2xl border border-white/10 bg-[#1f1f1f] px-5 py-5">
          <p className="text-[11px] font-semibold tracking-wide text-white/55">{indicador.titulo}</p>
          <p className="mt-3 text-3xl font-extrabold tabular-nums">{carregando ? '—' : indicador.valor}</p>
        </div>)}
      </div>

      <div className="relative mt-7">
        <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/40"/>
        <input aria-label="Buscar usuários" type="search" placeholder="Pesquisar nome, e-mail ou perfil..."
          value={busca} onChange={e => setBusca(e.target.value)}
          className="w-full rounded-xl border border-white/10 bg-[#050505] py-3 pl-11 pr-4 text-sm outline-none focus:border-blue-400" />
      </div>

      {sucesso && <p role="status" className="mt-5 rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-4 text-sm text-emerald-200">{sucesso}</p>}
      {erro && <p role="alert" className="mt-5 rounded-xl border border-red-400/25 bg-red-400/10 p-4 text-sm text-red-200">{erro}</p>}

      <section className="mt-4 overflow-hidden rounded-2xl border border-white/10 bg-[#1f1f1f]">
        <div className="overflow-x-auto">
          <table className="scc-admin-table w-full min-w-[1080px] table-fixed text-left text-sm">
            <colgroup>
              <col style={{width:'28%'}}/><col style={{width:'13%'}}/>
              <col style={{width:'17%'}}/><col style={{width:'14%'}}/><col style={{width:'28%'}}/>
            </colgroup>
            <thead className="bg-[#262626] text-[11px] uppercase tracking-wider text-white/55">
              <tr>
                <th scope="col" className="px-5 py-4">Colaborador</th>
                <th scope="col" className="px-5 py-4">Cargo e setor</th>
                <th scope="col" className="px-5 py-4">Situação</th>
                <th scope="col" className="px-5 py-4">Cadastrado</th>
                <th scope="col" className="px-5 py-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map(usuario => (
                <tr key={usuario.id} className="border-t border-white/10 transition hover:bg-white/[0.035]">
                  <td className="px-5 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar id={usuario.id} nome={usuario.nome} tamanho={44}/>
                      <div className="min-w-0 flex-1"><p className="truncate font-semibold" title={usuario.nome}>{usuario.nome}</p><p className="mt-1 break-all text-xs leading-4 text-white/60" title={usuario.email??undefined}>{usuario.email??'E-mail não cadastrado'}</p></div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-white/70">{descricaoCargo(usuario.id)}</td>
                  <td className="px-5 py-3.5">
                    <span className={usuario.ativo ? 'text-emerald-400' : 'text-red-400'}>
                      {usuario.ativo ? 'Ativo' : 'Inativo'}
                    </span>
                    {usuario.troca_senha_pendente && <p className="mt-1 text-[11px] text-amber-400">Aguardando ativação/senha</p>}
                  </td>
                  <td className="px-5 py-3.5 text-white/55">{new Date(usuario.criado_em).toLocaleDateString('pt-BR')}</td>
                  <td className="px-5 py-3.5 text-right">
                    {usuario.id === perfil?.id ? (
                      <div className="flex items-center justify-end gap-2"><span className="text-xs text-white/40">Sua conta</span><button type="button" onClick={()=>abrirNome(usuario)} title="Editar nome" aria-label={`Editar nome de ${usuario.nome}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white/65 hover:bg-white/10"><Pencil size={16}/></button></div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button type="button" onClick={()=>abrirNome(usuario)} title="Editar nome" aria-label={`Editar nome de ${usuario.nome}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white/65 hover:border-white/35 hover:bg-white/10 hover:text-white"><Pencil size={16}/></button>
                        {usuario.papel !== 'admin' && (
                          <button type="button" title="Redefinir senha" aria-label={`Redefinir senha de ${usuario.nome}`}
                            disabled={processando} onClick={() => {
                              setAlvo(usuario)
                              setConfirma(false)
                              setSenhaProvisoria('')
                              setCopiado(false)
                              setErro('')
                            }}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white/65 transition hover:border-amber-400/50 hover:bg-amber-400/10 hover:text-amber-300 disabled:opacity-40">
                            <KeyRound size={16}/>
                          </button>
                        )}
                        <button type="button"
                          onClick={() => abrirGestao(usuario, usuario.ativo ? 'desativar' : 'reativar')}
                          title={usuario.ativo ? 'Desativar acesso' : 'Reativar acesso'}
                          aria-label={`${usuario.ativo ? 'Desativar' : 'Reativar'} acesso de ${usuario.nome}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white/65 transition hover:border-white/35 hover:bg-white/[0.07]">
                          {usuario.ativo ? <UserRoundX size={16}/> : <UserRoundCheck size={16}/>}
                        </button>
                        <button type="button" onClick={() => abrirGestao(usuario, 'excluir')}
                          title="Excluir usuário" aria-label={`Excluir usuário ${usuario.nome}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-400/20 text-red-300/65 transition hover:border-red-400/55 hover:bg-red-400/10 hover:text-red-300">
                          <Trash2 size={16}/>
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {carregando && <p className="p-8 text-center text-sm text-white/50">Carregando colaboradores...</p>}
        {!carregando && filtrados.length === 0 && !erro && <p className="p-8 text-center text-sm text-white/50">Nenhum usuário encontrado.</p>}
      </section>

      <p className="mt-5 text-xs leading-5 text-white/45">
        As fotos permanecem privadas; responsáveis atribuídos a materiais visíveis também são identificados na grade.
        Ao redefinir uma senha, a anterior deixa de funcionar e o colaborador deverá criar uma nova.
      </p>

      {edicaoNome && <div className="scc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-sm">
        <section role="dialog" aria-modal="true" aria-labelledby="titulo-editar-nome" className="w-full max-w-[520px] rounded-3xl border border-white/15 bg-[#1f1f1f] p-6 shadow-2xl sm:p-8">
          <div className="flex items-start justify-between gap-3"><div><Pencil size={26} className="text-[#e2fa00]"/><h2 id="titulo-editar-nome" className="mt-4 text-xl font-extrabold scc-ux-section-title">Editar colaborador</h2></div><button type="button" disabled={salvandoNome} onClick={()=>setEdicaoNome(null)} aria-label="Fechar janela" className="rounded-lg border border-white/10 p-2 text-white/65"><X size={18}/></button></div>
          <form onSubmit={e=>{e.preventDefault();void salvarNome()}} className="mt-5 space-y-4">
            <label className="block text-xs font-semibold text-white/70">Nome completo<input autoFocus required minLength={2} maxLength={100} disabled={salvandoNome} value={novoNome} onChange={e=>setNovoNome(e.target.value)} className="mt-2 w-full rounded-xl border border-white/15 bg-[#050505] p-3 text-sm text-white outline-none focus:border-[#e2fa00]"/></label>
            <label className="block text-xs font-semibold text-white/70">E-mail de acesso<input type="email" maxLength={254} readOnly={!podeEditarEmail} disabled={salvandoNome} value={novoEmail} onChange={e=>{setNovoEmail(e.target.value);setConfirmarEmail(false);setErroNome('')}} className="mt-2 w-full rounded-xl border border-white/15 bg-[#050505] p-3 text-sm text-white outline-none focus:border-[#e2fa00] read-only:text-white/55"/></label>
            <p className="text-xs leading-5 text-white/55">O novo e-mail será usado para login, recuperação de acesso e futuras notificações. Nome e e-mail podem ser salvos separadamente. A senha, o cargo e os registros permanecem.</p>{!podeEditarEmail&&<p className="text-xs text-amber-200">Para proteger o acesso administrativo, a troca de e-mail de administradores exige procedimento seguro separado.</p>}{emailAlterado&&podeEditarEmail&&<label className="flex items-start gap-2 text-xs leading-5 text-amber-200"><input type="checkbox" className="mt-1 accent-[#e2fa00]" checked={confirmarEmail} disabled={salvandoNome} onChange={e=>setConfirmarEmail(e.target.checked)}/>Confirmo que o novo endereço pertence ao colaborador e pode receber mensagens de recuperação de acesso.</label>}
            {erroNome&&<p role="alert" className="rounded-xl bg-red-400/10 p-3 text-sm text-red-200">{erroNome}</p>}
            <div className="flex flex-wrap justify-end gap-3"><button type="button" disabled={salvandoNome} onClick={()=>setEdicaoNome(null)} className="rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold text-white/75 disabled:opacity-40">Cancelar</button><button type="submit" disabled={salvandoNome||novoNome.trim().length<2||novoNome.trim()===edicaoNome.nome} className="rounded-xl bg-[#e2fa00] px-5 py-3 text-sm font-bold text-black disabled:opacity-40">{salvandoNome?'Salvando…':'Salvar nome'}</button>{podeEditarEmail&&<button type="button" disabled={salvandoNome||!emailAlterado||!emailValido||!confirmarEmail} onClick={()=>void salvarEmail()} className="rounded-xl bg-[#e2fa00] px-5 py-3 text-sm font-bold text-black disabled:opacity-40">{salvandoNome?'Salvando…':'Salvar e-mail'}</button>}</div>
          </form>
        </section>
      </div>}

      {alvoGestao && (
        <div className="scc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="titulo-gestao"
            className="w-full max-w-[640px] max-h-[calc(100dvh-32px)] overflow-y-auto rounded-3xl border border-white/15 bg-[#1f1f1f] p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                {acaoGestao === 'excluir'
                  ? <Trash2 size={28} className="text-red-400"/>
                  : <ShieldCheck size={28} className="text-blue-400"/>}
                <h2 id="titulo-gestao" className="mt-4 text-2xl font-extrabold scc-ux-section-title">
                  {acaoGestao === 'excluir' ? 'Excluir usuário'
                    : acaoGestao === 'desativar' ? 'Desativar acesso' : 'Reativar acesso'}
                </h2>
              </div>
              <button type="button" onClick={fecharGestao} disabled={processandoGestao||transferindoPendencias}
                aria-label="Fechar janela" className="rounded-lg border border-white/10 p-2 text-white/65 hover:text-white disabled:opacity-40"><X size={18}/></button>
            </div>
            <div className="mt-5 flex items-center gap-3 rounded-xl border border-white/10 p-3">
              <Avatar id={alvoGestao.id} nome={alvoGestao.nome} tamanho={42}/>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{alvoGestao.nome}</p>
                <p className="text-xs text-white/50">Atual: {descricaoCargo(alvoGestao.id)} · {alvoGestao.ativo ? 'Ativo' : 'Inativo'}</p>
              </div>
            </div>

            {acaoGestao === 'excluir' && (
              <div className="mt-6 space-y-4">
                <p className="rounded-xl border border-red-400/25 bg-red-400/5 p-4 text-sm leading-6 text-white/75">
                  Esta operação exclui definitivamente o login e retira a conta da lista de usuários. Não pode ser desfeita.
                  Tarefas, materiais, comentários e registros históricos serão preservados com a autoria original. Não é necessário transferir entregas antigas.
                  Se desejar permitir um retorno futuro, use <strong>Desativar acesso</strong>.
                </p>
                <div className="rounded-xl border border-white/10 bg-[#101010] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">Registros vinculados ao colaborador</h3><button type="button" disabled={processandoGestao||transferindoPendencias} onClick={atualizarVinculos} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs text-white/70"><RefreshCw size={14}/> Atualizar</button></div>
                  {erroVinculos?<p role="alert" className="mt-3 text-xs text-red-300">{erroVinculos}</p>:!vinculos?<p role="status" className="mt-3 text-xs text-white/60">Consultando registros no banco…</p>:<>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {[{t:'Tarefas vinculadas',n:vinculos.tarefas},{t:'Tarefas concluídas',n:vinculos.tarefas_concluidas},{t:'Materiais vinculados',n:vinculos.materiais},{t:'Atividades de produção',n:vinculos.atividades_producao}].map(i=><div key={i.t} className="rounded-lg border border-white/10 p-3"><p className="text-xs text-white/60">{i.t}</p><p className="mt-1 text-xl font-bold tabular-nums">{i.n}</p></div>)}
                    </div>
                    <div className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-5 text-amber-200"><strong>{vinculos.tarefas_abertas}</strong> tarefa(s) não concluída(s) como responsável ou participante · <strong>{vinculos.materiais_atribuidos}</strong> material(is) com atribuição. Você pode transferir as tarefas pendentes em massa abaixo. Materiais permanecem inalterados.</div>
                    <details className="mt-3 text-xs text-white/70"><summary className="cursor-pointer font-semibold">Ver contagem detalhada dos registros</summary><dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-2">
                      {[['Tarefas criadas',vinculos.tarefas_criadas],['Materiais criados',vinculos.materiais_criados],['Comentários',vinculos.comentarios],['Atividades do Kanban',vinculos.atividades_tarefa],['Anexos',vinculos.anexos],['Registros de tempo',vinculos.tempos],['Histórico de materiais',vinculos.historico_materiais],['Solicitações da grade',vinculos.solicitacoes],['Revisões de solicitações',vinculos.revisoes],['Seções criadas',vinculos.secoes],['Padronizações',vinculos.padronizacoes],['Histórico de padronizações',vinculos.historico_padronizacoes],['Uploads',vinculos.uploads],['Notificações da central',vinculos.notificacoes_central],['Notificações de tarefas',vinculos.notificacoes_tarefa]].map(([rotulo,n])=><div key={rotulo} className="contents"><dt>{rotulo}</dt><dd className="text-right font-semibold tabular-nums">{n}</dd></div>)}
                    </dl><p className="mt-3 text-white/45">As categorias se sobrepõem. Não some as contagens como um total único. Tarefas e materiais vinculados são contados sem duplicação.</p></details>
                    <p className="mt-3 text-xs text-emerald-300">Os registros acima permanecem no sistema após a exclusão do acesso.</p>
                  </>}
                </div>
                {transferenciaConcluida&&<p role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-300">{transferenciaConcluida}</p>}
                {vinculos&&vinculos.tarefas_abertas>0&&<TransferenciaPendencias key={alvoGestao.id} origem={alvoGestao} usuarios={usuarios} desabilitado={processandoGestao} onOcupado={setTransferindoPendencias} onConcluida={r=>{setTransferenciaConcluida(r.tarefas+' tarefa(s) transferida(s). O histórico foi preservado.');atualizarVinculos()}}/>}
                <label htmlFor="confirmar-exclusao" className="block text-xs font-semibold text-white/70">
                  Digite exatamente <strong className="text-white">{alvoGestao.nome}</strong> para confirmar
                </label>
                <input id="confirmar-exclusao" value={nomeDigitado} autoComplete="off"
                  onChange={e => setNomeDigitado(e.target.value)} placeholder="Nome do colaborador"
                  className="w-full rounded-xl border border-white/15 bg-[#050505] px-4 py-3 text-sm outline-none focus:border-red-400" />
              </div>
            )}

            {acaoGestao === 'desativar' && (
              <p className="mt-5 text-sm leading-6 text-white/65">
                A pessoa continuará registrada para preservar a autoria e o histórico, mas perderá imediatamente o acesso às informações protegidas do SCC Produção.
              </p>
            )}
            {acaoGestao === 'reativar' && (
              <p className="mt-5 text-sm leading-6 text-white/65">
                A conta voltará a ter acesso conforme seu papel atual e situação da senha.
              </p>
            )}

            {erro && <p role="alert" className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-200">{erro}</p>}

            <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 p-4 text-sm leading-5 text-white/70">
              <input type="checkbox" checked={confirmaGestao} onChange={e => setConfirmaGestao(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-blue-400"/>
              Confirmo que revisei o usuário, a ação selecionada e suas consequências.
            </label>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button type="button" onClick={fecharGestao} disabled={processandoGestao||transferindoPendencias}
                className="rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold text-white/75 disabled:opacity-40">
                Cancelar
              </button>
              <button type="button" onClick={() => void executarGestao()}
                disabled={processandoGestao || transferindoPendencias || !confirmaGestao ||
                  (acaoGestao === 'excluir' && (nomeDigitado !== alvoGestao.nome || !vinculos))}
                className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-35 ${acaoGestao === 'excluir' ? 'bg-red-500 text-white' : 'bg-white text-black'}`}>
                {acaoGestao === 'excluir' && <Trash2 size={16}/>}
                {processandoGestao ? 'Processando...' :
                  acaoGestao === 'excluir' ? 'Excluir definitivamente' :
                  acaoGestao === 'desativar' ? 'Desativar conta' : 'Reativar conta'}
              </button>
            </div>
          </section>
        </div>
      )}

      {alvo && (
        <div className="scc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="titulo-redefinicao"
            className="w-full max-w-[520px] rounded-3xl border border-white/15 bg-[#1f1f1f] p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <ShieldAlert size={28} className={senhaProvisoria ? 'text-emerald-400' : 'text-amber-400'} />
                <h2 id="titulo-redefinicao" className="mt-4 text-2xl font-extrabold scc-ux-section-title">
                  {senhaProvisoria ? 'Senha provisória gerada' : 'Redefinir senha do usuário'}
                </h2>
              </div>
              <button type="button" onClick={fecharDialogo} disabled={processando}
                aria-label="Fechar" className="rounded-lg border border-white/10 p-2 text-white/65 hover:text-white"><X size={18} /></button>
            </div>
            <p className="mt-4 text-sm leading-6 text-white/65">
              {senhaProvisoria
                ? 'A senha antiga foi substituída. Copie a senha abaixo e envie somente ao colaborador em um canal privado. Ela não poderá ser consultada novamente nesta página.'
                : <>A conta <strong className="text-white">{alvo.nome}</strong> receberá uma nova senha provisória. O acesso à Central de Materiais ficará bloqueado até a troca obrigatória.</>}
            </p>
            {senhaProvisoria ? (
              <div className="mt-6 space-y-3">
                <label htmlFor="senha-provisoria" className="text-xs font-semibold text-white/60">Senha provisória — mostrada uma única vez</label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input id="senha-provisoria" aria-label="Senha provisória gerada" value={senhaProvisoria} readOnly
                    className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#050505] p-3 font-mono text-xs text-white" />
                  <button type="button" onClick={() => void copiarSenha()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-black">
                    {copiado ? <Check size={15}/> : <Copy size={15}/>}
                    {copiado ? 'Copiada!' : 'Copiar'}
                  </button>
                </div>
              </div>
            ) : (
              <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm leading-5 text-white/70">
                <input type="checkbox" checked={confirma} onChange={e => setConfirma(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-amber-400" />
                Confirmo que desejo substituir a senha do usuário e entendo que ele precisará realizar uma nova ativação de senha.
              </label>
            )}
            <div className="mt-7 flex justify-end gap-3">
              <button type="button" onClick={fecharDialogo} disabled={processando}
                className="rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold text-white/75">
                {senhaProvisoria ? 'Concluir e fechar' : 'Cancelar'}
              </button>
              {!senhaProvisoria && <button type="button" disabled={!confirma || processando}
                onClick={() => void confirmarRedefinicao()}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-black disabled:cursor-not-allowed disabled:opacity-35">
                <LockKeyhole size={17}/> {processando ? 'Redefinindo...' : 'Gerar nova senha'}
              </button>}
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
