export function normalizeName(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    .replace(/[^A-Z0-9 -]/g, '').replace(/\s+/g, ' ').trim()
}
export function dataLocal() {
  const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date())
  return ['year','month','day'].map(k=>partes.find(p=>p.type===k)?.value??'').join('-')
}
export function nomeMaterial(tipo:string,programa:string,complemento:string,duracao:string,data:string) {
  const name=normalizeName(programa),extra=normalizeName(complemento),seconds=Number(duracao)
  if(!tipo||!name||!Number.isInteger(seconds)||seconds<1||seconds>36000||!/^\d{4}-\d{2}-\d{2}$/.test(data))return ''
  const [,mes,dia]=data.split('-')
  return tipo+' - '+name+(extra?' - '+extra:'')+' - '+seconds+"'s - "+dia+'-'+mes
}
