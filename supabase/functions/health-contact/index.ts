import { createClient } from "npm:@supabase/supabase-js@2";
Deno.serve(async req=>{
 const origin=req.headers.get("origin");
 const allowed=origin==="https://insurancewithangela.com"||origin==="https://www.insurancewithangela.com";
 const headers={"Access-Control-Allow-Origin":allowed?origin!:"null","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type","Vary":"Origin","Cache-Control":"no-store","Content-Type":"application/json"};
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(!allowed)return reply({error:"Forbidden"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
 const raw=await req.text();if(raw.length>8192)return reply({error:"Invalid request"},400);
 const d=JSON.parse(raw);
 const clean=(v:unknown,n:number)=>typeof v==="string"&&v.length<=n&&!/[\x00-\x1f]/.test(v)?v.trim():"";
 const name=clean(d.name,120),email=clean(d.email,160),confirm=clean(d.confirmEmail,160),id=clean(d.id,36);
 const message=typeof d.message==="string"&&d.message.length<=1000?d.message.trim():"";
 if(!name||!email||email!==confirm||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!message||d.contact!=="yes"||d.website||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return reply({error:"Please check your information and consent."},400);
 const api=Deno.env.get("RESEND_API_KEY"),from=Deno.env.get("QUOTE_EMAIL_FROM");
 if(!api||!from)return reply({error:"Online requests are temporarily unavailable."},503);
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
 const limit=await db.rpc("take_quote_attempt");
 if(limit.error)return reply({error:"Please try again later."},503);
 if(!limit.data)return reply({error:"Please wait a minute before trying again."},429);
 const row={id,name,email,message,contact_confirmed:true,consent_version:"2026-12-06"};
 const saved=await db.from("health_contact_requests").upsert(row,{onConflict:"id",ignoreDuplicates:true});
 if(saved.error)return reply({error:"Could not save request. Please retry."},503);
 const existing=await db.from("health_contact_requests").select("*").eq("id",id).single();
 if(existing.error||Object.entries(row).some(([k,v])=>existing.data[k]!==v))return reply({error:"Please refresh and try again."},409);
 if(existing.data.notified_at)return reply({id});
 const sent=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+api,"Content-Type":"application/json","Idempotency-Key":"health-"+id},body:JSON.stringify({from,to:["health@insurancewithangela.com"],subject:"New health insurance contact request",text:["Reference: "+id,"Name: "+name,"Email: "+email,"Message: "+message,"Email contact consent confirmed.","Verify recipient before responding."].join("\n")})});
 if(!sent.ok){console.error("Resend status",sent.status);return reply({error:"Your request was saved, but notification could not be confirmed. Please retry."},503);}
 await db.from("health_contact_requests").update({notified_at:new Date().toISOString()}).eq("id",id);
 return reply({id});
 }catch{return reply({error:"Online requests are temporarily unavailable. Please retry."},503);}
});
