// LAB 010: metadata only. This is not an authentication or publishing protocol.
export type Pedido = { schema:'scc.revolux.request.v1'; request_id:string; source:'laboratorio'|'grade_programacao'; record_id:string|null; title:string; total_frames:number; brief:string }
export type Retorno = {schema:'scc.revolux.receipt.v1';request:Pedido;version:number;output_id:string;sha256:string;bytes:number;frames:number;fps:30;status:'preview_ready';publish:false;register_delivery:false}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
const hex=(n:number,v:unknown):v is string=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v)
const obj=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const keys=(v:Record<string,unknown>,expected:string[])=>Object.keys(v).length===expected.length&&expected.every(k=>Object.hasOwn(v,k))
const txt=(v:unknown,n:number):v is string=>typeof v==='string'&&v.trim().length>0&&Array.from(v).length<=n&&!v.includes('\u0000')
const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max
export function validarPedido(v:unknown):Pedido {
 if(!obj(v)||!keys(v,['schema','request_id','source','record_id','title','total_frames','brief'])||v.schema!=='scc.revolux.request.v1'||typeof v.request_id!=='string'||!uuid.test(v.request_id)||!['laboratorio','grade_programacao'].includes(String(v.source))||!txt(v.title,200)||!txt(v.brief,4000)||!int(v.total_frames,30,3600))throw Error('Pedido inválido.')
 if(v.source==='laboratorio'?v.record_id!==null:typeof v.record_id!=='string'||!uuid.test(v.record_id))throw Error('Origem do pedido inválida.')
 return v as Pedido
}
export function validarRetorno(v:unknown,p:Pedido):Retorno{
 if(!obj(v)||!keys(v,['schema','request','version','output_id','sha256','bytes','frames','fps','status','publish','register_delivery'])||v.schema!=='scc.revolux.receipt.v1'||!int(v.version,1,2147483647)||!hex(32,v.output_id)||!hex(64,v.sha256)||!int(v.bytes,1,256*1024*1024)||v.frames!==p.total_frames||v.fps!==30||v.status!=='preview_ready'||v.publish!==false||v.register_delivery!==false)throw Error('Retorno inválido ou não permitido.')
 const request=validarPedido(v.request)
 if((Object.keys(p) as (keyof Pedido)[]).some(k=>request[k]!==p[k]))throw Error('O retorno pertence a outro pedido ou foi alterado.')
 return v as Retorno
}
export async function verificarArquivo(file:File,r:Retorno){
 if(file.size!==r.bytes||file.size>256*1024*1024)throw Error('Tamanho do MP4 divergente.')
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('')
 if(hash!==r.sha256)throw Error('SHA-256 divergente: selecione a prévia correta.')
}
