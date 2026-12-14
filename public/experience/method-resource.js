(() => {
 const template=document.getElementById('paper-anatomy-template');
 if(!template)return;
 const attach=()=>{
   const main=document.querySelector('main#main')||document.querySelector('main');
   if(!main||main.querySelector('#paper-anatomy'))return;
   const section=template.content.cloneNode(true);
   const first=main.querySelector('section');
   if(first)first.after(section);else main.prepend(section);
   if(location.hash==='#paper-anatomy') requestAnimationFrame(()=>document.getElementById('paper-anatomy')?.scrollIntoView());
 };
 const root=document.getElementById('react-root');
 if(root)new MutationObserver(attach).observe(root,{childList:true,subtree:true});
 attach();
})();
