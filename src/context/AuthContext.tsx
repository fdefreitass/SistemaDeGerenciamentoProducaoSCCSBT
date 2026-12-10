import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { modoDemo, supabase } from '../lib/supabase'
import type { Perfil } from '../types/materiais'

type AuthState = {
  carregando: boolean
  faseAcesso: 'sessao' | 'perfil'
  email: string | null
  perfil: Perfil | null
  erro: string | null
  sair: () => Promise<void>
  recarregarPerfil: () => Promise<void>
  revisaoAvatar: number
  atualizarAvatar: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [carregando, setCarregando] = useState(!modoDemo)
  const [faseAcesso, setFaseAcesso] = useState<'sessao'|'perfil'>('sessao')
  const [email, setEmail] = useState<string | null>(null)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [revisaoAvatar, setRevisaoAvatar] = useState(0)

  useEffect(() => {
    if (modoDemo) return
    if (!supabase) {
      setErro('Credenciais de desenvolvimento ausentes. Configure o .env.local.')
      setCarregando(false)
      return
    }

    let ativo = true
    let requisicao = 0
    const client = supabase
    async function carregar() {
      const atual = ++requisicao
      if (ativo) setFaseAcesso('sessao')
      if (!navigator.onLine) { if (ativo) setCarregando(false); return }
      const { data: usuario, error: erroUsuario } = await client.auth.getUser()
      if (!ativo || atual !== requisicao) return
      if (erroUsuario && (erroUsuario.name === 'AuthRetryableFetchError' || erroUsuario.status === 0 || (erroUsuario.status ?? 0) >= 500)) {
        if(navigator.onLine) setErro('Não foi possível validar a sessão. Tente novamente.')
        setCarregando(false)
        return
      }
      if (erroUsuario || !usuario.user) {
        setEmail(null)
        setPerfil(null)
        setErro(null)
        setCarregando(false)
        return
      }
      setFaseAcesso('perfil')
      const { data: perfilAtual, error: erroPerfil } = await client
        .from('perfis')
        .select('id, nome, papel, ativo, troca_senha_pendente')
        .eq('id', usuario.user.id)
        .maybeSingle()
      if (!ativo || atual !== requisicao) return
      if (!navigator.onLine) { setCarregando(false); return }
      setEmail(usuario.user.email ?? null)
      setPerfil((perfilAtual as Perfil | null) ?? null)
      setErro(erroPerfil ? 'Não foi possível verificar seu perfil.' : null)
      setCarregando(false)
    }

    const atualizar = () => { void carregar().catch(() => { if (ativo) { if(navigator.onLine)setErro('Não foi possível validar a sessão. Tente novamente.');setCarregando(false) } }) }
    atualizar()
    window.addEventListener('online', atualizar)
    const { data: { subscription } } = client.auth.onAuthStateChange(() => {
      // Não executar chamadas Supabase assíncronas dentro do callback de Auth.
      setTimeout(() => { if (ativo) atualizar() }, 0)
    })
    return () => { ativo = false; requisicao++; window.removeEventListener('online', atualizar); subscription.unsubscribe() }
  }, [])

  async function recarregarPerfil() {
    if (!supabase || modoDemo) return
    const { data: usuario, error: erroUsuario } = await supabase.auth.getUser()
    if (erroUsuario || !usuario.user) throw new Error('Sessão não identificada.')
    const { data, error } = await supabase.from('perfis')
      .select('id, nome, papel, ativo, troca_senha_pendente')
      .eq('id', usuario.user.id).single()
    if (error || !data) throw new Error('Não foi possível atualizar seu perfil.')
    setPerfil(data as Perfil)
    setEmail(usuario.user.email ?? null)
  }

  function atualizarAvatar() {
    setRevisaoAvatar(valor => valor + 1)
  }

  async function sair() {
    if (supabase) await supabase.auth.signOut()
    setEmail(null)
    setPerfil(null)
  }

  return (
    <AuthContext.Provider value={{ carregando, faseAcesso, email, perfil, erro, sair, recarregarPerfil, revisaoAvatar, atualizarAvatar }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const contexto = useContext(AuthContext)
  if (!contexto) throw new Error('useAuth requer AuthProvider')
  return contexto
}
