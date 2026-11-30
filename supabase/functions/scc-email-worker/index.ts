import {createClient} from "npm:@supabase/supabase-js@2.57.0";
const env=(k:string)=>Deno.env.get(k);
const responder=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
async function iguais(a:string,b:string){const enc=new TextEncoder();const [x,y]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(a)),crypto.subtle.digest("SHA-256",enc.encode(b))]);const u=new Uint8Array(x),v=new Uint8Array(y);let d=0;for(let i=0;i<u.length;i++)d|=u[i]^v[i];return d===0}
const titulos:Record<string,string>={solicitacao_decidida:"Atualização de uma solicitação",material_atribuido:"Novo material atribuído a você",vigencia_proxima:"Material próximo do vencimento",vigencia_vencida:"Material com vigência vencida"};
const decisoes=new Set(["Solicitação aprovada","Solicitação devolvida","Solicitação cancelada"]);
Deno.serve(async req=>{
 if(req.method!=="POST")return responder({error:"Método não permitido"},405);
 const token=env("SCC_EMAIL_WORKER_SECRET");
 if(!token||token.length<32||!await iguais(req.headers.get("x-scc-worker-secret")??"",token))return responder({error:"Não autorizado"},401);
 const apiKey=env("RESEND_API_KEY"),from=env("RESEND_FROM"),url=env("SUPABASE_URL"),service=env("SUPABASE_SERVICE_ROLE_KEY");
 if(!apiKey||!from||!url||!service)return responder({error:"Integração ainda não configurada"},503);
 const db=createClient(url,service,{auth:{persistSession:false}});
 let aceitos=0,falhas=0,ignorados=0;
 for(let i=0;i<5;i++){
  const {data:f,error}=await db.rpc("reivindicar_email_scc");
  if(error)return responder({error:"Não foi possível consultar a fila",aceitos,falhas},500);
  if(!f)break;
  if(f.ignorado){ignorados++;continue}
  let estado="falha",provedor:string|null=null,erro:string|null=null;
  const assunto=f.evento==="solicitacao_decidida"&&decisoes.has(f.titulo)?f.titulo:titulos[f.evento]??"Nova notificação";
  const link="https://producaosccsbt.pages.dev/painel";
  // Conteúdo fixo: não transmite pareceres, links privados ou nomes de materiais ao provedor.
  const html='<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f4f4;font-family:Arial,sans-serif;color:#202020"><div style="max-width:560px;margin:24px auto;background:#fff;border:1px solid #ddd;border-radius:14px;overflow:hidden"><div style="background:#1f1f1f;padding:24px;color:#e2fa00;font-size:16px;font-weight:bold">SCC PRODUÇÃO</div><div style="padding:28px"><h1 style="font-size:22px;margin:0 0 16px">'+assunto+'</h1><p style="line-height:1.6">Você recebeu uma atualização operacional no SCC Produção. Acesse sua conta para conferir os detalhes e as ações disponíveis.</p><p style="margin:28px 0"><a href="'+link+'" style="display:inline-block;background:#e2fa00;color:#111;padding:14px 20px;text-decoration:none;border-radius:8px;font-weight:bold">Acessar SCC Produção</a></p><p style="font-size:12px;color:#666">Mensagem automática. As informações completas estão disponíveis no sistema.</p></div></div></body></html>';
  try{
   const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":"scc-notificacao/"+f.id},body:JSON.stringify({from,to:[f.email],subject:"SCC Produção | "+assunto,html,text:assunto+"\n\nAcesse sua conta para conferir os detalhes: "+link}),signal:AbortSignal.timeout(10000)});
   const j=await r.json().catch(()=>({}));
   if(r.ok&&typeof j.id==="string"){estado="aceito";provedor=j.id}
   else {estado=r.status===429||r.status>=500||r.ok?"pendente":"falha";erro="Resend HTTP "+r.status}
  }catch{estado="pendente";erro="Resposta do provedor não confirmada"}
  const {data:ok,error:fe}=await db.rpc("finalizar_email_scc",{p_id:f.id,p_lease:f.lease,p_estado:estado,p_provedor:provedor,p_erro:erro});
  if(fe||!ok)return responder({error:"Resultado ainda não registrado",aceitos,falhas},500);
  if(estado==="aceito")aceitos++;else falhas++;
  if(estado!=="aceito")break;
  await new Promise(r=>setTimeout(r,600));
 }
 return responder({aceitos,falhas,ignorados});
});