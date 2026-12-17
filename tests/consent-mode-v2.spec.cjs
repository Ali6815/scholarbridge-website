const {test,expect}=require('@playwright/test');
const base='http://127.0.0.1:8765', id='G-7NTRFKBWXD';
const denied={analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
const granted={...denied,analytics_storage:'granted'};
async function setup(browser){
 const context=await browser.newContext();const requests=[];
 await context.route(/https?:\/\//,async route=>{const u=new URL(route.request().url());if(u.origin===base)return route.continue();requests.push(u.href);return route.fulfill({status:200,contentType:'application/javascript',body:''});});
 const page=await context.newPage();return {context,page,requests};
}
const commands=p=>p.evaluate(()=>window.dataLayer.map(x=>Array.from(x)));
const tracking=r=>r.filter(x=>/google-analytics|googletagmanager|doubleclick|googleadservices|googlesyndication|\/g\/collect/.test(x));
test('four defaults and reject block all tracking',async({browser})=>{
 const {context,page,requests}=await setup(browser);
 await page.goto(base+'/index.html');await expect(page.locator('#sb-cookie')).toBeVisible();
 expect((await commands(page))[0]).toEqual(['consent','default',denied]);
 await page.locator('#sb-cookie-reject').click();await page.reload();await expect(page.locator('#sb-cookie')).toBeHidden();
 const c=await commands(page);expect(c.filter(x=>x[0]==='consent').every(x=>JSON.stringify(x[2])===JSON.stringify(denied))).toBe(true);
 expect(c.filter(x=>x[0]==='config')).toHaveLength(0);expect(tracking(requests)).toHaveLength(0);
 expect(await page.evaluate(()=>window['ga-disable-G-7NTRFKBWXD'])).toBe(true);await context.close();
});
test('accept orders four signals before GA4 configuration and tag request',async({browser})=>{
 const {context,page,requests}=await setup(browser);await page.goto(base+'/services.html');
 await page.locator('#sb-cookie-accept').click();await expect.poll(()=>tracking(requests).length).toBe(1);
 const c=await commands(page);expect(c[0]).toEqual(['consent','default',denied]);
 const u=c.findIndex(x=>x[0]==='consent'&&x[1]==='update'&&x[2].analytics_storage==='granted');
 const j=c.findIndex(x=>x[0]==='js'),k=c.findIndex(x=>x[0]==='config');
 expect(u).toBeGreaterThan(0);expect(j).toBeGreaterThan(u);expect(k).toBeGreaterThan(j);expect(c[u][2]).toEqual(granted);
 expect(c[k]).toEqual(['config',id,{allow_google_signals:false,allow_ad_personalization_signals:false}]);
 expect(tracking(requests)[0]).toBe('https://www.googletagmanager.com/gtag/js?id='+id);
 await page.locator('#sb-cookie-settings').click();await page.locator('#sb-cookie-accept').click();expect((await commands(page)).filter(x=>x[0]==='config')).toHaveLength(1);
 await context.close();
});
test('withdrawal restores all denied and prevents tag on next page',async({browser})=>{
 const {context,page,requests}=await setup(browser);await page.goto(base+'/contact.html');await page.locator('#sb-cookie-accept').click();await expect.poll(()=>tracking(requests).length).toBe(1);
 await page.locator('#sb-cookie-settings').click();await page.locator('#sb-cookie-reject').click();await page.goto(base+'/services.html');
 const c=await commands(page);expect(c[0]).toEqual(['consent','default',denied]);expect(c.filter(x=>x[0]==='consent').at(-1)[2]).toEqual(denied);
 expect(tracking(requests)).toHaveLength(1);expect(await page.evaluate(()=>window['ga-disable-G-7NTRFKBWXD'])).toBe(true);await context.close();
});
