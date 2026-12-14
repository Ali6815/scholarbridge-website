interface Statement { bind(...values: unknown[]): Statement; run(): Promise<unknown>; first<T>(): Promise<T|null>; all<T>(): Promise<{results:T[]}> }
interface Env { DB: {prepare(sql:string):Statement; batch(stmts:Statement[]):Promise<unknown>}; ADMIN_TOKEN?:string; RATE_SALT?:string; TURNSTILE_SECRET?:string; TURNSTILE_SITEKEY?:string; SITE_ORIGIN?:string; BREVO_API_KEY?:string; MAIL_FROM?:string; TEAM_EMAIL?:string; CRM_WEBHOOK_URL?:string; CRM_SECRET?:string }
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const limits:Record<string,number>={name:100,email:180,phone:35,service:180,country:100,organization:180,level:100,deadline:10,consultation:180,subject:180,date:10,time:5,timezone:80,message:4000};
const emailOK=(v:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)&&v.length<=180;
const dateOK=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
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

// CRM state lives in the existing JSON payload; it is inserted atomically with the enquiry.
// Only the minimum contact and service fields leave D1. No research narrative or subject is exported.
type CRMState={state:string;attempts:number;due:number;lease?:string;error?:string};
const crmMaxAttempts=5;
const crmStart=()=>({state:'queued',attempts:0,due:0});
export function crmReady(env:Pick<Env,'CRM_WEBHOOK_URL'|'CRM_SECRET'>){
 try{const u=new URL(env.CRM_WEBHOOK_URL||'');return u.protocol==='https:'&&u.hostname==='script.google.com'&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname)&&typeof env.CRM_SECRET==='string'&&env.CRM_SECRET.length>=40;}catch{return false;}
}
const sheetText=(v:unknown)=>{const s=typeof v==='string'?v:'';return /^[\s\u0000-\u001f]*[=+\-@]/.test(s)?"'"+s:s};
export function crmPayload(id:string,data:Record<string,unknown>,states:{kind:string;state:string}[],secret:string){
 const emailState=(kind:string)=>({accepted:'Accepted',failed:'Failed',unknown:'Unknown',sending:'Pending',queued:'Pending'}[states.find(x=>x.kind===kind)?.state as 'accepted'|'failed'|'unknown'|'sending'|'queued']||'Pending');
 return {secret,enquiry_id:id,name:sheetText(data.name),email:sheetText(data.email),phone:sheetText(data.phone),country:sheetText(data.country),organization:sheetText(data.organization),research_field:'',service:sheetText(data.service),deadline:sheetText(data.deadline),client_email_status:emailState('client'),team_email_status:emailState('team'),message:'Review details in protected enquiry dashboard.'};
}
export async function crmPost(env:Pick<Env,'CRM_WEBHOOK_URL'|'CRM_SECRET'>,payload:ReturnType<typeof crmPayload>|{secret:string;enquiry_id:string;action:string;status:string;followup_date:string|null;workflow_revision:number},send:typeof fetch=fetch):Promise<string>{
 if(!crmReady(env))return 'not_configured';
 try{
  const signal=AbortSignal.timeout(25000);
  let r=await send(env.CRM_WEBHOOK_URL!,{method:'POST',headers:{'content-type':'application/json','accept':'application/json'},body:JSON.stringify(payload),redirect:'manual',signal});
  if(r.status===302||r.status===303){
   const location=r.headers.get('location');if(!location)return 'invalid_redirect';
   const u=new URL(location);
   if(u.protocol!=='https:'||u.hostname!=='script.googleusercontent.com'||u.username||u.password||u.port||u.pathname!=='/macros/echo')return 'invalid_redirect';
   // The redirected content URL is fetched with GET; NEVER forward the secret.
   r=await send(u.toString(),{method:'GET',headers:{accept:'application/json'},redirect:'manual',signal});
  }
  if(!r.ok)return 'http_'+r.status;
  if(!r.headers.get('content-type')?.toLowerCase().includes('application/json'))return 'invalid_response';
  const result=await r.json() as {success?:boolean;duplicate?:boolean;enquiry_id?:string;error?:string;workflow_revision?:number};
  if(result?.success===true&&result.enquiry_id===payload.enquiry_id&&(!("workflow_revision" in payload)||result.workflow_revision===payload.workflow_revision)&&(result.duplicate===true||result.duplicate===false))return 'synced';
  if(result?.error==='Unauthorized')return 'unauthorized';
  const safeCodes=['invalid_request','invalid_id','invalid_intake','invalid_workflow','invalid_header','duplicate_id','missing_enquiry','stale_revision','revision_conflict','sheet_configuration','sheet_read_failed','sheets_service_unavailable','sheet_write_failed','lock_busy','unsupported_action','processing_failed'];
  const code=(result as {code?:string})?.code;
  return typeof code==='string'&&safeCodes.includes(code)?code:result?.success===true?'invalid_acknowledgement':'rejected';
 }catch{return 'network_or_timeout';}
}
async function syncCRM(env:Env,id:string,manual=false){
 if(!crmReady(env))return 'not_configured';
 const now=Math.floor(Date.now()/1000),lease=crypto.randomUUID();
 // Atomic claim: no two workers can submit the same ID simultaneously. A lost worker can be reclaimed after 60s.
 const row=await env.DB.prepare("UPDATE enquiries SET payload=json_set(payload,'$.crm.state','sending','$.crm.attempts',json_extract(payload,'$.crm.attempts')+1,'$.crm.due',?,'$.crm.lease',?) WHERE id=? AND json_extract(payload,'$.crm.state') IN ('queued','retry','sending') AND (json_extract(payload,'$.crm.due')<=? OR (?=1 AND json_extract(payload,'$.crm.state') IN ('queued','retry'))) AND (?=1 OR json_extract(payload,'$.crm.attempts')<?) RETURNING payload").bind(now+60,lease,id,now,manual?1:0,manual?1:0,crmMaxAttempts).first<{payload:string}>();
 if(!row)return 'not_due_or_already_synced';
 const data=JSON.parse(row.payload) as Record<string,unknown>&{crm:CRMState};
 let result='internal_error';
 try{
  const states=await env.DB.prepare('SELECT kind,state FROM enquiry_emails WHERE enquiry_id=?').bind(id).all<{kind:string;state:string}>();
  result=await crmPost(env,crmPayload(id,data,states.results,env.CRM_SECRET!));
 }catch{/* retain retry state if state read failed */}
 const due=result==='synced'?0:Math.floor(Date.now()/1000)+Math.min(3600,60*2**Math.min(data.crm.attempts-1,6));
 const next:CRMState={state:result==='synced'?'synced':'retry',attempts:data.crm.attempts,due,error:result==='synced'?'':result};
 await env.DB.prepare("UPDATE enquiries SET payload=json_set(payload,'$.crm',json(?)) WHERE id=? AND json_extract(payload,'$.crm.lease')=?").bind(JSON.stringify(next),id,lease).run();
 return result;
}
async function retryPendingCRM(env:Env,exclude:string){
 if(!crmReady(env))return;
 const now=Math.floor(Date.now()/1000);
 const row=await env.DB.prepare("SELECT id FROM enquiries WHERE id<>? AND json_extract(payload,'$.crm.state') IN ('queued','retry','sending') AND json_extract(payload,'$.crm.due')<=? AND json_extract(payload,'$.crm.attempts')<? ORDER BY json_extract(payload,'$.crm.due'),created_at LIMIT 1").bind(exclude,now,crmMaxAttempts).first<{id:string}>();
 if(row)await syncCRM(env,row.id);
}

