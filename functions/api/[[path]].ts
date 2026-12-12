interface Statement { bind(...values: unknown[]): Statement; run(): Promise<unknown>; first<T>(): Promise<T|null>; all<T>(): Promise<{results:T[]}> }
interface Env { DB: {prepare(sql:string):Statement; batch(stmts:Statement[]):Promise<unknown>}; ADMIN_TOKEN?:string; RATE_SALT?:string; TURNSTILE_SECRET?:string; TURNSTILE_SITEKEY?:string; SITE_ORIGIN?:string; BREVO_API_KEY?:string; MAIL_FROM?:string; TEAM_EMAIL?:string }
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const limits:Record<string,number>={name:100,email:180,phone:35,service:180,country:100,organization:180,level:100,deadline:10,consultation:180,subject:180,date:10,time:5,timezone:80,message:4000};
const emailOK=(v:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)&&v.length<=180;
const uuidOK=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const required=(env:Env)=>Boolean(env.DB&&env.SITE_ORIGIN&&env.RATE_SALT&&env.RATE_SALT.length>=32&&env.TURNSTILE_SITEKEY&&env.TURNSTILE_SECRET&&env.BREVO_API_KEY&&env.MAIL_FROM&&emailOK(env.MAIL_FROM)&&env.TEAM_EMAIL&&emailOK(env.TEAM_EMAIL));
export function validate(input:Record<string,unknown>){if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid input');const out:Record<string,string>={};for(const [key,max] of Object.entries(limits)){const v=input[key]??'';if(typeof v!=='string'||v.length>max)throw Error('Invalid '+key);out[key]=v.trim();}for(const k of ['name','email','service','country','deadline','subject','message'])if(!out[k])throw Error('Missing '+k);if(!emailOK(out.email)||out.message.length<15||input.consent!==true||input['bot-field'])throw Error('Invalid submission');for(const k of ['deadline','date'])if(out[k]&&(!/^\d{4}-\d{2}-\d{2}$/.test(out[k])||Number.isNaN(Date.parse(out[k]))||new Date(out[k]).toISOString().slice(0,10)!==out[k]))throw Error('Invalid date');if(out.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(out.time))throw Error('Invalid time');return out;}
async function digest(s:string){return new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));}
async function authorized(req:Request,env:Env){if(!env.ADMIN_TOKEN||env.ADMIN_TOKEN.length<32)return false;const a=await digest(req.headers.get('Authorization')||'');const b=await digest('Bearer '+env.ADMIN_TOKEN);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;}
async function readJSON(r:Request,max=16000){if(!r.headers.get('Content-Type')?.startsWith('application/json'))throw new Response('JSON required',{status:415});const reader=r.body?.getReader();if(!reader)throw new Response('Body required',{status:400});let size=0;const dec=new TextDecoder();let raw='';while(true){const{done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw new Response('Too large',{status:413});}raw+=dec.decode(value,{stream:true});}try{return JSON.parse(raw+dec.decode())}catch{throw new Response('Invalid JSON',{status:400})}}
async function limit(env:Env,label:string,max:number,period:number){const key=Array.from(await digest(env.RATE_SALT+':'+label)).map(x=>x.toString(16).padStart(2,'0')).join('');const now=Math.floor(Date.now()/1000);const r=await env.DB.prepare('INSERT INTO rate_limits(key,hits,expires) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN expires<=? THEN 1 ELSE hits+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING hits').bind(key,now+period,now,now).first<{hits:number}>();return Boolean(r&&r.hits<=max)}
async function mail(env:Env,id:string,kind:'client'|'team',data:Record<string,string>){
 const claimed=await env.DB.prepare("UPDATE enquiry_emails SET state='sending',updated_at=CURRENT_TIMESTAMP WHERE enquiry_id=? AND kind=? AND state='queued' RETURNING kind").bind(id,kind).first();if(!claimed)return;
 let state='unknown',provider:string|null=null;
 try{
 const client=kind==='client';
 const payload={sender:{name:'ScholarBridge Research Consultancy',email:env.MAIL_FROM},to:[{email:client?data.email:env.TEAM_EMAIL}],replyTo:{email:env.MAIL_FROM},subject:client?'ScholarBridge enquiry received':'New ScholarBridge enquiry',textContent:client?('Hello '+data.name+',\n\nWe received your research enquiry. Your reference is '+id+'. Our team will review it and contact you regarding next steps. This is not a confirmed consultation or publication commitment.\n\nScholarBridge Research Consultancy'):('A new research enquiry is recorded. Reference: '+id+'. Sign in to the protected dashboard to review the details: '+env.SITE_ORIGIN+'/admin.html\n\nNo client research details are included in this notification.'),tags:['scholarbridge',kind],headers:{'X-Mailin-custom':id+':'+kind}};
 const r=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':env.BREVO_API_KEY!,'content-type':'application/json','accept':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(8000),redirect:'manual'});
 if(r.ok){const body=await r.json() as {messageId?:string};if(typeof body.messageId==='string'&&body.messageId){state='accepted';provider=body.messageId;}}
 else if(r.status>=400&&r.status<500&&r.status!==408&&r.status!==429)state='failed';
 }catch{/* indeterminate: do not retry automatically or duplicate emails */}
 await env.DB.prepare('UPDATE enquiry_emails SET state=?,provider_id=?,updated_at=CURRENT_TIMESTAMP WHERE enquiry_id=? AND kind=?').bind(state,provider,id,kind).run();
}
export async function onRequest({request:r,env}:{request:Request;env:Env}){
 const path=new URL(r.url).pathname.replace(/\/$/,'');let stage='route';try{
 if(path==='/api/health'&&r.method==='GET'){await env.DB.prepare('SELECT 1').first();return json({status:'ok'});}
 if(path==='/api/config'&&r.method==='GET'){if(!required(env))return json({enabled:false});try{await env.DB.prepare('SELECT 1 FROM enquiry_emails LIMIT 1').first();return json({enabled:true,sitekey:env.TURNSTILE_SITEKEY});}catch{return json({enabled:false});}}
 if(path==='/api/social'&&r.method==='GET')return json((await env.DB.prepare('SELECT platform,url FROM social_accounts WHERE verified=1 AND url IS NOT NULL').all()).results);
 if(path.startsWith('/api/admin/')){
  if(!await authorized(r,env))return json({error:'Unauthorized'},401);
  if(path==='/api/admin/enquiries'&&r.method==='GET'){
   const u=new URL(r.url),status=u.searchParams.get('status')||'all',offset=Number(u.searchParams.get('offset')||0),q=(u.searchParams.get('q')||'').slice(0,100);
   if(!['all','received','reviewed','closed'].includes(status)||!Number.isSafeInteger(offset)||offset<0||offset>10000)return json({error:'Invalid filter'},400);
   const rows=await env.DB.prepare("SELECT e.id,e.name,e.email,e.service,e.status,e.created_at,(SELECT state FROM enquiry_emails WHERE enquiry_id=e.id AND kind='client') client_email,(SELECT state FROM enquiry_emails WHERE enquiry_id=e.id AND kind='team') team_email FROM enquiries e WHERE (?='all' OR e.status=?) AND (?='' OR instr(lower(e.name),lower(?))>0 OR instr(lower(e.email),lower(?))>0 OR instr(lower(e.service),lower(?))>0) ORDER BY e.created_at DESC,e.id LIMIT 50 OFFSET ?").bind(status,status,q,q,q,q,offset).all();
   return json(rows.results);
  }
  const id=path.split('/').pop();
  if(path.startsWith('/api/admin/enquiries/')&&uuidOK(id)){
   if(r.method==='GET'){const row=await env.DB.prepare('SELECT id,name,email,service,status,payload,created_at FROM enquiries WHERE id=?').bind(id).first();if(!row)return json({error:'Not found'},404);const mail=await env.DB.prepare('SELECT kind,state,provider_id,updated_at FROM enquiry_emails WHERE enquiry_id=?').bind(id).all();return json({enquiry:row,notifications:mail.results});}
   if(r.method==='PATCH'){if(r.headers.get('Origin')!==env.SITE_ORIGIN)return json({error:'Forbidden'},403);const body=await readJSON(r,1024);if(!['received','reviewed','closed'].includes(body?.status))return json({error:'Invalid status'},400);const row=await env.DB.prepare('UPDATE enquiries SET status=? WHERE id=? RETURNING id,status').bind(body.status,id).first();return row?json(row):json({error:'Not found'},404);}
  }
  return json({error:'Not found'},404);
 }
 if(path==='/api/enquiries'&&r.method==='POST'){
  if(!required(env))return json({error:'Submission service not configured'},503);
  if(r.headers.get('Origin')!==env.SITE_ORIGIN)return json({error:'Forbidden'},403);
  const input=await readJSON(r);let data:Record<string,string>;try{data=validate(input)}catch{return json({error:'Invalid form fields'},400);}
  if(!uuidOK(input.requestId)||typeof input.turnstileToken!=='string'||!input.turnstileToken.trim()||input.turnstileToken.length>2048)return json({error:'Verification required'},400);
  const ip=r.headers.get('CF-Connecting-IP')||'unknown',now=Math.floor(Date.now()/1000);
  stage='ip-rate-limit';if(!await limit(env,'ip:'+ip,5,600))return json({error:'Try again later'},429);
  stage='turnstile-request';const check=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET!,response:input.turnstileToken,remoteip:ip}),signal:AbortSignal.timeout(8000),redirect:'manual'});if(!check.ok)return json({error:'Verification unavailable'},503);
  stage='turnstile-response';const verified=await check.json() as {success?:boolean;hostname?:string;action?:string};if(!verified.success||verified.hostname!==new URL(env.SITE_ORIGIN!).hostname||verified.action!=='enquiry')return json({error:'Verification failed'},400);
  const id=input.requestId;
  stage='duplicate-check';if(await env.DB.prepare('SELECT id FROM enquiries WHERE id=?').bind(id).first())return json({error:'This reference has already been submitted. Please contact the team if unsure.',reference:id},409);
  stage='email-rate-limit';if(!await limit(env,'email:'+data.email.toLowerCase(),3,3600))return json({error:'Try again later'},429);
  // Store consent version with the data. Atomic outbox records prevent silent loss of notification state.
  const stored={...data,consent:true,privacyVersion:'2026-12-12',consentAt:new Date().toISOString()};
  stage='enquiry-insert';await env.DB.batch([env.DB.prepare('INSERT INTO enquiries(id,name,email,service,payload) VALUES (?,?,?,?,?)').bind(id,data.name,data.email,data.service,JSON.stringify(stored)),env.DB.prepare('INSERT INTO enquiry_emails(enquiry_id,kind) VALUES (?,?),(?,?)').bind(id,'client',id,'team')]);
  stage='email-dispatch';await Promise.allSettled([mail(env,id,'client',data),mail(env,id,'team',data)]);
  // Clean only expired rate-limit counters; never delete client records automatically.
  await env.DB.prepare('DELETE FROM rate_limits WHERE expires<?').bind(now-86400).run().catch(()=>{});
  const states=await env.DB.prepare('SELECT kind,state FROM enquiry_emails WHERE enquiry_id=?').bind(id).all<{kind:string;state:string}>().catch(()=>({results:[]}));
  return json({id,status:'received',notifications:states.results},201);
 }
 return json({error:'Not found'},404);
 }catch(e){if(e instanceof Response)return json({error:await e.text()},e.status);console.error('ScholarBridge backend failure',stage,e instanceof Error?e.name:'unknown');return json({error:'Service unavailable'},503);}
}
