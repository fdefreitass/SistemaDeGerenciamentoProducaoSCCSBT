import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw, ShieldCheck, Mail, History, Clock, AlertTriangle } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { eventos, type Evento } from '../../supabase/functions/scc-email-teste/modelo'

export type ResumoEmail={global:boolean;regras_ativas:number;pendente:number;processando:number;aceito:number;aceito_mes:number;falha:number;ignorado:number;tentativas_24h:number;tentativas_31d:number;testes_24h:number;testes_31d:number;limite_24h:number;limite_31d:number;consultado_em:string}
type Registro={id:string;estado:string;tentativas:number;criado_em:string;proxima_em:string;aceito_em:string|null;destinatario:string|null;erro:string|null;evento:string|null;colaborador:string|null;revisao_modelo:string|null;revisado:boolean}
type Trilha={id:number;fila_id:string;acao:string;estado:string;tentativas:number;evento:string|null;detalhe:string|null;criado_em:string;administrador:string|null}
type Teste={janela:number;evento:string;estado:string;criado_em:string;finalizado_em:string|null;detalhe:string|null;administrador:string|null}
type Painel={resumo:ResumoEmail;total:number;registros:Registro[];trilha:Trilha[];testes:Teste[]}
const estados:Record<string,string>={todos:'Todos os estados',pendente:'Pendente',processando:'Processando',aceito:'Aceito pelo Gmail',falha:'Falha / não confirmado',ignorado:'Ignorado / cancelado',reservado:'Reservado · sem confirmação',incerto:'Envio não confirmado'}
const acoes:Record<string,string>={enfileirado:'Enfileirado',estado:'Estado atualizado',removido:'Registro removido',registro_anterior:'Registro anterior',cancelado:'Cancelado pelo administrador',revisado:'Falha revisada'}
const nomeEvento=(v:string|null)=>v==='comunicado_personalizado'?'Comunicado personalizado':v?eventos[v as Evento]??v:'Evento indisponível'
const data=(v:string|null)=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}):'—'
const card='rounded-2xl border border-white/10 bg-[#1f1f1f] p-4 sm:p-6'
const btn='inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2.5 text-xs font-semibold text-white/80 hover:bg-white/10 disabled:opacity-40'
function cor(s:string){return s==='aceito'?'text-emerald-300':s==='falha'||s==='incerto'?'text-red-300':s==='pendente'||s==='processando'||s==='reservado'?'text-amber-300':'text-white/60'}
export default function AuditoriaEmail(){
 const [painel,setPainel]=useState<Painel|null>(null)
 const [estado,setEstado]=useState('todos')
 const [pagina,setPagina]=useState(0)
 const [aba,setAba]=useState<'fila'|'trilha'|'testes'>('fila')
 const [carregando,setCarregando]=useState(true)
 const [ocupado,setOcupado]=useState(false)
 const [erro,setErro]=useState('')
 const [feedback,setFeedback]=useState('')
 const [confirmar,setConfirmar]=useState<{id:string;acao:'cancelar'|'revisar'}|null>(null)
 const seq=useRef(0)
 const carregar=useCallback(async()=>{
  if(!supabase)return
  const atual=++seq.current
  setCarregando(true);setErro('')
  try{
   const {data,error}=await supabase.rpc('scc_email_painel',{p_estado:estado,p_offset:pagina*25,p_limite:25})
   if(atual!==seq.current)return
   if(error||!data?.resumo)throw Error('Consulta indisponível')
   setPainel(data as Painel)
  }catch{if(atual===seq.current){setPainel(null);setErro('Não foi possível consultar a auditoria. Verifique o acesso e tente novamente.')}}
  finally{if(atual===seq.current)setCarregando(false)}
 },[estado,pagina])
 useEffect(()=>{void carregar();return()=>{seq.current++}},[carregar])
 async function executar(){
  if(!supabase||!confirmar||ocupado)return
  setOcupado(true);setErro('');setFeedback('')
  try{
   const {data,error}=await supabase.rpc('scc_email_acao',{p_id:confirmar.id,p_acao:confirmar.acao})
   if(error||data!==true)throw Error('A ação não foi confirmada. O estado do registro pode ter mudado.')
   setFeedback(confirmar.acao==='cancelar'?'Item pendente cancelado. Nenhuma nova tentativa será feita.':'Revisão registrada. Nenhum reenvio ou confirmação de entrega foi realizado.')
   setConfirmar(null);await carregar()
  }catch(e){setConfirmar(null);await carregar();setErro(e instanceof Error?e.message:'Ação não confirmada. Atualize o painel.')}
  finally{setOcupado(false)}
 }
 const r=painel?.resumo
 return <section className={card+' mt-4'}>
  <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 text-xl font-extrabold scc-ux-section-title"><Mail size={20}/> Auditoria de e-mails</h2><p className="mt-2 text-xs leading-5 text-white/55">Fila operacional, tentativas, cotas internas e trilha administrativa.</p></div><button type="button" disabled={carregando||ocupado} onClick={()=>{setConfirmar(null);void carregar()}} className={btn}><RefreshCw size={15}/> Atualizar auditoria</button></div>
  {erro&&<p role="alert" className="mt-4 rounded-xl bg-red-400/10 p-3 text-sm text-red-200">{erro}</p>}
  {feedback&&<p role="status" className="mt-4 rounded-xl bg-emerald-400/10 p-3 text-sm text-emerald-300">{feedback}</p>}
  {r&&<>
   <div className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-[#101010] p-4"><ShieldCheck size={20} className="shrink-0 text-[#e2fa00]"/><div><p className="text-sm font-bold">Envio global: {r.global?'habilitado':'desativado'}</p><p className="mt-1 text-xs text-white/55">{r.regras_ativas} regras habilitadas · consulta em {data(r.consultado_em)}. Este painel não altera a autorização de envio.</p></div></div>
   <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-5">{(['pendente','processando','aceito','falha','ignorado'] as const).map(s=><button key={s} type="button" disabled={ocupado} onClick={()=>{setEstado(s);setPagina(0);setAba('fila');setConfirmar(null)}} className="rounded-xl border border-white/10 bg-[#101010] p-3 text-left hover:border-white/30"><span className="block text-xs text-white/60">{estados[s]}</span><strong className={'mt-2 block text-2xl tabular-nums '+cor(s)}>{r[s]}</strong></button>)}</div>
   <div className="mt-4 grid gap-3 sm:grid-cols-2">{[{titulo:'Últimas 24 horas',usado:r.tentativas_24h,limite:r.limite_24h,testes:r.testes_24h},{titulo:'Últimos 31 dias',usado:r.tentativas_31d,limite:r.limite_31d,testes:r.testes_31d}].map(c=><div key={c.titulo} className="rounded-xl border border-white/10 bg-[#101010] p-4"><p className="text-xs font-semibold text-white/65">{c.titulo}</p><p className="mt-2 text-xl font-bold tabular-nums">{c.usado} / {c.limite}</p><div role="progressbar" aria-label={c.titulo+' · cota operacional'} aria-valuemin={0} aria-valuemax={c.limite} aria-valuenow={Math.min(c.usado,c.limite)} className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#e2fa00]" style={{width:Math.min(100,c.usado/c.limite*100)+'%'}}/></div><p className="mt-2 text-[11px] text-white/50">{c.testes} teste(s) manual(is) reservado(s), contabilizados separadamente.</p></div>)}</div>
   <p className="mt-2 text-[11px] leading-5 text-white/50">Limites internos de tentativas operacionais; não representam as cotas oficiais ou o consumo total da conta Gmail. Aceito pelo Gmail não confirma entrega ou leitura.</p>
  </>}
  <div className="mt-5 flex flex-wrap gap-2">{([{id:'fila',nome:'Fila e histórico',Icone:Mail},{id:'trilha',nome:'Trilha de auditoria',Icone:History},{id:'testes',nome:'Testes manuais',Icone:Clock}] as const).map(({id,nome,Icone})=><button key={id} type="button" aria-pressed={aba===id} disabled={ocupado} onClick={()=>{setAba(id);setConfirmar(null)}} className={btn+(aba===id?' bg-white !text-black':'')}><Icone size={15}/>{nome}</button>)}</div>
  {carregando?<p className="py-8 text-sm text-white/50">Consultando auditoria…</p>:painel&&<>
   {aba==='fila'&&<div className="mt-4 space-y-3">
    <label className="block text-xs font-semibold text-white/65">Filtrar por estado<select value={estado} disabled={ocupado} onChange={e=>{setEstado(e.target.value);setPagina(0);setConfirmar(null)}} className="mt-2 block w-full rounded-xl border border-white/15 bg-[#101010] p-3 text-sm sm:max-w-xs">{['todos','pendente','processando','aceito','falha','ignorado'].map(s=><option key={s} value={s}>{estados[s]}</option>)}</select></label>
    {painel.registros.length===0?<p className="rounded-xl border border-white/10 bg-[#101010] p-6 text-center text-sm text-white/50">Nenhum registro para este filtro.</p>:painel.registros.map(f=><article key={f.id} className="rounded-xl border border-white/10 bg-[#101010] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">{nomeEvento(f.evento)}</h3><span className={'text-xs font-bold '+cor(f.estado)}>{estados[f.estado]??f.estado}</span></div><p className="mt-2 break-all text-xs text-white/70">{f.colaborador??'Colaborador indisponível'} · {f.destinatario??'Endereço ainda não reivindicado'}</p><p className="mt-1 text-xs text-white/50">Criado: {data(f.criado_em)} · {f.tentativas} tentativa(s) · modelo rev. {f.revisao_modelo??'—'}</p>{f.estado==='pendente'&&<p className="mt-1 text-xs text-white/50">Elegível a partir de: {data(f.proxima_em)}</p>}{f.aceito_em&&<p className="mt-1 text-xs text-white/50">Aceito em: {data(f.aceito_em)}</p>}{f.erro&&<p className="mt-2 break-words text-xs text-amber-200">{f.erro}</p>}<p className="mt-2 break-all text-[10px] text-white/40">ID: {f.id}</p>
     {f.revisado&&<p className="mt-2 text-xs text-emerald-300">Falha revisada manualmente</p>}
     {confirmar?.id===f.id?<div className="mt-3 rounded-lg border border-amber-400/20 p-3"><p className="text-xs text-amber-200">{confirmar.acao==='cancelar'?'Cancelar a próxima tentativa deste item?':'Registrar que esta falha foi analisada? Isso não confirma entrega nem reenvia.'}</p><div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={ocupado} onClick={()=>void executar()} className={btn}>Confirmar</button><button type="button" disabled={ocupado} onClick={()=>setConfirmar(null)} className={btn}>Voltar</button></div></div>:<div className="mt-3 flex flex-wrap gap-2">{f.estado==='pendente'&&<button type="button" disabled={ocupado} onClick={()=>setConfirmar({id:f.id,acao:'cancelar'})} className={btn}>Cancelar pendente</button>}{f.estado==='falha'&&!f.revisado&&<button type="button" disabled={ocupado} onClick={()=>setConfirmar({id:f.id,acao:'revisar'})} className={btn}>Registrar revisão</button>}</div>}
    </article>)}
    <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-white/50">{painel.total} registro(s) · página {pagina+1}</span><div className="flex gap-2"><button type="button" disabled={ocupado||pagina===0} onClick={()=>{setPagina(v=>v-1);setConfirmar(null)}} className={btn}>Anterior</button><button type="button" disabled={ocupado||(pagina+1)*25>=painel.total} onClick={()=>{setPagina(v=>v+1);setConfirmar(null)}} className={btn}>Próxima</button></div></div>
    <p className="flex items-start gap-2 text-xs leading-5 text-white/50"><AlertTriangle size={15} className="shrink-0"/> Reenvio manual não habilitado. Confira a caixa institucional em casos de resultado incerto para evitar duplicidade.</p>
   </div>}
   {aba==='trilha'&&<div className="mt-4 space-y-2"><p className="text-xs text-white/55">Últimas 50 transições e ações. A trilha mantém registros mesmo se o item original for removido.</p>{!painel.trilha.length?<p className="py-8 text-sm text-white/50">Nenhuma movimentação registrada.</p>:painel.trilha.map(a=><article key={a.id} className="rounded-xl border border-white/10 bg-[#101010] p-3"><p className="text-sm font-bold">{acoes[a.acao]??a.acao} · <span className={cor(a.estado)}>{estados[a.estado]??a.estado}</span></p><p className="mt-1 text-xs text-white/55">{nomeEvento(a.evento)} · {data(a.criado_em)} · {a.administrador??'Sistema'}</p>{a.detalhe&&<p className="mt-2 break-words text-xs text-white/70">{a.detalhe}</p>}<p className="mt-1 break-all text-[10px] text-white/40">ID: {a.fila_id}</p></article>)}</div>}
   {aba==='testes'&&<div className="mt-4 space-y-2"><p className="text-xs text-white/55">Últimos 30 testes do editor. Reservado significa que o resultado ainda não foi registrado.</p>{!painel.testes.length?<p className="py-8 text-sm text-white/50">Nenhum teste manual registrado pelo editor.</p>:painel.testes.map(t=><article key={t.janela} className="rounded-xl border border-white/10 bg-[#101010] p-3"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">{nomeEvento(t.evento)}</strong><span className={'text-xs '+cor(t.estado)}>{estados[t.estado]??t.estado}</span></div><p className="mt-1 text-xs text-white/55">{data(t.criado_em)} · {t.administrador??'Administrador'}</p>{t.detalhe&&<p className="mt-2 text-xs text-white/70">{t.detalhe}</p>}</article>)}</div>}
  </>}
 </section>
}
