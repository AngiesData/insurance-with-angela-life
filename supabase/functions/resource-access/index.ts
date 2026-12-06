import { createClient } from "npm:@supabase/supabase-js@2";
const origins = {"https://insurancewithangela.com":"health","https://www.insurancewithangela.com":"health","https://life.insurancewithangela.com":"life"} as const;
Deno.serve(async req => {
  const origin=req.headers.get("origin") ?? "";
  const scope=origins[origin as keyof typeof origins];
  const headers={"Access-Control-Allow-Origin":scope?origin:"null","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type, apikey, authorization","Vary":"Origin","Cache-Control":"no-store","Content-Type":"application/json"};
  const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if (!scope) return reply({error:"Forbidden"},403);
  if(req.method==="OPTIONS") return new Response(null,{status:204,headers});
  if(req.method!=="POST") return reply({error:"Method not allowed"},405);
  try {
    const raw=await req.text();if(raw.length>2048)return reply({error:"Invalid request"},400);
    const {password}=JSON.parse(raw);
    const expected=Deno.env.get(scope==="health"?"HEALTH_RESOURCE_PASSWORD":"LIFE_RESOURCE_PASSWORD");
    if(!expected || expected.length<16)return reply({error:"Resources unavailable"},503);
    const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const limit=await db.rpc("take_resource_attempt",{p_scope:scope});
    if(limit.error)return reply({error:"Resources unavailable"},503);
    if(!limit.data)return reply({error:"Try again in a minute"},429);
    if(typeof password!=="string"||password.length>256)return reply({error:"Incorrect password"},401);
    const digest=async(s:string)=>new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
    const a=await digest(password),b=await digest(expected);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
    if(diff)return reply({error:"Incorrect password"},401);
    const bucket=db.storage.from(scope+"-resources");
    const files=[] as {name:string;url:string}[];
    for(let offset=0;offset<1000;offset+=100){
      const {data,error}=await bucket.list("",{limit:100,offset,sortBy:{column:"name",order:"asc"}});
      if(error)return reply({error:"Resources unavailable"},503);
      const names=(data??[]).filter(f=>f.id&&/\.(pdf|mp4|mp3)$/i.test(f.name)).map(f=>f.name);
      if(names.length){const signed=await bucket.createSignedUrls(names,900);if(signed.error)return reply({error:"Resources unavailable"},503);for(const f of signed.data??[])if(f.signedUrl&&f.path)files.push({name:f.path,url:f.signedUrl});}
      if(!data||data.length<100)break;
    }
    return reply({files});
  }catch{return reply({error:"Resources unavailable"},503);}
});