// Workflow outbox is committed atomically with the authoritative dashboard state.
async function syncWorkflow(env:Env,id:string,manual=false){
 if(!crmReady(env))return 'not_configured';
 const now=Math.floor(Date.now()/1000),lease=crypto.randomUUID();
 const row=await env.DB.prepare("UPDATE enquiries SET payload=json_set(payload,'$.workflow.state','sending','$.workflow.attempts',json_extract(payload,'$.workflow.attempts')+1,'$.workflow.due',?,'$.workflow.lease',?) WHERE id=? AND json_extract(payload,'$.crm.state')='synced' AND json_extract(payload,'$.workflow.state') IN ('queued','retry','sending') AND (json_extract(payload,'$.workflow.due')<=? OR (?=1 AND json_extract(payload,'$.workflow.state') IN ('queued','retry'))) AND (?=1 OR json_extract(payload,'$.workflow.attempts')<5) RETURNING status,payload").bind(now+60,lease,id,now,manual?1:0,manual?1:0).first<{status:string;payload:string}>();
 if(!row)return 'not_due_or_intake_pending';
 const data=JSON.parse(row.payload),w=data.workflow;
 const result=await crmPost(env,{secret:env.CRM_SECRET!,enquiry_id:id,action:'workflow_update',status:row.status,followup_date:data.followup_date??null,workflow_revision:w.revision});
 const due=result==='synced'?0:Math.floor(Date.now()/1000)+Math.min(3600,60*2**Math.min(w.attempts-1,6));
 await env.DB.prepare("UPDATE enquiries SET payload=json_set(payload,'$.workflow.state',?,'$.workflow.due',?,'$.workflow.error',?) WHERE id=? AND json_extract(payload,'$.workflow.lease')=? AND json_extract(payload,'$.workflow.revision')=?").bind(result==='synced'?'synced':'retry',due,result==='synced'?'':result,id,lease,w.revision).run();
 return result;
}
async function maintenance(env:Env){
 const now=Math.floor(Date.now()/1000),deadline=Date.now()+90000;let intakeChecked=0,workflowChecked=0;
 const rows=await env.DB.prepare("SELECT id FROM enquiries WHERE json_extract(payload,'$.crm.state') IN ('queued','retry','sending') AND json_extract(payload,'$.crm.due')<=? AND json_extract(payload,'$.crm.attempts')<5 LIMIT 10").bind(now).all<{id:string}>();
 for(const row of rows.results){if(Date.now()>=deadline)break;await syncCRM(env,row.id);intakeChecked++;}
 const workflows=await env.DB.prepare("SELECT id FROM enquiries WHERE json_extract(payload,'$.crm.state')='synced' AND json_extract(payload,'$.workflow.state') IN ('queued','retry','sending') AND json_extract(payload,'$.workflow.due')<=? AND json_extract(payload,'$.workflow.attempts')<5 LIMIT 10").bind(now).all<{id:string}>();
 for(const row of workflows.results){if(Date.now()>=deadline)break;await syncWorkflow(env,row.id);workflowChecked++;}
 const due=await env.DB.prepare("SELECT id,json_extract(payload,'$.followup_date') followup_date FROM enquiries WHERE status<>'closed' AND json_extract(payload,'$.followup_date')<=date('now','+4 hours') ORDER BY followup_date LIMIT 100").all();
 return {intake_checked:intakeChecked,workflow_checked:workflowChecked,due:due.results};
}

