const {test,expect}=require('@playwright/test');
const base='http://127.0.0.1:8765';
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
test('consent lifecycle '+viewport.width,async({browser})=>{
 const context=await browser.newContext({viewport}); const requests=[];
 await context.route(/https?:\/\/(?:[^/]+\.)?(?:googletagmanager\.com|google-analytics\.com)\//,async route=>{requests.push(route.request().url());await route.fulfill({contentType:'application/javascript',body:''})});
 const p=await context.newPage(); await p.goto(base+'/index.html',{waitUntil:'domcontentloaded'});
 await expect(p.locator('#sb-cookie')).toBeVisible();expect(requests.length).toBe(0);
 await p.locator('#sb-cookie-reject').click();await expect(p.locator('#sb-cookie')).toBeHidden();
 await p.goto(base+'/services.html',{waitUntil:'domcontentloaded'});await expect(p.locator('#sb-cookie')).toBeHidden();expect(requests.length).toBe(0);
 await p.locator('#sb-cookie-settings').click();await p.locator('#sb-cookie-accept').click();
 await expect.poll(()=>requests.filter(x=>x.includes('/gtag/js')).length).toBe(1);
 const q=await context.newPage();await q.goto(base+'/contact.html',{waitUntil:'domcontentloaded'});await expect.poll(()=>requests.filter(x=>x.includes('/gtag/js')).length).toBe(2);
 await context.addCookies([{name:'_ga',value:'test',url:base},{name:'_ga_TEST',value:'test',url:base},{name:'essential',value:'keep',url:base}]);
 await p.locator('#sb-cookie-settings').click();await p.locator('#sb-cookie-reject').click();
 await expect.poll(()=>q.evaluate(()=>window['ga-disable-G-7NTRFKBWXD'])).toBe(true);
 await expect.poll(async()=> (await context.cookies()).filter(c=>/^_ga(?:_|$)/.test(c.name)).length).toBe(0);
 expect((await context.cookies()).some(c=>c.name==='essential')).toBe(true);
 await p.reload({waitUntil:'domcontentloaded'});await expect(p.locator('#sb-cookie')).toBeHidden();
 expect(requests.filter(x=>x.includes('/gtag/js')).length).toBe(2);
 await context.close();
});
}
