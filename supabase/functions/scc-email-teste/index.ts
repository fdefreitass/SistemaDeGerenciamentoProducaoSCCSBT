import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import { caixaTeste, eventos, renderizarTeste, validar, type Modelo } from "./modelo.ts";
const env=(k:string)=>Deno.env.get(k)??"";
const headers={"Access-Control-Allow-Origin":"https://producaosccsbt.pages.dev","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const resposta=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
function b64(s:string){const b=new TextEncoder().encode(s);let raw="";for(let i=0;i<b.length;i+=8192)raw+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(raw)}
function mime(m:ReturnType<typeof renderizarTeste>){
 const id=crypto.randomUUID(), boundary="scc-"+id, wrap=(v:string)=>b64(v).match(/.{1,76}/g)?.join("\r\n")??"";
 const words:string[]=[];let bloco="";
 for(const c of m.assunto){if(new TextEncoder().encode(bloco+c).length>42){words.push("=?UTF-8?B?"+b64(bloco)+"?=");bloco=""}bloco+=c}
 if(bloco)words.push("=?UTF-8?B?"+b64(bloco)+"?=");
 const raw=["From: =?UTF-8?B?"+b64("SCC Produção")+"?= <"+caixaTeste+">","To: "+caixaTeste,"Subject: "+words.join("\r\n "),"Date: "+new Date().toUTCString(),"Message-ID: <"+id+"@scc.com.br>","MIME-Version: 1.0",'Content-Type: multipart/alternative; boundary="'+boundary+'"',"","--"+boundary,"Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64","",wrap(m.plain),"--"+boundary,"Content-Type: text/html; charset=UTF-8","Content-Transfer-Encoding: base64","",wrap(m.html),"--"+boundary+"--",""].join("\r\n");
 return b64(raw).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return resposta({error:"Método não permitido"},405);
 const jwt=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
 const url=env("SUPABASE_URL"), service=env("SUPABASE_SERVICE_ROLE_KEY");
 if(!jwt)return resposta({error:"Não autorizado"},401);
 if(!url||!service)return resposta({error:"Serviço indisponível"},503);
 try {
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:user,error:authError}=await db.auth.getUser(jwt);
  if(authError||!user.user)return resposta({error:"Não autorizado"},401);
  const {data:perfil,error:pe}=await db.from("perfis").select("papel,ativo,troca_senha_pendente").eq("id",user.user.id).maybeSingle();
  if(pe||!perfil||perfil.papel!=="admin"||perfil.ativo!==true||perfil.troca_senha_pendente!==false)return resposta({error:"Acesso restrito"},403);
  const body=await req.json().catch(()=>null);
  if(!body||typeof body.evento!=="string"||!Object.hasOwn(eventos,body.evento)||!Number.isSafeInteger(body.revisao)||body.confirmar!==true)return resposta({error:"Dados inválidos"},400);
  const {data,error}=await db.from("scc_modelos_email").select("evento,assunto,mensagem,botao,revisao,atualizado_em").eq("evento",body.evento).eq("revisao",body.revisao).maybeSingle();
  if(error||!data)return resposta({error:"Rascunho alterado ou indisponível. Atualize o editor."},409);
  const m=data as Modelo;
  if(validar(m))return resposta({error:"Rascunho inválido"},400);
  const client_id=env("GMAIL_CLIENT_ID"),client_secret=env("GMAIL_CLIENT_SECRET"),refresh_token=env("GMAIL_REFRESH_TOKEN");
  if(!client_id||!client_secret||!refresh_token)return resposta({error:"Gmail indisponível"},503);
  const janela=Math.floor(Date.now()/300000);
  const {error:limite}=await db.from("scc_modelos_email_testes").insert({janela,evento:m.evento,administrador:user.user.id});
  if(limite)return resposta({error:limite.code==="23505"?"Limite de teste atingido. Aguarde a próxima janela de cinco minutos.":"Não foi possível reservar o teste."},limite.code==="23505"?429:503);
  const registrar=async(estado:string,detalhe:string)=>{
   const {error}=await db.from("scc_modelos_email_testes").update({estado,detalhe,finalizado_em:new Date().toISOString()}).eq("janela",janela);
   return !error;
  };
  let requisicaoGmail=false;
  try {
  const tr=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({client_id,client_secret,refresh_token,grant_type:"refresh_token"}),signal:AbortSignal.timeout(10000)});
  const t=await tr.json().catch(()=>({}));
  if(!tr.ok||typeof t.access_token!=="string"||(typeof t.scope==="string"&&!t.scope.split(" ").includes("https://www.googleapis.com/auth/gmail.send"))){await registrar("falha","Autorização Gmail indisponível");return resposta({error:"Autorização Gmail indisponível"},503);}
  requisicaoGmail=true;
  const r=await fetch("https://gmail.googleapis.com/gmail/v1/users/"+encodeURIComponent(caixaTeste)+"/messages/send",{method:"POST",headers:{"Authorization":"Bearer "+t.access_token,"Content-Type":"application/json"},body:JSON.stringify({raw:mime(renderizarTeste(m))}),signal:AbortSignal.timeout(15000)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||typeof j.id!=="string"){await registrar("incerto","Envio não confirmado pelo Gmail");return resposta({error:"Envio não confirmado pelo Gmail. Confira a caixa antes de repetir."},502);}
  const auditado=await registrar("aceito","Gmail aceitou o teste; entrega não confirmada");
  return resposta({aceito:true,destinatario:caixaTeste,auditado});
  }catch{await registrar(requisicaoGmail?"incerto":"falha",requisicaoGmail?"Resultado não confirmado":"Falha antes do envio ao Gmail").catch(()=>false);return resposta({error:"Teste não confirmado. Confira a caixa antes de repetir."},502);}
 }catch{return resposta({error:"Teste não confirmado. Confira a caixa antes de repetir."},502)}
});
