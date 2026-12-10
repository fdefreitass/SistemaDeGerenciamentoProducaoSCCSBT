import { processarScc, erroScc } from '../components/FeedbackScc'
import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Search, Pencil, Trash2, X, RefreshCw, Printer, FileDown } from 'lucide-react'
import { obterSupabase } from '../lib/supabase'
import { listarDados } from '../services/materiais'
import { baixarPdfGrade, organizarRelatorio, dataRelatorio, duracaoRelatorio, type RelatorioGrade } from '../lib/relatorioGrade'
import type { Material, Secao } from '../types/materiais'

type Break = { id: string; dia: string; nome: string; hora: string }
type Item = { id: string; break_id: string; material_id: string; hora: string; codigo: string | null; nome_arquivo: string; duracao_segundos: number }
type Dialogo = { tipo: 'break'; original?: Break } | { tipo: 'item'; breakId: string; original?: Item }
const campo = 'w-full min-w-0 rounded-xl border border-white/15 bg-[#050505] px-3 py-3 text-sm text-white outline-none focus:border-[#e2fa00]/60 disabled:opacity-40'
const botao = 'inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2.5 text-xs font-semibold text-white/75 hover:bg-white/10 disabled:opacity-40'
const destaque = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#e2fa00] px-4 py-3 text-sm font-extrabold text-black disabled:opacity-40'
const meses = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
const iso = (ano: number, mes: number, dia: number) => [String(ano).padStart(4,'0'),String(mes).padStart(2,'0'),String(dia).padStart(2,'0')].join('-')
function hoje() {
  const p = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date())
  return ['year','month','day'].map(k=>p.find(x=>x.type===k)?.value??'').join('-')
}
function segundos(hora: string) {
  const [h=0,m=0,s=0]=hora.split(':').map(Number)
  return h*3600+m*60+s
}
function horario(s: number) {
  return [Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(n=>String(n).padStart(2,'0')).join(':')
}
function duracao(s: number) {
  return Math.floor(s/60)+'m '+String(s%60).padStart(2,'0')+'s'
}
function elegivel(m: Material, dia: string) {
  return m.status_grade==='em_utilizacao' && m.duracao_segundos!==null && (!m.vigencia_inicio || m.vigencia_inicio<=dia) && (!m.vigencia_fim || m.vigencia_fim>=dia)
}
function erroTexto(e: unknown) {
  return e && typeof e==='object' && 'message' in e && typeof e.message==='string' ? e.message : 'Não foi possível concluir a operação.'
}
async function carregarPaginas<T>(consulta: (inicio: number, fim: number) => PromiseLike<{data:T[]|null;error:unknown}>): Promise<T[]> {
  const linhas:T[]=[]
  const lote=500
  for(let inicio=0;;inicio+=lote){
    const {data,error}=await consulta(inicio,inicio+lote-1)
    if(error)throw error
    linhas.push(...(data??[]))
    if((data?.length??0)<lote)return linhas
  }
}
function RelatorioImpresso({relatorio:r}: {relatorio:RelatorioGrade}) {
  return createPortal(<div id="scc-grade-print">
    <style>{`
      #scc-grade-print{display:none}
      @media print {
        @page {size:A4 portrait;margin:13mm 12mm}
        html,body{background:#fff!important;color:#111!important;height:auto!important;overflow:visible!important}
        body:has(> #scc-grade-print)>:not(#scc-grade-print){display:none!important}
        #scc-grade-print{display:block!important;font-family:Arial,sans-serif;font-size:10pt;color:#111;background:white;width:100%;overflow:visible}
        #scc-grade-print *{box-sizing:border-box}
        #scc-grade-print .grade-marca{border-left:4px solid #667b35;padding-left:10px;margin-bottom:14px}
        #scc-grade-print .grade-marca strong{display:block;font-size:17pt}
        #scc-grade-print .grade-marca span{font-size:9pt;color:#444}
        #scc-grade-print h1{font-size:21pt;font-weight:bold;margin:0 0 7px}
        #scc-grade-print p{margin:5px 0}
        #scc-grade-print section{margin-top:18px}
        #scc-grade-print h2{font-size:12pt;font-weight:bold;background:#eee;border-bottom:1px solid #bbb;padding:8px;margin:0;break-after:avoid;print-color-adjust:exact}
        #scc-grade-print table{border-collapse:collapse;width:100%;table-layout:fixed}
        #scc-grade-print thead{display:table-header-group}
        #scc-grade-print tr{break-inside:avoid}
        #scc-grade-print th,#scc-grade-print td{border-bottom:1px solid #ccc;text-align:left;vertical-align:top;padding:7px 5px;overflow-wrap:anywhere}
        #scc-grade-print th{font-size:8pt;text-transform:uppercase}
        #scc-grade-print .grade-total{font-weight:bold;font-size:9pt;break-before:avoid}
        #scc-grade-print footer{margin-top:20px;padding-top:8px;border-top:1px solid #ccc;font-size:8pt;color:#555}
      }
    `}</style>
    <header>
      <div className="grade-marca"><strong>SCC SBT</strong><span>OPERAÇÃO / MASTER E OPEC</span></div>
      <h1>GRADE DE PROGRAMAÇÃO</h1>
      <p>Data: {dataRelatorio(r.dia)} · Emissão: {r.emitido}</p>
      <p><strong>{r.breaks.length} breaks · {r.itens.length} inserções · Tempo total: {duracaoRelatorio(r.itens.reduce((n,i)=>n+i.duracao_segundos,0))}</strong></p>
    </header>
    {r.breaks.map(b=>{
      const itens=r.itens.filter(i=>i.break_id===b.id)
      return <section key={b.id}>
        <h2>{b.hora.slice(0,8)} | {b.nome}</h2>
        <table><colgroup><col style={{width:'15%'}}/><col style={{width:'16%'}}/><col style={{width:'55%'}}/><col style={{width:'14%'}}/></colgroup>
          <thead><tr><th>Hora</th><th>Código</th><th>Nome arquivo</th><th>Duração</th></tr></thead>
          <tbody>{itens.map(i=><tr key={i.id}><td>{i.hora.slice(0,8)}</td><td>{i.codigo??'—'}</td><td>{i.nome_arquivo}</td><td>{i.duracao_segundos}s</td></tr>)}
          {!itens.length&&<tr><td colSpan={4}>Nenhum material neste break.</td></tr>}</tbody>
        </table>
        <p className="grade-total">Total do break: {itens.length} inserções · {duracaoRelatorio(itens.reduce((n,i)=>n+i.duracao_segundos,0))}</p>
      </section>
    })}
    {!r.breaks.length&&<p>Nenhum break cadastrado nesta data.</p>}
    <footer>SCC Produção · Uso interno · Horários de Brasília</footer>
  </div>,document.body)
}
export default function MontarGrade({ podeEditar, podeExcluir }: { podeEditar: boolean; podeExcluir: boolean }) {
  const [dia, setDia] = useState(hoje)
  const [breaks,setBreaks] = useState<Break[]>([])
  const [itens,setItens] = useState<Item[]>([])
  const [materiais,setMateriais] = useState<Material[]>([])
  const [secoes,setSecoes] = useState<Secao[]>([])
  const [carregando,setCarregando] = useState(true)
  const [diaCarregado,setDiaCarregado] = useState('')
  const [revisao,setRevisao] = useState(0)
  const [erro,setErro] = useState('')
  const [dialogo,setDialogo] = useState<Dialogo|null>(null)
  const [nome,setNome] = useState('')
  const [hora,setHora] = useState('')
  const [busca,setBusca] = useState('')
  const [materialId,setMaterialId] = useState('')
  const [salvando,setSalvando] = useState(false)
  const [exclusao,setExclusao] = useState<{ tipo:'break'|'item'; id:string; nome:string }|null>(null)
  const [confirma,setConfirma] = useState('')
  const [ano,mes] = dia.split('-').map(Number)
  const totalDias = new Date(ano,mes,0).getDate()
  const primeiroDia = new Date(ano,mes-1,1).getDay()
  const inicio = iso(ano,mes,1)
  const fim = iso(ano,mes,totalDias)
  useEffect(()=>{
    let ativo=true
    setCarregando(true); setDiaCarregado(''); setErro('')
    async function carregar() {
      const db=obterSupabase()
      const b=await carregarPaginas<Break>((ini,final)=>db.from('grade_breaks').select('id,dia,nome,hora').gte('dia',inicio).lte('dia',fim).order('dia').order('hora').order('id').range(ini,final))
      const ids=b.filter(x=>x.dia===dia).map(x=>x.id)
      const linhas:Item[]=[]
      for(let pos=0;pos<ids.length;pos+=100){
        const grupo=ids.slice(pos,pos+100)
        linhas.push(...await carregarPaginas<Item>((ini,final)=>db.from('grade_break_itens').select('id,break_id,material_id,hora,codigo,nome_arquivo,duracao_segundos').in('break_id',grupo).order('hora').order('id').range(ini,final)))
      }
      linhas.sort((a,b)=>a.hora.localeCompare(b.hora)||a.id.localeCompare(b.id))
      const catalogo=podeEditar ? await listarDados() : {materiais:[],secoes:[]}
      if(ativo){setBreaks(b);setItens(linhas);setMateriais(catalogo.materiais);setSecoes(catalogo.secoes);setDiaCarregado(dia)}
    }
    void carregar().catch(e=>{if(ativo){setBreaks([]);setItens([]);setErro(erroTexto(e))}}).finally(()=>{if(ativo)setCarregando(false)})
    return ()=>{ativo=false}
  },[dia,inicio,fim,revisao,podeEditar])
  const diurnos=breaks.filter(b=>b.dia===dia)
  const podeEmitir=!carregando && !salvando && diaCarregado===dia && diurnos.length>0 && !dialogo && !exclusao
  const relatorio=organizarRelatorio(dia,diurnos,itens)
  const disponiveis=materiais.filter(m=>elegivel(m,dia))
  const termo=busca.trim().toLocaleLowerCase('pt-BR')
  const resultados=disponiveis.filter(m=>[m.codigo,m.titulo,secoes.find(s=>s.id===m.secao_id)?.nome].join(' ').toLocaleLowerCase('pt-BR').includes(termo))
  const selecionado=disponiveis.find(m=>m.id===materialId)
  function exportarPdf() {
    if(!podeEmitir)return
    try{baixarPdfGrade(organizarRelatorio(dia,diurnos,itens))}catch(e){setErro(erroTexto(e));erroScc(erroTexto(e))}
  }
  function imprimirGrade(){if(podeEmitir)window.print()}
  function mudarMes(delta: number) {
    const d=new Date(ano,mes-1+delta,1)
    setDia(iso(d.getFullYear(),d.getMonth()+1,1))
  }
  function abrirBreak(b?: Break) {
    setErro('');setNome(b?.nome??'Break '+(diurnos.length+1));setHora(b?.hora??'12:00:00');setDialogo({tipo:'break',original:b})
  }
  function abrirItem(b: Break,i?: Item) {
    const ultimo=itens.filter(x=>x.break_id===b.id).at(-1)
    const sugestao=ultimo?Math.min(86399,segundos(ultimo.hora)+ultimo.duracao_segundos):segundos(b.hora)
    setErro('');setBusca('');setMaterialId(i?.material_id??'');setHora(i?.hora??horario(sugestao));setDialogo({tipo:'item',breakId:b.id,original:i})
  }
  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if(!podeEditar||!dialogo||salvando)return
    setSalvando(true);setErro('');const feedback=processarScc('Atualizando a montagem da grade.')
    try {
      const db=obterSupabase()
      if(dialogo.tipo==='break') {
        if(!nome.trim())throw new Error('Informe o nome do break.')
        const tabela=db.from('grade_breaks')
        const r=dialogo.original?await tabela.update({nome:nome.trim(),hora}).eq('id',dialogo.original.id).select('id').single():await tabela.insert({dia,nome:nome.trim(),hora}).select('id').single()
        if(r.error)throw r.error
      } else {
        const tabela=db.from('grade_break_itens')
        if(!dialogo.original&&!selecionado)throw new Error('Selecione um material disponível.')
        const r=dialogo.original?await tabela.update({hora}).eq('id',dialogo.original.id).select('id').single():await tabela.insert({break_id:dialogo.breakId,material_id:materialId,hora}).select('id').single()
        if(r.error)throw r.error
      }
      setDialogo(null);setRevisao(n=>n+1);feedback.sucesso('Grade atualizada com sucesso.')
    }catch(e){setErro(erroTexto(e));feedback.erro(erroTexto(e))}finally{setSalvando(false)}
  }
  async function excluir() {
    if(!podeExcluir||!exclusao||salvando||confirma!=='EXCLUIR')return
    setSalvando(true);setErro('');const feedback=processarScc('Atualizando a montagem da grade.')
    try {
      const {error}=await obterSupabase().from(exclusao.tipo==='break'?'grade_breaks':'grade_break_itens').delete().eq('id',exclusao.id).select('id').single()
      if(error)throw error
      setExclusao(null);setRevisao(n=>n+1);feedback.sucesso('Registro removido com sucesso.')
    }catch(e){setErro(erroTexto(e));feedback.erro(erroTexto(e))}finally{setSalvando(false)}
  }
  function pedirExclusao(tipo:'break'|'item',id:string,nome:string){setErro('');setConfirma('');setExclusao({tipo,id,nome})}
  return <main className="scc-fluid-content min-h-[calc(100svh-90px)] pb-20 pt-7 sm:pt-9">
    <section className="scc-v8-reveal rounded-[26px] border border-white/10 bg-[#1f1f1f] p-5 sm:p-7">
      <p className="text-[11px] font-bold uppercase tracking-[.18em] text-[#e2fa00] scc-ux-eyebrow">SCC PRODUÇÃO / OPERAÇÃO</p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl scc-ux-title">Montar Grade</h1><p className="mt-2 text-sm text-white/50 scc-ux-subtitle">Organize os breaks diários com os materiais disponíveis na grade de programação.</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={()=>setRevisao(n=>n+1)} disabled={carregando||salvando} className={botao}><RefreshCw size={15}/> Atualizar</button>
          <button type="button" onClick={exportarPdf} disabled={!podeEmitir} className={botao}><FileDown size={16}/> Exportar PDF</button>
          <button type="button" onClick={imprimirGrade} disabled={!podeEmitir} className={botao}><Printer size={16}/> Imprimir</button>
          {podeEditar&&<button type="button" onClick={()=>abrirBreak()} disabled={carregando||salvando} className={destaque}><Plus size={18}/> Adicionar Break</button>}
        </div>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><p className="text-xs text-white/50">Breaks do dia</p><p className="mt-2 text-2xl font-extrabold">{carregando?'—':diurnos.length}</p></div>
        <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><p className="text-xs text-white/50">Inserções</p><p className="mt-2 text-2xl font-extrabold">{carregando?'—':itens.length}</p></div>
        <div className="rounded-xl border border-white/10 bg-[#101010] p-4"><p className="text-xs text-white/50">Tempo total</p><p className="mt-2 text-2xl font-extrabold">{carregando?'—':duracao(itens.reduce((n,i)=>n+i.duracao_segundos,0))}</p></div>
      </div>
    </section>
    <section className="mt-5 rounded-[22px] border border-white/10 bg-[#1f1f1f] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><CalendarDays size={19} className="text-[#e2fa00]"/><h2 className="text-lg font-bold scc-ux-section-title">{meses[mes-1]} de {ano}</h2></div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-label="Mês anterior" disabled={salvando} onClick={()=>mudarMes(-1)} className={botao}><ChevronLeft size={16}/></button>
          <button type="button" aria-label="Próximo mês" disabled={salvando} onClick={()=>mudarMes(1)} className={botao}><ChevronRight size={16}/></button>
          <button type="button" disabled={salvando} onClick={()=>setDia(hoje())} className={botao}>Hoje</button>
          <input aria-label="Selecionar dia, mês e ano" type="date" value={dia} disabled={salvando} onChange={e=>{if(e.target.value)setDia(e.target.value)}} className={campo+' !w-auto'}/>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1 sm:gap-2">
        {['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(d=><div key={d} className="py-2 text-center text-[10px] font-bold uppercase text-white/40 sm:text-xs">{d}</div>)}
        {Array.from({length:primeiroDia},(_,i)=><div key={'vazio'+i}/>)}
        {Array.from({length:totalDias},(_,i)=>{const d=iso(ano,mes,i+1);const n=breaks.filter(b=>b.dia===d).length;return <button type="button" key={d} disabled={salvando} onClick={()=>setDia(d)} aria-pressed={d===dia} aria-label={d.split('-').reverse().join('/')+', '+n+' breaks'} className={'min-h-12 rounded-lg border p-1 text-center text-xs font-bold sm:min-h-16 sm:p-2 '+(d===dia?'border-[#e2fa00] bg-[#e2fa00]/10 text-[#e2fa00]':'border-white/10 bg-[#101010] text-white/75 hover:border-white/30')}><span>{i+1}</span>{n>0&&<span className="mx-auto mt-1 block w-fit rounded bg-white/10 px-1 text-[10px] text-white/70">{n}</span>}</button>})}
      </div>
    </section>
    <div className="mt-7 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-extrabold scc-ux-section-title">Breaks de {dia.split('-').reverse().join('/')}</h2>{!podeEditar&&<span className="text-xs text-white/50">Somente leitura</span>}</div>
    {erro&&<p role="alert" className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">{erro}</p>}
    {carregando?<p className="p-8 text-center text-sm text-white/50">Carregando grade...</p>:!diurnos.length?<p className="mt-4 rounded-xl border border-dashed border-white/15 bg-[#1f1f1f] p-8 text-center text-sm text-white/50">Nenhum break neste dia.</p>:diurnos.map(b=>{
      const linhas=itens.filter(i=>i.break_id===b.id)
      return <section key={b.id} className="mt-4 overflow-hidden rounded-[18px] border border-white/10 bg-[#1f1f1f]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#252525] p-4" style={{borderLeft:'4px solid #e2fa00'}}>
          <div><h3 className="text-base font-extrabold">{b.hora.slice(0,5)} · {b.nome}</h3><p className="mt-1 text-xs text-white/45">{linhas.length} inserções · {duracao(linhas.reduce((n,i)=>n+i.duracao_segundos,0))}</p></div>
          <div className="flex flex-wrap gap-2">
            {podeEditar&&<><button type="button" className={botao} onClick={()=>abrirBreak(b)}><Pencil size={14}/> Editar</button><button type="button" className={destaque} onClick={()=>abrirItem(b)}><Plus size={15}/> Material</button></>}
            {podeExcluir&&<button type="button" aria-label={'Excluir '+b.nome} className={botao+' text-red-300'} onClick={()=>pedirExclusao('break',b.id,b.nome)}><Trash2 size={15}/></button>}
          </div>
        </div>
        <div className="overflow-x-auto"><table className="scc-break-table w-full min-w-[560px] text-left text-sm">
          <thead className="bg-[#181818] text-[11px] font-bold uppercase text-white/50"><tr>{['Hora','Código','Nome arquivo','Duração',...(podeEditar?['Ações']:[])].map(h=><th key={h} scope="col" className="px-4 py-3">{h}</th>)}</tr></thead>
          <tbody>{linhas.map(i=><tr key={i.id} className="border-t border-white/10">
            <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{i.hora.slice(0,8)}</td><td className="px-4 py-3 font-mono text-xs">{i.codigo??'—'}</td><td className="px-4 py-3 font-semibold">{i.nome_arquivo}</td><td className="whitespace-nowrap px-4 py-3 text-xs">{i.duracao_segundos}s</td>
            {podeEditar&&<td className="px-4 py-3"><div className="flex gap-2"><button type="button" aria-label={'Editar hora de '+i.nome_arquivo} className={botao} onClick={()=>abrirItem(b,i)}><Pencil size={14}/></button>{podeExcluir&&<button type="button" aria-label={'Retirar '+i.nome_arquivo+' do break'} className={botao+' text-red-300'} onClick={()=>pedirExclusao('item',i.id,i.nome_arquivo)}><Trash2 size={14}/></button>}</div></td>}
          </tr>)}{!linhas.length&&<tr><td colSpan={podeEditar?5:4} className="p-6 text-center text-xs text-white/45">Nenhum material neste break.</td></tr>}</tbody>
        </table></div>
      </section>
    })}
    {podeEmitir&&<RelatorioImpresso relatorio={relatorio}/>}
    {dialogo&&<div className="scc-modal-backdrop fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-sm sm:items-center">
      <section role="dialog" aria-modal="true" aria-label="Editar programação" className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#1f1f1f] p-5 sm:p-7">
        <div className="flex items-center justify-between gap-2"><h2 className="text-xl font-extrabold scc-ux-section-title">{dialogo.tipo==='break'?(dialogo.original?'Editar break':'Adicionar Break'):(dialogo.original?'Editar horário':'Adicionar material')}</h2><button type="button" aria-label="Fechar" disabled={salvando} onClick={()=>{setDialogo(null);setErro('')}} className={botao}><X size={17}/></button></div>
        <form onSubmit={e=>void salvar(e)} className="mt-5 space-y-4">
          <p className="text-xs text-white/50">Data: {dia.split('-').reverse().join('/')}</p>
          {dialogo.tipo==='break'&&<label className="block text-xs font-semibold text-white/65">Nome do break<input required maxLength={120} value={nome} onChange={e=>setNome(e.target.value)} className={campo+' mt-2'}/></label>}
          <label className="block text-xs font-semibold text-white/65">Horário<input required type="time" step={1} value={hora} onChange={e=>setHora(e.target.value)} className={campo+' mt-2'}/></label>
          {dialogo.tipo==='item'&&!dialogo.original&&<>
            <label className="block text-xs font-semibold text-white/65">Buscar por código, nome ou seção<div className="relative mt-2"><Search size={16} className="absolute left-3 top-3.5 text-white/40"/><input value={busca} onChange={e=>setBusca(e.target.value)} placeholder="Ex.: 0001 ou SCC NEWS" className={campo+' pl-10'}/></div></label>
            <div className="max-h-60 space-y-1 overflow-y-auto rounded-xl border border-white/10 bg-[#101010] p-2">
              {resultados.slice(0,100).map(m=><button type="button" key={m.id} onClick={()=>setMaterialId(m.id)} className={'block w-full rounded-lg p-3 text-left '+(materialId===m.id?'bg-[#e2fa00]/15 text-[#e2fa00]':'hover:bg-white/5')}><span className="block text-xs font-bold">{m.codigo??'Sem código'} · {m.titulo}</span><span className="mt-1 block text-[11px] text-white/50">{secoes.find(s=>s.id===m.secao_id)?.nome??'Seção'} · {m.duracao_segundos}s</span></button>)}
              {!resultados.length&&<p className="p-3 text-xs text-white/45">Nenhum material em utilização e válido para esta data.</p>}
              {resultados.length>100&&<p className="p-3 text-xs text-white/45">Refine a busca para ver outros materiais.</p>}
            </div>
            {selecionado&&<p className="rounded-xl bg-[#e2fa00]/10 p-3 text-xs text-[#e2fa00]">Selecionado: {selecionado.codigo??'—'} · {selecionado.titulo} · {selecionado.duracao_segundos}s</p>}
          </>}
          {erro&&<p role="alert" className="text-sm text-red-300">{erro}</p>}
          <button type="submit" disabled={salvando||(dialogo.tipo==='item'&&!dialogo.original&&!selecionado)} className={destaque+' w-full'}>{salvando?'Salvando...':'Salvar'}</button>
        </form>
      </section>
    </div>}
    {exclusao&&<div className="scc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-sm"><section role="alertdialog" aria-modal="true" aria-label="Confirmar exclusão" className="w-full max-w-md rounded-2xl border border-red-400/25 bg-[#1f1f1f] p-6"><h2 className="text-xl font-bold scc-ux-section-title">Confirmar exclusão?</h2><p className="mt-3 text-sm text-white/65 scc-ux-subtitle">{exclusao.nome}. {exclusao.tipo==='break'?'Todas as inserções deste break serão retiradas. ':''}Os materiais originais não serão apagados.</p><label className="mt-4 block text-xs text-white/60">Digite EXCLUIR<input value={confirma} onChange={e=>setConfirma(e.target.value)} className={campo+' mt-2'}/></label>{erro&&<p className="mt-3 text-sm text-red-300">{erro}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" disabled={salvando} onClick={()=>setExclusao(null)} className={botao}>Cancelar</button><button type="button" disabled={salvando||confirma!=='EXCLUIR'} onClick={()=>void excluir()} className="rounded-xl bg-red-500 px-4 py-3 text-xs font-bold disabled:opacity-40">Excluir</button></div></section></div>}
  </main>
}