export async function onRequest({request:r,env,waitUntil}:{request:Request;env:Env;waitUntil?:(p:Promise<unknown>)=>void}){
 const path=new URL(r.url).pathname.replace(/\/$/,'');let stage='route';try{
 if(path==='/api/health'&&r.method==='GET'){await env.DB.prepare('SELECT 1').first();return json({status:'ok'});}
 if(path==='/api/config'&&r.method==='GET'){if(!required(env))return json({enabled:false});try{await env.DB.prepare('SELECT 1 FROM enquiry_emails LIMIT 1').first();return json({enabled:true,sitekey:env.TURNSTILE_SITEKEY});}catch{return json({enabled:false});}}
 if(path==='/api/social'&&r.method==='GET')return json((await env.DB.prepare('SELECT platform,url FROM social_accounts WHERE verified=1 AND url IS NOT NULL').all()).results);
 if(path.startsWith('/api/admin/')){
  if(!await authorized(r,env))return json({error:'Unauthorized'},401);
  if(path==='/api/admin/maintenance'&&r.method==='POST'){return json(await maintenance(env));}
  if(path==='/api/admin/enquiries'&&r.method==='GET'){
   const u=new URL(r.url),status=u.searchParams.get('status')||'all',offset=Number(u.searchParams.get('offset')||0),q=(u.searchParams.get('q')||'').slice(0,100),followup=u.searchParams.get('followup')||'all';
   if(!['all','scheduled','due','none'].includes(followup)||!['all','received','reviewed','closed'].includes(status)||!Number.isSafeInteger(offset)||offset<0||offset>10000)return json({error:'Invalid filter'},400);
   const rows=await env.DB.prepare("SELECT e.id,e.name,e.email,e.service,e.status,e.created_at,json_extract(e.payload,'$.followup_date') followup_date,COALESCE(json_extract(e.payload,'$.crm.state'),'not_tracked') crm_state,COALESCE(json_extract(e.payload,'$.crm.attempts'),0) crm_attempts,(SELECT state FROM enquiry_emails WHERE enquiry_id=e.id AND kind='client') client_email,(SELECT state FROM enquiry_emails WHERE enquiry_id=e.id AND kind='team') team_email FROM enquiries e WHERE (?='all' OR e.status=?) AND (?='' OR instr(lower(e.name),lower(?))>0 OR instr(lower(e.email),lower(?))>0 OR instr(lower(e.service),lower(?))>0) AND (?='all' OR (?='scheduled' AND e.status<>'closed' AND json_extract(e.payload,'$.followup_date') IS NOT NULL) OR (?='due' AND e.status<>'closed' AND json_extract(e.payload,'$.followup_date')<=date('now','+4 hours')) OR (?='none' AND json_extract(e.payload,'$.followup_date') IS NULL)) ORDER BY e.created_at DESC,e.id LIMIT 50 OFFSET ?").bind(status,status,q,q,q,q,followup,followup,followup,followup,offset).all();
   return json(rows.results);
  }
  const retryMatch=path.match(/^\/api\/admin\/enquiries\/([^/]+)\/crm-retry$/);
  if(retryMatch&&r.method==='POST'&&uuidOK(retryMatch[1])){
   if(r.headers.get('Origin')!==env.SITE_ORIGIN)return json({error:'Forbidden'},403);
   if(!crmReady(env))return json({error:'CRM not configured'},503);
   const id=retryMatch[1],row=await env.DB.prepare('SELECT id FROM enquiries WHERE id=?').bind(id).first();if(!row)return json({error:'Not found'},404);
   const intake=await syncCRM(env,id,true);
   const workflow=await syncWorkflow(env,id,true);
   const current=await env.DB.prepare("SELECT json_extract(payload,'$.crm.state') intake_state,json_extract(payload,'$.workflow.state') workflow_state,json_extract(payload,'$.workflow.error') workflow_error FROM enquiries WHERE id=?").bind(id).first();
   return json({result:workflow,intake,workflow,current});
  }
  const id=path.split('/').pop();
  if(/^\/api\/admin\/enquiries\/[^/]+$/.test(path)&&uuidOK(id)){
   if(r.method==='GET'){const row=await env.DB.prepare('SELECT id,name,email,service,status,payload,created_at FROM enquiries WHERE id=?').bind(id).first();if(!row)return json({error:'Not found'},404);const mail=await env.DB.prepare('SELECT kind,state,provider_id,updated_at FROM enquiry_emails WHERE enquiry_id=?').bind(id).all();return json({enquiry:row,notifications:mail.results});}
   if(r.method==='PATCH'){if(r.headers.get('Origin')!==env.SITE_ORIGIN)return json({error:'Forbidden'},403);const body=await readJSON(r,1024);if(!['received','reviewed','closed'].includes(body?.status))return json({error:'Invalid status'},400);const hasDate=Object.prototype.hasOwnProperty.call(body,'followup_date');if(hasDate&&body.followup_date!==null&&!dateOK(body.followup_date))return json({error:'Invalid follow-up date'},400);
    if(body.status==='closed'&&hasDate&&body.followup_date!==null)return json({error:'Clear follow-up before closing'},400);
    // Status and follow-up are changed in one statement; preserve CRM lease and all other JSON fields.
    const row=await env.DB.prepare("UPDATE enquiries SET status=?,payload=json_set(CASE WHEN ?='closed' THEN json_remove(payload,'$.followup_date') WHEN ?=1 AND ? IS NULL THEN json_remove(payload,'$.followup_date') WHEN ?=1 THEN json_set(payload,'$.followup_date',?) ELSE payload END,'$.workflow',json_object('revision',COALESCE(json_extract(payload,'$.workflow.revision'),0)+1,'state','queued','attempts',0,'due',0)) WHERE id=? RETURNING id,status,json_extract(payload,'$.followup_date') followup_date").bind(body.status,body.status,hasDate?1:0,body.followup_date??null,hasDate?1:0,body.followup_date??null,id).first();if(!row)return json({error:'Not found'},404);const task=syncWorkflow(env,id).catch(()=>{console.error('ScholarBridge workflow dispatch failed');});if(waitUntil)waitUntil(task);else await task;return json(row);}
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
  const stored={...data,consent:true,privacyVersion:'2026-12-13',consentAt:new Date().toISOString(),crm:crmStart()};
  stage='enquiry-insert';try{await env.DB.batch([env.DB.prepare('INSERT INTO enquiries(id,name,email,service,payload) VALUES (?,?,?,?,?)').bind(id,data.name,data.email,data.service,JSON.stringify(stored)),env.DB.prepare('INSERT INTO enquiry_emails(enquiry_id,kind) VALUES (?,?),(?,?)').bind(id,'client',id,'team')]);}catch(e){if(await env.DB.prepare('SELECT id FROM enquiries WHERE id=?').bind(id).first())return json({error:'This reference has already been submitted. Please contact the team if unsure.',reference:id},409);throw e;}
  stage='email-dispatch';await Promise.allSettled([mail(env,id,'client',data),mail(env,id,'team',data)]);
  // CRM failure must never invalidate a durably recorded enquiry or trigger another email.
  stage='crm-dispatch';const crmTask=async()=>{await syncCRM(env,id).catch(()=>{});await retryPendingCRM(env,id).catch(()=>{});};
  if(waitUntil)waitUntil(crmTask());else await crmTask();
  // Clean only expired rate-limit counters; never delete client records automatically.
  await env.DB.prepare('DELETE FROM rate_limits WHERE expires<?').bind(now-86400).run().catch(()=>{});
  const states=await env.DB.prepare('SELECT kind,state FROM enquiry_emails WHERE enquiry_id=?').bind(id).all<{kind:string;state:string}>().catch(()=>({results:[]}));
  return json({id,status:'received',notifications:states.results},201);
 }
 return json({error:'Not found'},404);
 }catch(e){if(e instanceof Response)return json({error:await e.text()},e.status);console.error('ScholarBridge backend failure',stage,e instanceof Error?e.name:'unknown');return json({error:'Service unavailable'},503);}
}

