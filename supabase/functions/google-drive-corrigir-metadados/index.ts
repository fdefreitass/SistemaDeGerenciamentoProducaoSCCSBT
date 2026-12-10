import {createClient} from "npm:@supabase/supabase-js@2.57.0";
const env=(k:string)=>Deno.env.get(k)!;
const db=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false}});
const cors={"Access-Control-Allow-Origin":"https://producaosccsbt.pages.dev","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS"};
const reply=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json",...cors}});
const uuid=(s:unknown)=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const requisitar=(url:string|URL,init:RequestInit={})=>fetch(url,{...init,signal:AbortSignal.timeout(10000)});
async function googleToken(){
 const {data:refresh_token,error}=await db.rpc("drive_oauth_ler_token");
 if(error||!refresh_token)throw Error("Drive não conectado.");
 const r=await requisitar("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({client_id:env("GOOGLE_CLIENT_ID"),client_secret:env("GOOGLE_CLIENT_SECRET"),refresh_token,grant_type:"refresh_token"})});
 const j=await r.json();if(!r.ok||!j.access_token)throw Error("Autorização do Google indisponível.");
 return j.access_token as string;
}
const esc=(s:string)=>s.replace(/\\/g,"\\\\").replace(/'/g,"\\'");
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return reply({error:"Método inválido"},405);
 const jwt=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
 if(!jwt)return reply({error:"Faça login"},401);
 const {data:{user},error:ae}=await db.auth.getUser(jwt);
 if(ae||!user)return reply({error:"Sessão inválida"},401);
 const tentativa=crypto.randomUUID();let op:string|undefined;let envioId:string|undefined;
 const pendente=async()=>{if(!envioId)return false;const {data,error}=await db.from('correcoes_metadados_upload').select('id').eq('envio_id',envioId).eq('usuario_id',user.id).eq('estado','pendente').maybeSingle();return error?true:!!data;};
 const encerrar=async(acao:string)=>{
   const {data,error}=await db.rpc("encerrar_correcao_upload",{p_usuario:user.id,p_id:op,p_tentativa:tentativa,p_acao:acao});
   if(error)throw Error(error.message);return data;
 };
 try{
  const {envio_id,complemento,duracao}=await req.json();
  if(!uuid(envio_id)||typeof complemento!=="string"||complemento.length>80||!Number.isInteger(duracao)||duracao<1||duracao>36000)return reply({error:"Revise complemento e duração."},400);
  envioId=envio_id;
  const token=await googleToken();
  const {data,error}=await db.rpc("preparar_correcao_upload",{p_usuario:user.id,p_envio:envio_id,p_complemento:complemento,p_duracao:duracao,p_tentativa:tentativa});
  if(error)return reply({error:error.message,pendente:await pendente()},409);
  if(data.sem_alteracao)return reply({ok:true,...data});
  op=data.id;
  if(!op||!data.file_id||!data.pasta||!data.nome)throw Error("Reserva inválida.");
  const url=new URL("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(data.file_id));url.searchParams.set("supportsAllDrives","true");url.searchParams.set("fields","id,name,parents,trashed");
  const headers={Authorization:"Bearer "+token};
  const atual=await requisitar(url,{headers});if(!atual.ok)throw Error("Não foi possível conferir o arquivo no Drive.");
  const arquivo=await atual.json();
  if(arquivo.id!==data.file_id||arquivo.trashed||!arquivo.parents?.includes(data.pasta))throw Error("O arquivo não está mais no destino original.");
  if(arquivo.name!==data.nome&&arquivo.name!==data.nome_anterior)throw Error("O arquivo foi renomeado externamente. Procure a coordenação.");
  if(arquivo.name!==data.nome){
   const busca=new URL("https://www.googleapis.com/drive/v3/files");busca.searchParams.set("q","name = '"+esc(data.nome)+"' and '"+esc(data.pasta)+"' in parents and trashed = false");busca.searchParams.set("fields","files(id),nextPageToken,incompleteSearch");busca.searchParams.set("page_size","100");busca.searchParams.set("supportsAllDrives","true");busca.searchParams.set("includeItemsFromAllDrives","true");
   const lista=await requisitar(busca,{headers});if(!lista.ok)throw Error("Não foi possível conferir duplicidade no Drive.");
   const encontrados=await lista.json();
   if(encontrados.incompleteSearch)throw Error("Não foi possível verificar toda a pasta.");
   if(encontrados.files?.some((f:{id:string})=>f.id!==data.file_id)||encontrados.nextPageToken){await encerrar("cancelar");op=undefined;return reply({error:"Já existe um arquivo com o nome corrigido no Drive.",cancelado:true,pendente:false},409);}
   const rename=await requisitar(url,{method:"PATCH",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({name:data.nome})});
   if(!rename.ok)throw Error("Não foi possível confirmar a mudança de nome no Drive. Tente novamente.");
   const novo=await rename.json();if(novo.id!==data.file_id||novo.name!==data.nome)throw Error("O Drive não confirmou o nome esperado.");
  }
  const resultado=await encerrar("concluir");op=undefined;
  return reply({ok:true,...resultado});
 }catch(e){
  if(op)try{await encerrar("liberar")}catch{/* a reserva permanece para nova tentativa */}
  return reply({error:e instanceof Error?e.message:"Não foi possível concluir a correção.",pendente:await pendente()},409);
 }
});