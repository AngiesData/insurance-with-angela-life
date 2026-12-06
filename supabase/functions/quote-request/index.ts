import { createClient } from "npm:@supabase/supabase-js@2";
const products:Record<string,string>={term:"Increasing Term Life Insurance",whole:"Whole Life Insurance (Health Questions)",guaranteed:"Guaranteed Acceptance Whole Life",level:"Level Term Life Insurance",living:"Term Life with Living Benefits"};
const accidents:Record<string,string>={unsure:"No preference",none:"Base coverage only","1x":"1× additional benefit","2x":"2× additional benefit",max:"Maximum available"};
const goals=["Protect my family","Replace income or cover debts","Cover final expenses","Leave an inheritance"];
Deno.serve(async req=>{
 const origin=req.headers.get("origin"), allowed=origin==="https://life.insurancewithangela.com";
 const headers={"Access-Control-Allow-Origin":allowed?origin!:"null","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type","Vary":"Origin","Cache-Control":"no-store","Content-Type":"application/json"};
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(!allowed)return reply({error:"Forbidden"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
 const raw=await req.text();if(raw.length>4096)return reply({error:"Invalid request"},400);
 const d=JSON.parse(raw);const clean=(v:unknown,n:number)=>typeof v==="string"&&v.length<=n&&!/[\r\n\x00-\x1f]/.test(v)?v.trim():"";
 const first=clean(d.first,80),last=clean(d.last,80),email=clean(d.email,160),confirm=clean(d.confirmEmail,160),product=clean(d.product,20),goal=clean(d.goal,80),id=clean(d.id,36),accident=product==="term"?clean(d.accident,20):"";
 if(!first||!last||!email||email!==confirm||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||d.state!=="MA"||!Object.hasOwn(products,product)||!goals.includes(goal)||(product==="term"&&!Object.hasOwn(accidents,accident))||d.accurate!=="yes"||d.contact!=="yes"||d.website||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return reply({error:"Please check your information and consent."},400);
 const api=Deno.env.get("RESEND_API_KEY"),from=Deno.env.get("QUOTE_EMAIL_FROM");if(!api||!from)return reply({error:"Online requests are temporarily unavailable."},503);
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
 const limit=await db.rpc("take_quote_attempt");if(limit.error)return reply({error:"Please try again later."},503);if(!limit.data)return reply({error:"Please wait a minute before trying again."},429);
 const row={id,first_name:first,last_name:last,email,state:"MA",product,goal,accidental_preference:accident||null,consent_version:"2026-12-05-v15",accuracy_confirmed:true,contact_confirmed:true};
 const saved=await db.from("life_quote_requests").upsert(row,{onConflict:"id",ignoreDuplicates:true});if(saved.error)return reply({error:"Could not save request. Please try again."},503);
 const existing=await db.from("life_quote_requests").select("*").eq("id",id).single();
 if(existing.error||Object.entries(row).some(([k,v])=>existing.data[k]!==v))return reply({error:"Please refresh and try again."},409);
 if(existing.data.notified_at)return reply({id});
 const message=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+api,"Content-Type":"application/json","Idempotency-Key":"quote-"+id},body:JSON.stringify({from,to:["life@insurancewithangela.com"],subject:"New life insurance quote request: "+products[product],text:["Reference: "+id,"Name: "+first+" "+last,"Email: "+email,"State: Massachusetts","Product: "+products[product],"Goal: "+goal,"Accidental death preference: "+(accidents[accident]||"Not applicable"),"Accuracy and email consent confirmed.","Prepare the quote manually in Ethos; verify recipient before sending."].join("\n")})});
 if(!message.ok)return reply({error:"Your request was saved, but notification could not be confirmed. Please retry."},503);
 await db.from("life_quote_requests").update({notified_at:new Date().toISOString()}).eq("id",id);
 return reply({id});
 }catch{return reply({error:"Online requests are temporarily unavailable. Please try again."},503);}
});