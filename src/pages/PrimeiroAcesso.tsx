
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, ShieldCheck, CheckCircle2 } from 'lucide-react'
import logoBranca from '../assets/SCC SBT BRANCA.png'
import laco from '../assets/LAÇO_COLORIDO.png'
import { erroScc, processarScc } from '../components/FeedbackScc'
import { obterSupabase } from '../lib/supabase'

export default function PrimeiroAcesso() {
  const [senhaAtual, setSenhaAtual] = useState('')
  const [senhaNova, setSenhaNova] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [processando, setProcessando] = useState(false)
  const [concluido, setConcluido] = useState(false)
  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState('')
  const [visiveis,setVisiveis]=useState<Record<string,boolean>>({})
  function validar(mensagem:string){setErro(mensagem);erroScc(mensagem,'Revise os dados')}

  async function trocarSenha(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (processando) return

    setErro('')
    setMensagem('')

    if (senhaNova.length < 12 || senhaNova.length > 128) {
      validar('A senha deve ter entre 12 e 128 caracteres.')
      return
    }

    if (senhaNova !== confirmacao) {
      validar('As novas senhas não coincidem.')
      return
    }

    if (senhaAtual === senhaNova) {
      validar('A nova senha deve ser diferente da provisória.')
      return
    }

    setProcessando(true)
    const feedback=processarScc('Validando e protegendo sua nova senha.')

    try {
      const supabase = obterSupabase()

      const { data, error } = await supabase.functions.invoke(
        'trocar-senha-inicial',
        {
          body: { senhaAtual, senhaNova },
        }
      )

      if (error) {
        throw new Error('Não foi possível validar a troca de senha.')
      }

      if (data?.simulacao === true) {
        setMensagem('Simulação aprovada. Nenhuma senha foi alterada.')
        feedback.sucesso('Simulação aprovada. Nenhuma senha foi alterada.','Simulação concluída')
        return
      }

      if (data?.ok !== true || data?.simulacao !== false) {
        throw new Error('Resposta inesperada do servidor.')
      }

      setSenhaAtual('')
      setSenhaNova('')
      setConfirmacao('')

      await supabase.auth.signOut({ scope: 'local' })

      setConcluido(true)
      feedback.sucesso('Sua senha pessoal foi definida. Entre novamente com sua nova senha.','Senha definida com sucesso!')
    } catch (e) {
      const mensagemErro=e instanceof Error?e.message:'Ocorreu um erro inesperado.'
      setErro(mensagemErro)
      feedback.erro(mensagemErro)
    } finally {
      setProcessando(false)
    }
  }

  const campo='scc-login-input w-full rounded-xl border border-white/10 bg-[#050505] px-4 pr-12 text-white outline-none transition focus:border-blue-400/70 focus:ring-2 focus:ring-blue-500/10 disabled:opacity-50'
  const botao='scc-login-submit flex w-full items-center justify-center gap-2 rounded-xl bg-white font-extrabold text-black transition hover:bg-[#e4f900] disabled:cursor-not-allowed disabled:opacity-50'
  const campos=[
    {id:'senha-atual',label:'Senha provisória',valor:senhaAtual,alterar:setSenhaAtual,autoComplete:'current-password'},
    {id:'senha-nova',label:'Nova senha pessoal',valor:senhaNova,alterar:setSenhaNova,autoComplete:'new-password'},
    {id:'confirmar',label:'Confirmar nova senha',valor:confirmacao,alterar:setConfirmacao,autoComplete:'new-password'},
  ]

  return (
    <main className="scc-login-layout relative flex min-h-[100svh] flex-col overflow-hidden bg-[#050505] text-white">
      <img src={laco} alt="" draggable={false} className="scc-login-ribbon pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-center"/>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-black/10 to-black/60"/>
      <header className="scc-brand-header relative z-10 flex w-full items-center gap-4">
        <Link to="/" aria-label="Voltar à página inicial"><img src={logoBranca} alt="SCC SBT" className="scc-brand-logo w-auto object-contain"/></Link>
        <div className="scc-brand-title mx-auto hidden w-full items-center justify-center rounded-2xl border border-white/5 bg-[#050505]/95 font-extrabold tracking-[.1em] md:flex">PRIMEIRO ACESSO SCC PRODUÇÃO</div>
        <Link to="/" className="scc-brand-action ml-auto inline-flex items-center gap-2 rounded-xl bg-white font-extrabold text-black transition hover:bg-white/85"><ArrowLeft size={15}/> INÍCIO</Link>
      </header>

      <div className="scc-login-content relative z-10 flex flex-1 items-center justify-center">
        <section aria-labelledby="titulo-primeiro-acesso" className="scc-login-panel scc-first-access-panel w-full rounded-[28px] border border-white/15 bg-[#050505]/95 shadow-[0_35px_110px_rgba(0,0,0,.62)] backdrop-blur-2xl">
          <div className="mx-auto flex w-fit flex-col items-center">
            <img src={logoBranca} alt="SCC SBT" className="scc-login-logo w-auto object-contain"/>
            <span className="mt-4 text-center text-[10px] font-bold uppercase tracking-[.2em] text-white/35">Plataforma de gestão de conteúdos</span>
          </div>
          <div className="scc-login-heading text-center">
            <div className={'mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/[0.045] '+(concluido?'text-emerald-400':'text-[#e2fa00]')}>{concluido?<CheckCircle2 size={24}/>:<KeyRound size={22}/>}</div>
            <h1 id="titulo-primeiro-acesso" className="scc-login-title mt-4 font-extrabold tracking-tight">{concluido?'Senha definida!':'Bem-vindo ao SCC Produção.'}</h1>
            <p className="mt-3 text-sm leading-6 text-white/55">{concluido?'Sua senha foi atualizada. Entre novamente com sua senha pessoal.':'Para começar, substitua sua senha provisória por uma senha pessoal e segura.'}</p>
          </div>
          {concluido?<Link to="/login" className={botao+' mt-7'}>Acessar painel <ArrowRight size={17}/></Link>:<>
            <form onSubmit={trocarSenha} className="scc-login-fields space-y-4">
              {campos.map(c=><div key={c.id}>
                <label htmlFor={c.id} className="mb-2 block text-xs font-semibold text-white/75">{c.label}</label>
                <div className="relative">
                  <input id={c.id} type={visiveis[c.id]?'text':'password'} autoComplete={c.autoComplete} required value={c.valor} onChange={e=>c.alterar(e.target.value)} minLength={c.id==='senha-nova'?12:undefined} maxLength={c.id==='senha-atual'?undefined:128} disabled={processando} className={campo}/>
                  <button type="button" aria-label={(visiveis[c.id]?'Ocultar ':'Mostrar ')+c.label.toLowerCase()} aria-pressed={!!visiveis[c.id]} disabled={processando} onClick={()=>setVisiveis(v=>({...v,[c.id]:!v[c.id]}))} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-white/45 transition hover:text-white">{visiveis[c.id]?<EyeOff size={18}/>:<Eye size={18}/>}</button>
                </div>
                {c.id==='senha-nova'&&<p className="mt-2 text-[11px] leading-5 text-white/45">Utilize de 12 a 128 caracteres.</p>}
              </div>)}
              {erro&&<p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">{erro}</p>}
              {mensagem&&<p role="status" className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-3 text-sm text-amber-100">{mensagem}</p>}
              <button type="submit" disabled={processando} className={botao}>{processando?'Verificando…':'Definir minha senha'} <ArrowRight size={17}/></button>
            </form>
            <div className="mt-6 flex items-center justify-center gap-2 border-t border-white/10 pt-5 text-center text-[11px] leading-5 text-white/40"><ShieldCheck size={16} className="shrink-0 text-[#e2fa00]"/> A troca de senha é obrigatória para proteger seu acesso.</div>
          </>}
        </section>
      </div>
    </main>
  )
}
