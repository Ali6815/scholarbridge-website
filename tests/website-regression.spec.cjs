const {test,expect}=require('@playwright/test');
const AxeBuilder=require('@axe-core/playwright').default;
const fs=require('node:fs'),path=require('node:path');
const base='http://127.0.0.1:8765',root=path.resolve('public');
const excluded=['admin.html','__forms.html'];
const pages=fs.readdirSync(root).filter(x=>x.endsWith('.html')&&!excluded.includes(x));
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
 for(const file of pages)test(file+' '+viewport.width,async({browser})=>{
 const context=await browser.newContext({viewport});const errors=[],bad=[],tracking=[];let configHits=0;
 await context.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin===base&&u.pathname==='/api/config'&&r.request().method()==='GET'){configHits++;return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({enabled:false})});}if(u.origin===base&&['GET','HEAD'].includes(r.request().method()))return r.continue();if(/google-analytics|googletagmanager|doubleclick|googleadservices/.test(u.hostname))tracking.push(u.href);return r.abort();});
 const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)bad.push(r.url()+' '+r.status())});
 const res=await p.goto(base+'/'+file,{waitUntil:'load'});expect(res.status()).toBe(200);
 await expect(p.locator('#sb-cookie')).toBeVisible();await expect(p.locator('#sb-cookie-reject')).toBeVisible();
 await p.locator('#sb-cookie-reject').click();await expect(p.locator('#sb-cookie')).toBeHidden();
 expect(await p.evaluate(()=>window['ga-disable-G-7NTRFKBWXD'])).toBe(true);
 await p.evaluate(async()=>{await document.fonts.ready;const finite=document.getAnimations().filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime));await Promise.race([Promise.allSettled(finite.map(a=>a.finished)),new Promise(r=>setTimeout(r,2500))]);});
 await p.waitForTimeout(1000);
 if(['book-consultation.html','contact.html'].includes(file)){await expect.poll(()=>configHits).toBeGreaterThan(0);await expect(p.locator('.online-enquiry')).toBeHidden();await expect(p.locator('#contact-form')).toBeVisible();}
 if(file==='systematic-literature-review.html'){const region=p.locator('.table-scroll');await expect(region).toHaveAttribute('tabindex','0');await region.focus();await expect(region).toBeFocused();if(viewport.width===390){const overflow=await region.evaluate(e=>e.scrollWidth>e.clientWidth);if(overflow){await p.keyboard.press('ArrowRight');await expect.poll(()=>region.evaluate(e=>e.scrollLeft)).toBeGreaterThan(0);}}}
 const axe=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
 console.log('AXE '+JSON.stringify({file,width:viewport.width,violations:axe.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>({target:n.target,details:n.any.map(a=>a.data)}))}))}));
 expect.soft(axe.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),'WCAG automated violations').toEqual([]);
 const audit=await p.evaluate(()=>({title:document.title,lang:document.documentElement.lang,overflow:document.documentElement.scrollWidth-innerWidth,links:[...document.querySelectorAll('a[href]')].map(a=>({href:a.getAttribute('href'),name:(a.textContent||'').trim()||a.getAttribute('aria-label')||a.getAttribute('title')||a.querySelector('img')?.alt||''})),settings:!!document.querySelector('#sb-cookie-settings')}));
 expect(audit.title).not.toBe('');expect(audit.settings).toBe(true);
 const broken=[];for(const a of audit.links){if(!a.href||a.href.startsWith('#'))continue;const u=new URL(a.href,base+'/'+file);if(u.origin===base){let f=path.join(root,decodeURIComponent(u.pathname));if(!fs.existsSync(f)&&!fs.existsSync(f+'.html')&&!fs.existsSync(path.join(f,'index.html')))broken.push(a.href);}}
 console.log(JSON.stringify({file,width:viewport.width,errors,bad,broken,overflow:audit.overflow,lang:audit.lang,unnamedLinks:audit.links.filter(a=>!a.name).length,contactLinks:audit.links.filter(a=>/^(mailto:|tel:|https:\/\/wa.me\/)/.test(a.href)).map(a=>a.href)}));
 expect.soft(errors,'JavaScript errors').toEqual([]);expect.soft(bad,'local resource failures').toEqual([]);expect.soft(broken,'broken local links').toEqual([]);expect.soft(tracking,'tracking before consent').toEqual([]);expect.soft(audit.overflow,'horizontal overflow').toBeLessThanOrEqual(2);
 if(file==='book-consultation.html'){const form=p.locator('#contact-form');await expect(form).toBeVisible();expect(await form.evaluate(f=>f.checkValidity())).toBe(false);await expect(p.locator('#client-email')).toHaveAttribute('type','email');}
 await context.close();
 });
}
for(const file of excluded)test('excluded direct access '+file,async({request})=>{const r=await request.get(base+'/'+file);expect(r.status()).toBe(200);console.log(file+' direct HTTP '+r.status());});
test('SEO metadata unchanged from main baseline',()=>{const cp=require('node:child_process');const tags=s=>(s.match(/<title\b[^>]*>[\s\S]*?<\/title>|<meta\b[^>]*>|<link\b[^>]*rel=["']canonical["'][^>]*>/gi)||[]);for(const f of pages){const old=cp.execFileSync('git',['show','origin/main:public/'+f],{encoding:'utf8'});expect(tags(fs.readFileSync(path.join(root,f),'utf8')),f).toEqual(tags(old));}});

for(const width of [1280,390])test('navigation consultation '+width,async({browser})=>{const c=await browser.newContext({viewport:{width,height:844}});await c.route('**/*',r=>r.request().url().startsWith(base)&&r.request().method()==='GET'?r.continue():r.abort());const p=await c.newPage();await p.goto(base+'/index.html');await p.locator('#sb-cookie-reject').click();const links=p.locator('a[href*="book-consultation"]');const visible=links.filter({visible:true}).first();await expect(visible).toBeVisible();await visible.click();await expect(p).toHaveURL(/book-consultation/);await expect(p.locator('#contact-form')).toBeVisible();await c.close();});
