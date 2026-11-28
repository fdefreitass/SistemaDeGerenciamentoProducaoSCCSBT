import {createClient} from "npm:@supabase/supabase-js@2.57.0";
const env=(k:string)=>Deno.env.get(k)!;
const db=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false}});
const cors={"Access-Control-Allow-Origin":"https://producaosccsbt.pages.dev","Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS"};
const reply=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json",...cors}});
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/[^A-Z0-9 -]/g,"").replace(/\s+/g," ").trim();
async function googleToken(){
 const {data:refresh_token,error}=await db.rpc("drive_oauth_ler_token");
 if(error||!refresh_token)throw Error("Drive não conectado");
 const body=new URLSearchParams({client_id:env("GOOGLE_CLIENT_ID"),client_secret:env("GOOGLE_CLIENT_SECRET"),refresh_token,grant_type:"refresh_token"});
 const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body});
 const j=await r.json();if(!r.ok||!j.access_token)throw Error("Autorização do Google expirada. Reconecte o Drive.");
 return j.access_token as string;
}
async function exists(token:string,folder:string,name:string){
 const q="name = '"+name.replace(/\\/g,"\\\\").replace(/'/g,"\\'")+"' and '"+folder.replace(/'/g,"\\'")+"' in parents and trashed = false";
 const u=new URL("https://www.googleapis.com/drive/v3/files");u.searchParams.set("q",q);u.searchParams.set("fields","nextPageToken,files(id,name)");u.searchParams.set("page_size","10");
 const r=await fetch(u,{headers:{Authorization:"Bearer "+token}});
 if(!r.ok)throw Error("Não foi possível verificar duplicidade no Drive");
 const j=await r.json();return Array.isArray(j.files)&&j.files.length>0;
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return reply({error:"Método inválido"},405);
 const jwt=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
 if(!jwt)return reply({error:"Faça login"},401);
 const {data:{user},error:ae}=await db.auth.getUser(jwt);
 if(ae||!user)return reply({error:"Sessão inválida"},401);
 const {data:profile}=await db.from("perfis").select("papel,ativo,troca_senha_pendente").eq("id",user.id).single();
 const {data:hierarquia}=await db.from("hierarquia_perfis").select("setor,cargo").eq("perfil_id",user.id).maybeSingle();
 if(!profile?.ativo||profile.troca_senha_pendente||!hierarquia||!(["adm_desenvolvedor","diretor","coordenador"].includes(hierarquia.cargo)||["producao","opec"].includes(hierarquia.setor)))return reply({error:"Sem permissão para enviar"},403);
 try{
  const action=req.headers.get("content-type")?.includes("application/json")?await req.json():null;
  if(action?.action==="start"){
   const {destino_id,complemento,duracao,original_name,total_bytes,expected_name}=action;
   if(typeof destino_id!=="string"||typeof complemento!=="string"||typeof original_name!=="string"||!original_name.toLowerCase().endsWith(".mp4")||!Number.isSafeInteger(total_bytes)||total_bytes<=0||!Number.isInteger(duracao)||duracao<1||duracao>36000)return reply({error:"Dados do arquivo inválidos"},400);
   const {data:destino}=await db.from("destinos_padronizacao").select("id,tipo,nome,drive_folder_id,ativo").eq("id",destino_id).single();
   if(!destino?.ativo||!destino.drive_folder_id)return reply({error:"Destino sem pasta Google Drive vinculada"},400);
   const {data:tipo}=await db.from("tipos_padronizacao").select("ativo").eq("codigo",destino.tipo).single();
   if(!tipo?.ativo)return reply({error:"Tipo de material desativado"},400);
   const partes=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
   const month=partes.find(p=>p.type==="month")?.value,day=partes.find(p=>p.type==="day")?.value;
   const name=`${destino.tipo} - ${norm(destino.nome)}${norm(complemento)?' - '+norm(complemento):''} - ${duracao}'s - ${day}-${month}.mp4`;
   if(expected_name!==undefined&&expected_name!==name)return reply({error:"O nome previsto mudou. Atualize a data do formulário e tente novamente."},409);
   const token=await googleToken();
   if(await exists(token,destino.drive_folder_id,name))return reply({duplicate:true,name,error:"Já existe um arquivo com este nome no Drive"},409);
   const id=crypto.randomUUID();
   const {error:reserveError}=await db.from("envios_drive").insert({id,usuario_id:user.id,destino_id,nome_original:original_name,nome_padronizado:name,tamanho_bytes:total_bytes,status:"pendente"});
   if(reserveError)return reply({duplicate:true,name,error:"Nome já reservado ou utilizado. Altere o complemento."},409);
   const metadata={name,mimeType:"video/mp4",parents:[destino.drive_folder_id]};
   const initiate=await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,webViewLink",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json; charset=UTF-8","X-Upload-Content-Type":"video/mp4","X-Upload-Content-Length":String(total_bytes)},body:JSON.stringify(metadata)});
   const uploadUrl=initiate.headers.get("location");
   if(!initiate.ok||!uploadUrl){await db.from("envios_drive").update({status:"erro",erro:"Falha ao iniciar upload"}).eq("id",id);return reply({error:"Google Drive não iniciou o envio"},502)}
   const {error:se}=await db.rpc("drive_session_salvar",{p_id:id,p_user:user.id,p_destino:destino_id,p_nome:name,p_original:original_name,p_total:total_bytes,p_url:uploadUrl});
   if(se){await db.from("envios_drive").update({status:"erro",erro:"Falha na sessão"}).eq("id",id);return reply({error:"Falha ao registrar sessão de envio"},500)}
   await db.from("envios_drive").update({status:"enviando"}).eq("id",id);
   return reply({upload_id:id,name});
  }
  if(action?.action==="chunk"){
   const {upload_id,start,end,total,chunk_base64}=action;
   if(typeof upload_id!=="string"||typeof chunk_base64!=="string"||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||!Number.isSafeInteger(total)||start<0||end<start)return reply({error:"Parte inválida"},400);
   const {data:session}=await db.rpc("drive_session_obter",{p_id:upload_id});
   if(!session||session.user_id!==user.id||session.total_bytes!==total)return reply({error:"Sessão inválida"},403);
   if(end-start+1>4*1024*1024)return reply({error:"Parte excede limite"},413);
   const raw=Uint8Array.from(atob(chunk_base64),c=>c.charCodeAt(0));
   if(raw.length!==end-start+1)return reply({error:"Tamanho da parte inválido"},400);
   const token=await googleToken();
   if(end===total-1 && await exists(token, (await db.from("destinos_padronizacao").select("drive_folder_id").eq("id",session.destino_id).single()).data?.drive_folder_id,session.filename)){
    await db.from("envios_drive").update({status:"duplicado",erro:"Arquivo encontrado antes da conclusão"}).eq("id",upload_id);
    return reply({duplicate:true,error:"Arquivo duplicado detectado no Drive"},409);
   }
   const uploaded=await fetch(session.upload_url,{method:"PUT",headers:{"Content-Length":String(raw.length),"Content-Type":"video/mp4","Content-Range":`bytes ${start}-${end}/${total}`},body:raw});
   if(uploaded.status===308)return reply({done:false,next:end+1});
   if(!uploaded.ok)return reply({error:"Falha no envio ao Google Drive",status:uploaded.status},502);
   const result=await uploaded.json();
   if(!result.id)return reply({error:"Drive não retornou identificação do arquivo"},502);
   const link=result.webViewLink||"https://drive.google.com/file/d/"+result.id+"/view";
   await db.from("envios_drive").update({status:"concluido",drive_file_id:result.id,drive_url:link,erro:null}).eq("id",upload_id);
   return reply({done:true,url:link,name:session.filename});
  }
  return reply({error:"Ação inválida"},400);
 }catch(e){return reply({error:e instanceof Error?e.message:"Falha no envio"},500)}
});