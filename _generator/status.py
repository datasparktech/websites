# Public status page for DataSpark's own services. Data comes from intake {action:"status"}, filled by uptime-check every 30 minutes.
STATUS_BODY = f'''<section class="dark page-hero status-hero"><div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="gridlines" aria-hidden="true"></div>
  <div class="wrap narrow">
    <h1>Service status</h1>
    <div class="st-overall" id="st-overall" aria-live="polite"><span class="st-dot"></span><b>Checking our services...</b></div>
    <p class="muted" id="st-checked"></p>
  </div>
</section>
<section style="padding-top:0">
  <div class="wrap narrow">
    <div id="st-list" class="st-list"></div>
    <p class="small muted st-legend"><span><i class="st-k ok"></i>Up all day</span><span><i class="st-k part"></i>Some failed checks</span><span><i class="st-k bad"></i>Mostly down</span><span><i class="st-k none"></i>No data yet</span></p>
    <h2 style="margin-top:48px">Recent incidents</h2>
    <div id="st-inc"><p class="muted">No incidents reported in the last 30 days.</p></div>
    <p style="margin-top:40px">Having trouble that isn&rsquo;t shown here? <a href="https://domain.datasparktech.com/contact.html?topic=down">Send a ticket</a> and choose &ldquo;Site is down&rdquo;. Outages are handled the same day; other questions get a reply within 1 business day (Monday to Friday, 9am to 5pm Central).</p>
  </div>
</section>
<script>(function(){{
var E=function(t){{return String(t==null?"":t).replace(/[&<>"]/g,function(c){{return {{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}}[c]}})}};
fetch("{SUPA_URL}/functions/v1/intake",{{method:"POST",headers:{{"Content-Type":"application/json"}},body:JSON.stringify({{action:"status"}})}}).then(function(r){{return r.json()}}).then(function(j){{
  var order=["Main website","Websites","Domains","Client portal","Forms and checkout API"],svc={{}};
  (j.services||[]).forEach(function(s){{svc[s.service]=s}});
  var byDay={{}};(j.days||[]).forEach(function(d){{(byDay[d.service]=byDay[d.service]||{{}})[d.day]=d}});
  var days=[];for(var i=89;i>=0;i--){{days.push(new Date(Date.now()-i*864e5).toISOString().slice(0,10))}}
  var down=0,html="",last=null;
  order.forEach(function(n){{
    var s=svc[n];if(!s)return;if(!s.ok)down++;if(!last||s.checked_at>last)last=s.checked_at;
    var tc=0,to=0,bars=days.map(function(d){{var x=(byDay[n]||{{}})[d];if(!x)return '<i class="none" title="'+d+': no data"></i>';tc+=x.checks;to+=x.ok;var r=x.ok/x.checks;return '<i class="'+(r>=.999?"ok":r>=.5?"part":"bad")+'" title="'+d+': '+(r*100).toFixed(1)+'% up"></i>'}}).join("");
    html+='<div class="st-row"><div class="st-head"><b>'+E(n)+'</b><span class="'+(s.ok?"st-up":"st-down")+'">'+(s.ok?"Operational":"Down")+'</span></div><div class="st-bars">'+bars+'</div><div class="st-foot small muted"><span>90 days ago</span><span>'+(tc?(to/tc*100).toFixed(2)+"% uptime":"")+'</span><span>Today</span></div></div>'}});
  document.getElementById("st-list").innerHTML=html||'<p class="muted">Status checks are starting. Check back in a few minutes.</p>';
  var o=document.getElementById("st-overall");o.className="st-overall "+(down?"is-down":"is-up");o.querySelector("b").textContent=down?(down+" service"+(down>1?"s are":" is")+" having problems"):"All systems operational";
  if(last)document.getElementById("st-checked").textContent="Last checked "+new Date(last).toLocaleString()+". Checks run every 30 minutes.";
  if((j.incidents||[]).length)document.getElementById("st-inc").innerHTML=j.incidents.map(function(x){{return '<div class="st-incident"><b>'+E(x.title)+'</b> <span class="small muted">'+new Date(x.started_at).toLocaleString()+(x.resolved_at?" &ndash; resolved "+new Date(x.resolved_at).toLocaleString():" &ndash; ongoing")+'</span><p>'+E(x.body)+'</p></div>'}}).join("");
}}).catch(function(){{document.getElementById("st-overall").querySelector("b").textContent="Couldn't load status right now. Please try again shortly."}});
}})();</script>'''
PAGES['status.html'] = ('Service Status | DataSpark Tech', 'Live status and 90-day uptime for DataSpark websites, domains, client portal and checkout.', STATUS_BODY)
