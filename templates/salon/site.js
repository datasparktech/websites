(function(){var RM=matchMedia('(prefers-reduced-motion: reduce)').matches;var S=document.documentElement.className;


var ps=[].slice.call(document.querySelectorAll('[data-parallax]')),tk=false;function px(){tk=false;ps.forEach(function(p){var r=p.getBoundingClientRect(),c=(r.top+r.height/2-innerHeight/2)/innerHeight;p.style.transform='translateY('+(c*-30)+'px)';});}
if(!RM&&ps.length){addEventListener('scroll',function(){if(!tk){tk=true;requestAnimationFrame(px);}},{passive:true});px();}
var hb=document.querySelector('.hero-bg .hero-img'),tb=false;function hp(){tb=false;if(hb)hb.style.transform='translateY('+(window.scrollY*0.25)+'px)';}
if(!RM&&hb){addEventListener('scroll',function(){if(!tb){tb=true;requestAnimationFrame(hp);}},{passive:true});}
// count up the proof numbers once
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;io.unobserve(e.target);var el=e.target,to=+el.getAttribute('data-count'),t0=null;if(RM||!to)return;function st(t){t0=t0||t;var k=Math.min(1,(t-t0)/1200);el.textContent=Math.round(to*(1-Math.pow(1-k,3)));if(k<1)requestAnimationFrame(st);}requestAnimationFrame(st);});},{threshold:.6});document.querySelectorAll('[data-count]').forEach(function(n){io.observe(n);});}

if(!RM){var D=document.documentElement;D.classList.add('js-rich');
[['main .band h2','up'],['main .band .lead','up'],['.svc-item','zoom'],['.about img','left'],['.gallery figure','zoom'],['main details','up'],['.reviews blockquote, .reviews li','up'],['.areas li','up'],['.hours li','up'],['.contact form','up'],['.page-hero h1','up'],['.page-hero p','up']].forEach(function(p){document.querySelectorAll(p[0]).forEach(function(el,i){if(el.closest('.hero')||el.hasAttribute('data-parallax'))return;el.setAttribute('data-rv',p[1]);el.style.setProperty('--d',(Math.min(i,6)*0.08)+'s');});});
var ro=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');ro.unobserve(e.target);}});},{threshold:.12,rootMargin:'0px 0px -6% 0px'});
document.querySelectorAll('[data-rv]').forEach(function(el){ro.observe(el);});
if(matchMedia('(hover: hover)').matches){document.querySelectorAll(".gallery figure").forEach(function(c){c.classList.add('tilt');var g=document.createElement('span');g.className='glare';c.appendChild(g);
c.addEventListener('pointermove',function(e){var r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;c.style.transform='perspective(900px) rotateX('+((.5-y)*10)+'deg) rotateY('+((x-.5)*12)+'deg) translateZ(8px)';c.style.setProperty('--gx',x*100+'%');c.style.setProperty('--gy',y*100+'%');});
c.addEventListener('pointerleave',function(){c.style.transform='';});});
var hm=document.querySelector(".hero .hero-media, .hero .arch, .hero .frame, .hero .statement"),hs=document.querySelector('.hero');if(hm&&hs){hm.classList.add('hero-3d');hs.addEventListener('pointermove',function(e){var r=hs.getBoundingClientRect();hm.style.setProperty('--ry',(((e.clientX-r.left)/r.width-.5)*14-6)+'deg');hm.style.setProperty('--rx',((.5-(e.clientY-r.top)/r.height)*10+3)+'deg');});hs.addEventListener('pointerleave',function(){hm.style.removeProperty('--ry');hm.style.removeProperty('--rx');});}}
var bar=document.createElement('div');bar.className='scroll-bar';document.body.appendChild(bar);var tq=false;function sp(){tq=false;var p=D.scrollTop/((D.scrollHeight-D.clientHeight)||1);bar.style.setProperty('--p',p);}addEventListener('scroll',function(){if(!tq){tq=true;requestAnimationFrame(sp);}},{passive:true});}

})();