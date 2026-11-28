(function(){var RM=matchMedia('(prefers-reduced-motion: reduce)').matches;var S=document.documentElement.className;
var h=document.querySelector('.hero');if(h&&!RM){h.addEventListener('pointermove',function(e){var r=h.getBoundingClientRect();h.style.setProperty('--mx',(e.clientX-r.left)+'px');h.style.setProperty('--my',(e.clientY-r.top)+'px');});}
document.querySelectorAll('.svc-item').forEach(function(c){c.addEventListener('pointermove',function(e){var r=c.getBoundingClientRect();c.style.setProperty('--x',(e.clientX-r.left)+'px');c.style.setProperty('--y',(e.clientY-r.top)+'px');});});


// count up the proof numbers once
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;io.unobserve(e.target);var el=e.target,to=+el.getAttribute('data-count'),t0=null;if(RM||!to)return;function st(t){t0=t0||t;var k=Math.min(1,(t-t0)/1200);el.textContent=Math.round(to*(1-Math.pow(1-k,3)));if(k<1)requestAnimationFrame(st);}requestAnimationFrame(st);});},{threshold:.6});document.querySelectorAll('[data-count]').forEach(function(n){io.observe(n);});}
})();