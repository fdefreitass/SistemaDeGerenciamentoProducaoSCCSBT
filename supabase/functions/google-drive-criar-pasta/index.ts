import {createClient} from "npm:@supabase/supabase-js@2.57.0";
const env=(key:string)=>Deno.env.get(key)!;
const db=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false}});
const cors={"Access-Control-Allow-Origin":"https://producaosccsbt.pages.dev","Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS"};
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json",...cors}});
const root="1o9Fka-fIaGUqartFlO88mQRGsLqXvTw4";
async function token(){
 const {data:refresh,error}=await db.rpc("drive_oauth_ler_token");
 if(error||!refresh)throw Error("Google Drive não conectado");
 const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({client_id:env("GOOGLE_CLIENT_ID"),client_secret:env("GOOGLE_CLIENT_SECRET"),refresh_token:refresh,grant_type:"refresh_token"})});
 const result=await response.json();
 if(!response.ok||!result.access_token)throw Error("Autorização do Google expirada. Reconecte o Drive.");
 return result.access_token as string;
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return respond({error:"Método inválido"},405);
 const jwt=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
 if(!jwt)return respond({error:"Faça login"},401);
 const {data:{user},error:authError}=await db.auth.getUser(jwt);
 if(authError||!user)return respond({error:"Sessão inválida"},401);
 const {data:profile}=await db.from("perfis").select("ativo,troca_senha_pendente").eq("id",user.id).single();
 const {data:h}=await db.from("hierarquia_perfis").select("cargo").eq("perfil_id",user.id).maybeSingle();
 if(!profile?.ativo||profile.troca_senha_pendente||!h||!["adm_desenvolvedor","coordenador"].includes(h.cargo))return respond({error:"Apenas coordenadores e ADM podem criar pastas"},403);
 try{
  const body=await req.json();
  const access=await token();
  async function ensureFolder(name:string,parent:string){
    const escapedName=name.replace(/\\/g,"\\\\").replace(/'/g,"\\'");
    const q=new URL("https://www.googleapis.com/drive/v3/files");
    q.searchParams.set("q",`name = '${escapedName}' and '${parent}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
    q.searchParams.set("fields","nextPageToken,files(id,name)");q.searchParams.set("pageSize","100");
    const found=await fetch(q,{headers:{Authorization:"Bearer "+access}});
    if(!found.ok)throw Error("Não foi possível consultar as pastas do Google Drive");
    const matches=(await found.json()).files??[];
    if(matches.length>1)throw Error("Existem pastas duplicadas com esse nome. É necessário resolver a duplicidade.");
    if(matches.length===1)return {id:matches[0].id as string,existing:true};
    const created=await fetch("https://www.googleapis.com/drive/v3/files?fields=id,name",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({name,mimeType:"application/vnd.google-apps.folder",parents:[parent]})});
    const result=await created.json();
    if(!created.ok||!result.id)throw Error(result.error?.message||"Não foi possível criar a pasta no Google Drive");
    return {id:result.id as string,existing:false};
  }
  async function ensureType(codigo:string){
    const {data:tipo,error}=await db.from("tipos_padronizacao").select("codigo,nome,ativo,drive_folder_id").eq("codigo",codigo).single();
    if(error||!tipo?.ativo)throw Error("Tipo de material não encontrado ou desativado");
    if(tipo.drive_folder_id)return tipo.drive_folder_id as string;
    const folder=await ensureFolder(tipo.nome.trim().toUpperCase(),root);
    const {error:saveError}=await db.from("tipos_padronizacao").update({drive_folder_id:folder.id}).eq("codigo",codigo).is("drive_folder_id",null);
    if(saveError)throw Error("Pasta criada, mas o vínculo do tipo não pôde ser salvo");
    return folder.id;
  }
  if(typeof body?.tipo_codigo==="string"){
    const parent=await ensureType(body.tipo_codigo);
    return respond({folder_id:parent,url:"https://drive.google.com/drive/folders/"+parent});
  }
  const id=body?.destino_id;
  if(typeof id!=="string"||!/^[0-9a-f-]{36}$/i.test(id))return respond({error:"Destino inválido"},400);
  const {data:destino,error:de}=await db.from("destinos_padronizacao").select("id,tipo,nome,drive_folder_id,ativo").eq("id",id).single();
  if(de||!destino?.ativo)return respond({error:"Destino não encontrado"},404);
  if(destino.drive_folder_id)return respond({folder_id:destino.drive_folder_id,existing:true});
  const parent=await ensureType(destino.tipo);
  const folder=await ensureFolder(destino.nome,parent);
  const folderId=folder.id;
  const {data:updated,error:updateError}=await db.from("destinos_padronizacao").update({drive_folder_id:folderId}).eq("id",id).is("drive_folder_id",null).select("id,drive_folder_id").maybeSingle();
  if(updateError)throw Error("Pasta criada no Drive, mas não foi possível registrar o vínculo. Tente novamente.");
  if(!updated){
   const {data:current}=await db.from("destinos_padronizacao").select("drive_folder_id").eq("id",id).single();
   return respond({folder_id:current?.drive_folder_id??folderId,existing:true});
  }
  return respond({folder_id:folderId,existing:folder.existing,url:"https://drive.google.com/drive/folders/"+folderId});
 }catch(error){return respond({error:error instanceof Error?error.message:"Falha ao criar pasta"},500)}
});