import {createClient} from "npm:@supabase/supabase-js@2.57.0";
const env=(k:string)=>Deno.env.get(k);
const responder=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
async function iguais(a:string,b:string){const enc=new TextEncoder();const [x,y]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(a)),crypto.subtle.digest("SHA-256",enc.encode(b))]);const u=new Uint8Array(x),v=new Uint8Array(y);let d=0;for(let i=0;i<u.length;i++)d|=u[i]^v[i];return d===0}
const titulos:Record<string,string>={solicitacao_decidida:"Atualização de uma solicitação",material_atribuido:"Novo material atribuído a você",vigencia_proxima:"Material próximo do vencimento",vigencia_vencida:"Material com vigência vencida"};
const nomesEventos:Record<string,string>={"demanda_producao":"Demanda de produção","entrada_pendente":"Material enviado para aprovação","exclusao_pendente":"Solicitação de exclusão","material_aprovacao_pendente":"Material aguardando aprovação","material_adicionado":"Material adicionado à grade","material_alterado":"Material alterado","material_excluido":"Material excluído","material_pendente":"Material pendente","material_atribuido":"Material atribuído a você","solicitacao_decidida":"Decisão de solicitação","tarefa_atribuida":"Nova tarefa atribuída","tarefa_atividade":"Atualização de tarefa","tarefa_checklist":"Checklist da tarefa atualizado","tarefa_comentario":"Novo comentário na tarefa","tarefa_etapa":"Etapa da tarefa alterada","tarefa_mencao":"Você foi mencionado em uma tarefa","tarefa_participante":"Participantes da tarefa alterados","tarefa_prazo":"Prazo da tarefa alterado","tarefa_prioridade":"Prioridade da tarefa alterada","tarefa_responsavel":"Responsável da tarefa alterado","vigencia_proxima":"Material próximo do vencimento","vigencia_vencida":"Material com vigência vencida","aviso_interno":"Novo aviso interno"};
function escapar(s:string){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"} as Record<string,string>)[c]??c)}
function preencher(s:string,evento:string){return s.replace(/\{\{(sistema|evento)\}\}/g,(_m,k)=>k==="sistema"?"SCC Produção":nomesEventos[evento]??evento.replace(/_/g," "))}
function assuntoMime(s:string){const partes:string[]=[];let bloco="";for(const c of s){if(new TextEncoder().encode(bloco+c).length>42){partes.push("=?UTF-8?B?"+b64(bloco)+"?=");bloco=""}bloco+=c}if(bloco)partes.push("=?UTF-8?B?"+b64(bloco)+"?=");return partes.join("\r\n ")}
const remetente="drive.mktcorporativo@scc.com.br";
const gmailScope="https://www.googleapis.com/auth/gmail.send";
function b64(s:string){const bytes=new TextEncoder().encode(s);let raw="";for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(raw)}
function codificarMime(assunto:string,email:string,html:string,plain:string,id:string){
 if(!/^[^\s<>(),:;@"\\]+@[^\s<>(),:;@"\\]+\.[^\s<>(),:;@"\\]+$/.test(email)||/[\r\n]/.test(email))throw Error("Destinatário inválido");
 if(!/^[0-9a-f-]{36}$/i.test(id))throw Error("Identificador inválido");
 const boundary="scc-"+id,wrap=(v:string)=>b64(v).match(/.{1,76}/g)?.join("\r\n")??"";
 const mime=["From: =?UTF-8?B?"+b64("SCC Produção")+"?= <"+remetente+">","To: "+email,"Subject: "+assuntoMime("SCC Produção | "+assunto),"Date: "+new Date().toUTCString(),"Message-ID: <"+id+"@scc.com.br>","MIME-Version: 1.0",'Content-Type: multipart/alternative; boundary="'+boundary+'"',"","--"+boundary,"Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64","",wrap(plain),"--"+boundary,"Content-Type: text/html; charset=UTF-8","Content-Transfer-Encoding: base64","",wrap(html),"--"+boundary+"--",""].join("\r\n");
 return b64(mime).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
async function tokenGmail(client_id:string,client_secret:string,refresh_token:string){
 const res=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({client_id,client_secret,refresh_token,grant_type:"refresh_token"}),signal:AbortSignal.timeout(10000)});
 const data=await res.json();
 if(!res.ok||typeof data.access_token!=="string")throw Error("Autorização Gmail indisponível");
 if(typeof data.scope==="string"&&!data.scope.split(" ").includes(gmailScope))throw Error("Permissão de envio não concedida");
 return data.access_token as string;
}
Deno.serve(async req=>{
 if(req.method!=="POST")return responder({error:"Método não permitido"},405);
 const token=env("SCC_EMAIL_WORKER_SECRET");
 const fixo=Boolean(token&&token.length>=32&&await iguais(req.headers.get("x-scc-worker-secret")??"",token));
 const callId=req.headers.get("x-scc-call-id"),callSecret=req.headers.get("x-scc-call-secret");
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(!fixo&&(!callId||!callSecret||!uuid.test(callId)||!uuid.test(callSecret)))return responder({error:"Não autorizado"},401);
 const clientId=env("GMAIL_CLIENT_ID"),clientSecret=env("GMAIL_CLIENT_SECRET"),refreshToken=env("GMAIL_REFRESH_TOKEN"),url=env("SUPABASE_URL"),service=env("SUPABASE_SERVICE_ROLE_KEY");
 if(!clientId||!clientSecret||!refreshToken||!url||!service)return responder({error:"Integração Gmail ainda não configurada"},503);
 const db=createClient(url,service,{auth:{persistSession:false}});
 const body=await req.json().catch(()=>({}));
 let teste=fixo&&body?.teste===true;
 if(!fixo){
  const {data,error}=await db.rpc("consumir_chamada_email_scc",{p_id:callId,p_segredo:callSecret});
  if(error||(data!=="fila"&&data!=="teste"))return responder({error:"Chamada inválida ou expirada"},401);
  teste=data==="teste";
 }
 let accessToken:string;
 try{accessToken=await tokenGmail(clientId,clientSecret,refreshToken)}catch{return responder({error:"Autorização Gmail indisponível"},503);}
 let aceitos=0,falhas=0,ignorados=0;
 for(let i=0;i<(teste?1:5);i++){
  const {data:f,error}=teste?{data:{id:crypto.randomUUID(),email:remetente,evento:"teste",titulo:"Teste de integração"},error:null}:await db.rpc("reivindicar_email_scc");
  if(error)return responder({error:"Não foi possível consultar a fila",aceitos,falhas},500);
  if(!f)break;
  if(f.ignorado){ignorados++;continue}
  let estado="falha",provedor:string|null=null,erro:string|null=null;
  const modelo=f.modelo;
  const preencherOperacional=(s:string)=>f.evento==="comunicado_personalizado"?s:preencher(s,f.evento);
  const assunto=teste?"Teste de integração Gmail":typeof modelo?.assunto==="string"?preencherOperacional(modelo.assunto):titulos[f.evento]??"Nova notificação";
  const botao=teste?"Acessar SCC Produção":typeof modelo?.botao==="string"?preencherOperacional(modelo.botao):"Acessar SCC Produção";
  const link="https://producaosccsbt.pages.dev/painel";
  // Apenas texto institucional: detalhes internos continuam protegidos pelo login.
  const mensagem=teste?"Este é o primeiro teste de comunicação automática do SCC Produção. Se você recebeu esta mensagem, a integração com o Gmail está funcionando. Nenhum material foi alterado.":typeof modelo?.mensagem==="string"?preencherOperacional(modelo.mensagem):"Você recebeu uma atualização operacional no SCC Produção. Acesse sua conta para conferir os detalhes e as ações disponíveis.";
  const html='<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:0;background:#f0f0f0;font-family:Arial,sans-serif;color:#202020"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f0f0f0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border:1px solid #ddd;border-radius:12px;overflow:hidden"><tr><td style="background:#1f1f1f;padding:26px 28px;border-bottom:4px solid #e2fa00"><div style="font-size:24px;font-weight:bold;color:#fff">SCC <span style="color:#e2fa00">Produção.</span></div><div style="font-size:11px;letter-spacing:1px;color:#ccc;margin-top:8px">CENTRAL DE NOTIFICAÇÕES</div></td></tr><tr><td style="padding:28px"><h1 style="font-size:23px;line-height:1.3;margin:0 0 16px">'+escapar(assunto)+'</h1><p style="font-size:15px;line-height:1.65;color:#555">'+escapar(mensagem).replace(/\r?\n/g,'<br>')+'</p><table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="background:#e2fa00;border-radius:8px"><a href="'+link+'" style="display:inline-block;padding:14px 20px;text-decoration:none;color:#111;font-weight:bold;font-size:14px">'+escapar(botao)+'</a></td></tr></table><p style="border-top:1px solid #ddd;padding-top:20px;margin-top:28px;font-size:12px;color:#666;line-height:1.5">Mensagem automática do SCC Produção. As informações completas estão disponíveis no sistema.</p></td></tr></table></td></tr></table></body></html>';
  try{
   const raw=codificarMime(assunto,f.email,html,assunto+"\n\n"+mensagem+"\n\n"+botao+": "+link,f.id);
   const r=await fetch("https://gmail.googleapis.com/gmail/v1/users/"+encodeURIComponent(remetente)+"/messages/send",{method:"POST",headers:{"Authorization":"Bearer "+accessToken,"Content-Type":"application/json"},body:JSON.stringify({raw}),signal:AbortSignal.timeout(15000)});
   const j=await r.json().catch(()=>({}));
   if(r.ok&&typeof j.id==="string"){estado="aceito";provedor=j.id}
   else {estado=r.status===429?"pendente":"falha";erro=r.status>=500||r.ok?"Resposta Gmail incerta; conferir antes de reenviar":"Gmail HTTP "+r.status}
  }catch{estado="falha";erro="Envio não confirmado; conferir antes de reenviar"}
  if(teste)return responder({teste:true,aceito:estado==="aceito",destinatario:remetente,provedor_id:provedor,erro},estado==="aceito"?200:502);
  const {data:ok,error:fe}=await db.rpc("finalizar_email_scc",{p_id:f.id,p_lease:f.lease,p_estado:estado,p_provedor:provedor,p_erro:erro});
  if(fe||!ok)return responder({error:"Resultado ainda não registrado",aceitos,falhas},500);
  if(estado==="aceito")aceitos++;else falhas++;
  if(estado!=="aceito")break;
  await new Promise(r=>setTimeout(r,600));
 }
 return responder({aceitos,falhas,ignorados});
});