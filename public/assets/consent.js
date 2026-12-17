if (!window.__sbConsentInitialized) {
window.__sbConsentInitialized = true;
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
(function(){
  var key='sb-consent-v1', loaded=false, choice=null;
  try {choice=localStorage.getItem(key);} catch(e) {}
  function clearAnalyticsCookies(){
    var paths=['/'], parts=location.pathname.split('/').filter(Boolean);
    for(var i=1;i<=parts.length;i++){var p='/'+parts.slice(0,i).join('/');paths.push(p,p+'/');}
    var domains=[''];var labels=location.hostname.split('.');for(var j=0;j<labels.length-1;j++)domains.push('; domain='+labels.slice(j).join('.'));
    document.cookie.split(';').forEach(function(c){var name=c.split('=')[0].trim();if(/^_ga(?:_|$)/.test(name))paths.forEach(function(p){domains.forEach(function(d){document.cookie=name+'=; Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path='+p+d;});});});
  }
  function apply(value){
    window['ga-disable-G-7NTRFKBWXD']=value!=='accept';
    if(value!=='accept')clearAnalyticsCookies();
    gtag('consent','update',{analytics_storage:value==='accept'?'granted':'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    if(value==='accept'&&!loaded){
      loaded=true;
      gtag('js',new Date());
      gtag('config','G-7NTRFKBWXD',{allow_google_signals:false,allow_ad_personalization_signals:false});
      var tag=document.createElement('script');tag.async=true;tag.src='https://www.googletagmanager.com/gtag/js?id=G-7NTRFKBWXD';document.head.appendChild(tag);
    }
  }
  apply(choice);
  window.addEventListener('storage',function(event){
    if(event.storageArea!==localStorage || (event.key!==key && event.key!==null))return;
    var next=event.newValue==='accept'?'accept':event.newValue==='reject'?'reject':null;
    if(next===choice)return;
    choice=next;apply(choice);
    var banner=document.getElementById('sb-cookie'),options=document.getElementById('sb-cookie-options'),check=document.getElementById('sb-cookie-analytics');
    if(banner)banner.hidden=choice!==null;
    if(options)options.hidden=true;
    if(check)check.checked=choice==='accept';
    if(choice!=='accept'&&loaded)location.reload();
  });
  document.addEventListener('DOMContentLoaded',function(){
    if(!document.getElementById('sb-cookie'))document.body.insertAdjacentHTML('beforeend',"<section id=\"sb-cookie\" aria-label=\"Cookie preferences\" hidden>\n<strong>Your privacy choices</strong>\n<p>We use optional Google Analytics cookies to understand how visitors use our website. You can accept or reject analytics, or change your preferences at any time. Advertising tracking is disabled. <a href=\"/privacy.html\">Privacy policy</a>.</p>\n<button type=\"button\" id=\"sb-cookie-accept\">Accept analytics</button><button type=\"button\" id=\"sb-cookie-reject\">Reject optional cookies</button><button type=\"button\" id=\"sb-cookie-preferences\">Preferences</button>\n<div id=\"sb-cookie-options\" hidden><p>Essential storage: used to remember your privacy choice.</p><label><input type=\"checkbox\" id=\"sb-cookie-analytics\"> Allow analytics cookies</label><button type=\"button\" id=\"sb-cookie-save\">Save preferences</button></div>\n</section>");
    if(!document.getElementById('sb-cookie-settings')){var settings=document.createElement('button');settings.type='button';settings.id='sb-cookie-settings';settings.textContent='Cookie preferences';document.body.appendChild(settings);}
    var banner=document.getElementById('sb-cookie'), options=document.getElementById('sb-cookie-options'), check=document.getElementById('sb-cookie-analytics');
    function save(value){
      choice=value;var persisted=false;try{localStorage.setItem(key,value);persisted=true;}catch(e){}
      apply(value);banner.hidden=true;options.hidden=true;
      if(value==='reject'&&loaded){
        clearAnalyticsCookies();
        if(persisted)location.reload();
      }
    }
    document.getElementById('sb-cookie-accept').onclick=function(){save('accept');};
    document.getElementById('sb-cookie-reject').onclick=function(){save('reject');};
    document.getElementById('sb-cookie-preferences').onclick=function(){check.checked=choice==='accept';options.hidden=false;check.focus();};
    document.getElementById('sb-cookie-save').onclick=function(){save(check.checked?'accept':'reject');};
    document.getElementById('sb-cookie-settings').onclick=function(){banner.hidden=false;check.checked=choice==='accept';options.hidden=false;check.focus();};
    if(choice!=='accept'&&choice!=='reject')banner.hidden=false;
  });
})();

}
