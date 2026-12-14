// Fail closed: only canonical production HTTPS host and sitemap routes are indexable.
const host='scholarbridgeconsulting.com';
const routes=new Set('/ /about /article-analysis /article-methodology /article-reviews /book-consultation /confidentiality /contact /doctoral-mentoring /faq /insights /integrity /manuscript-editing /portfolio /poster-analytics /poster-coldchain /poster-logistics /poster-maritime /posters /privacy /questionnaire-development /research-methodology /services /statistical-analysis /systematic-literature-review /terms /team'.split(' '));
interface Context {request:Request; next():Promise<Response>}
declare const HTMLRewriter: new()=>{on(selector:string,handler:{element(e:{remove():void}):void}):{transform(r:Response):Response}};
export async function onRequest(c:Context):Promise<Response>{
 const u=new URL(c.request.url), prod=u.origin===`https://${host}`;
 const path=u.pathname.replace(/\.html$/,'').replace(/\/$/,'')||'/';
 if(u.pathname==='/robots.txt' && ['GET','HEAD'].includes(c.request.method)) return new Response(c.request.method==='HEAD'?null:prod?'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /thank-you\nDisallow: /__forms\nDisallow: /original-home\nDisallow: /sadapay\nSitemap: https://scholarbridgeconsulting.com/sitemap.xml\n':'User-agent: *\nDisallow: /\n',{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store',...(!prod?{'X-Robots-Tag':'noindex, nofollow'}:{})}});
 if(path==='/pricing' && ['GET','HEAD'].includes(c.request.method)) return new Response(null,{status:302,headers:{Location:'/services','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}});
 const r=await c.next();
 const indexable=prod&&routes.has(path)&&r.status===200&&(r.headers.get('Content-Type')||'').includes('text/html');
 if(indexable){const h=new Headers(r.headers);h.delete('X-Robots-Tag');const response=new Response(r.body,{status:r.status,headers:h});return new HTMLRewriter().on('meta[name="robots"]',{element(e){e.remove();}}).transform(response);}
 if(!prod||path==='/admin'||path.startsWith('/api/')||!routes.has(path)){const h=new Headers(r.headers);h.set('X-Robots-Tag','noindex, nofollow');return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h});}
 return r;
}
