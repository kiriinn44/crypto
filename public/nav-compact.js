document.addEventListener('DOMContentLoaded',()=>{
  const ham=document.getElementById('btnHam');
  const menu=document.getElementById('mobileMenu');
  if(!ham||!menu) return;
  ham.onclick=e=>{e.stopPropagation();menu.classList.toggle('open')};
  document.addEventListener('click',e=>{if(!menu.contains(e.target)&&!ham.contains(e.target)) menu.classList.remove('open')});
  document.addEventListener('keydown',e=>{if(e.key==='Escape') menu.classList.remove('open');if(e.key.toLowerCase()==='h'&&!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)) location.href='/'});
  const p=location.pathname;
  menu.querySelectorAll('a').forEach(a=>{const h=a.getAttribute('href');if((h==='/'&&(p==='/'||p==='/index.html'))||p===h) a.classList.add('active')});
});
