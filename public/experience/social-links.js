(() => {
  const channels = [
    {name:'LinkedIn', detail:'Company page', url:'https://www.linkedin.com/company/144234492/', mark:'in', color:'#0a66c2'},
    {name:'Facebook', detail:'Page', url:'https://www.facebook.com/1412396461963652', mark:'f', color:'#1877f2'},
    {name:'Instagram', detail:'Business profile', url:'https://www.instagram.com/scholarbridgeresearch12026/', mark:'◎', color:'#b22a78'},
    {name:'TikTok', detail:'Research profile', url:'https://www.tiktok.com/@scholarbridgeresearch', mark:'♪', color:'#12202a'},
    {name:'X', detail:'Business profile', url:'https://x.com/scholarbrii8b6', mark:'𝕏', color:'#12202a'},
    {name:'Telegram', detail:'Research channel', url:'https://t.me/ScholarBridgeResearchUAE', mark:'➤', color:'#168cc4'}
  ];
  function make() {
    const section=document.createElement('section');
    section.className='sb-social-section';section.id='sb-social-links';section.setAttribute('aria-labelledby','sb-social-title');
    section.innerHTML='<div class="sb-social-inner"><div class="sb-social-intro"><p>CONNECT WITH SCHOLARBRIDGE</p><h2 id="sb-social-title">Follow our research updates.</h2><span>Research insights, academic resources and consultancy updates.</span><a class="sb-social-email" href="mailto:info@scholarbridgeconsulting.com">info@scholarbridgeconsulting.com</a></div><div class="sb-social-grid"></div></div>';
    const grid=section.querySelector('.sb-social-grid');
    for(const c of channels){
      const a=document.createElement('a');a.href=c.url;a.target='_blank';a.rel='noopener noreferrer';a.className='sb-social-link';a.setAttribute('aria-label',c.name+' — '+c.detail+' (opens in a new tab)');
      const icon=document.createElement('span');icon.className='sb-social-mark';icon.textContent=c.mark;icon.style.backgroundColor=c.color;icon.setAttribute('aria-hidden','true');
      const copy=document.createElement('span');copy.className='sb-social-copy';
      const label=document.createElement('strong');label.textContent=c.name;
      const detail=document.createElement('small');detail.textContent=c.detail;
      copy.append(label,detail);a.append(icon,copy);grid.append(a);
    }
    return section;
  }
  function mount(){
    const footer=document.querySelector('footer');
    if(!footer||document.getElementById('sb-social-links'))return;
    footer.before(make());
  }
  const root=document.getElementById('react-root');
  if(root)new MutationObserver(mount).observe(root,{childList:true,subtree:true});
  mount();
})();
