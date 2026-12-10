export type BreakRelatorio = { id: string; dia: string; nome: string; hora: string }
export type ItemRelatorio = { id: string; break_id: string; hora: string; codigo: string | null; nome_arquivo: string; duracao_segundos: number }
export type RelatorioGrade = { dia: string; breaks: BreakRelatorio[]; itens: ItemRelatorio[]; emitido: string }

export const dataRelatorio = (dia: string) => dia.split('-').reverse().join('/')
export const duracaoRelatorio = (s: number) => Math.floor(s/60)+'m '+String(s%60).padStart(2,'0')+'s'
export function organizarRelatorio(dia: string, breaks: BreakRelatorio[], itens: ItemRelatorio[]): RelatorioGrade {
  const selecionados = breaks.filter(b=>b.dia===dia).sort((a,b)=>a.hora.localeCompare(b.hora)||a.id.localeCompare(b.id))
  const ids = new Set(selecionados.map(b=>b.id))
  return {dia,breaks:selecionados,itens:itens.filter(i=>ids.has(i.break_id)).sort((a,b)=>a.hora.localeCompare(b.hora)||a.id.localeCompare(b.id)),
    emitido:new Date().toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}
}

// PDF 1.4 com fontes Base-14 e texto WinAnsi. Sem rede, sem dependencias adicionais.
// Todo o arquivo e ASCII (texto em hexadecimal), logo os offsets sao bytes exatos.
function textoHex(valor: string) {
  const especiais: Record<string,number> = {'€':128,'‚':130,'ƒ':131,'„':132,'…':133,'†':134,'‡':135,'ˆ':136,'‰':137,'Š':138,'‹':139,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'˜':152,'™':153,'š':154,'›':155,'œ':156,'ž':158,'Ÿ':159}
  return Array.from(valor.normalize('NFC')).map(c=>{
    const n=c.codePointAt(0)??63
    return (especiais[c]??(n>=32&&n<=126||n>=160&&n<=255?n:63)).toString(16).padStart(2,'0')
  }).join('')
}
function quebrar(valor: string, max: number): string[] {
  const palavras=valor.replace(/\s+/g,' ').trim().split(' ')
  const linhas: string[]=[]
  let atual=''
  for(const palavra of palavras){
    let resto=palavra
    if(atual && atual.length+1+resto.length<=max){atual+=' '+resto;continue}
    if(atual){linhas.push(atual);atual=''}
    while(resto.length>max){linhas.push(resto.slice(0,max));resto=resto.slice(max)}
    atual=resto
  }
  if(atual||!linhas.length)linhas.push(atual)
  return linhas
}
export function gerarPdfGrade(r: RelatorioGrade): string {
  const W=595.28,H=841.89,L=36,R=559
  const paginas: string[][]=[]
  let comandos: string[]=[]
  let y=0
  const t=(x:number,top:number,v:string,size=10,font='F1',cor='0.12 0.12 0.12')=>comandos.push('BT /'+font+' '+size+' Tf '+cor+' rg 1 0 0 1 '+x+' '+(H-top).toFixed(2)+' Tm <'+textoHex(v)+'> Tj ET')
  const linha=(x1:number,x2:number,top:number)=>comandos.push('0.82 0.84 0.85 RG 0.5 w '+x1+' '+(H-top).toFixed(2)+' m '+x2+' '+(H-top).toFixed(2)+' l S')
  const ret=(x:number,top:number,w:number,h:number,cor:string)=>comandos.push(cor+' rg '+x+' '+(H-top-h).toFixed(2)+' '+w+' '+h+' re f')
  function pagina(){
    comandos=[];paginas.push(comandos)
    ret(L,32,4,40,'0.35 0.45 0.12')
    t(47,46,'SCC SBT',16,'F2')
    t(47,65,'OPERAÇÃO  /  MASTER E OPEC',9,'F2','0.35 0.35 0.35')
    t(L,96,'GRADE DE PROGRAMAÇÃO',21,'F2')
    t(L,116,'Data: '+dataRelatorio(r.dia)+'  |  Emissão: '+r.emitido,9)
    t(L,133,r.breaks.length+' breaks   |   '+r.itens.length+' inserções   |   Tempo total: '+duracaoRelatorio(r.itens.reduce((s,i)=>s+i.duracao_segundos,0)),10,'F2')
    linha(L,R,145);y=159
  }
  function cabecalho(b: BreakRelatorio,continuacao=false){
    const linhas=quebrar(b.hora.slice(0,8)+'  |  '+b.nome+(continuacao?' (continuação)':''),65)
    const altura=12+linhas.length*14
    ret(L,y,R-L,altura,'0.92 0.93 0.90')
    linhas.forEach((v,i)=>t(L+8,y+14+i*14,v,11,'F4'))
    y+=altura+4
    t(44,y+12,'HORA',9,'F2');t(115,y+12,'CÓDIGO',9,'F2');t(199,y+12,'NOME ARQUIVO',9,'F2');t(511,y+12,'DURAÇÃO',8,'F2')
    y+=20;linha(L,R,y);y+=3
  }
  pagina()
  if(!r.breaks.length)t(L,y+14,'Nenhum break cadastrado nesta data.')
  for(const b of r.breaks){
    const itens=r.itens.filter(i=>i.break_id===b.id)
    if(y+105>777)pagina()
    cabecalho(b)
    if(!itens.length){t(44,y+13,'Nenhum material neste break.',10);y+=23}
    for(const i of itens){
      const nomes=quebrar(i.nome_arquivo,50),codigos=quebrar(i.codigo??'—',12)
      const altura=Math.max(nomes.length,codigos.length)*13+9
      if(y+altura+25>777){pagina();cabecalho(b,true)}
      t(44,y+12,i.hora.slice(0,8),10,'F3')
      codigos.forEach((v,k)=>t(115,y+12+k*13,v,10,'F3'))
      nomes.forEach((v,k)=>t(199,y+12+k*13,v,10,'F3'))
      t(511,y+12,String(i.duracao_segundos)+'s',10,'F3')
      y+=altura;linha(L,R,y)
    }
    if(y+27>777){pagina();cabecalho(b,true)}
    t(L+8,y+14,'Total do break: '+itens.length+' inserções  |  '+duracaoRelatorio(itens.reduce((s,i)=>s+i.duracao_segundos,0)),9,'F2')
    y+=31
  }
  paginas.forEach((p,i)=>{
    comandos=p
    linha(L,R,794)
    t(L,810,'SCC Produção  |  Uso interno  |  Horários de Brasília',8,'F1','0.35 0.35 0.35')
    t(495,810,'Pág. '+(i+1)+' / '+paginas.length,8,'F1','0.35 0.35 0.35')
  })
  const objetos:string[]=['','<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>']
  const ids:number[]=[]
  for(const p of paginas){
    const id=objetos.length,stream=p.join('\n')+'\n';ids.push(id)
    objetos.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents '+(id+1)+' 0 R >>')
    objetos.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream')
  }
  objetos[2]='<< /Type /Pages /Count '+ids.length+' /Kids ['+ids.map(id=>id+' 0 R').join(' ')+'] >>'
  let pdf='%PDF-1.4\n'
  const offsets=[0]
  for(let i=1;i<objetos.length;i++){offsets.push(pdf.length);pdf+=i+' 0 obj\n'+objetos[i]+'\nendobj\n'}
  const xref=pdf.length
  pdf+='xref\n0 '+objetos.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objetos.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n'
  return pdf
}
export function baixarPdfGrade(r: RelatorioGrade) {
  const blob=new Blob([gerarPdfGrade(r)],{type:'application/pdf'})
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.href=url;a.download='SCC-SBT_GRADE_'+r.dia+'.pdf'
  document.body.appendChild(a);a.click();a.remove()
  window.setTimeout(()=>URL.revokeObjectURL(url),60000)
}
