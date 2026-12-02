# Free custom website offer: 10 Dallas-Fort Worth small businesses (portfolio launch). Executed by build.py after growth.py.
FREE_CITIES = ['Dallas','Fort Worth','Arlington','Plano','Frisco','McKinney','Irving','Garland','Richardson','Carrollton','Denton','Allen','Princeton','Mesquite','Grand Prairie','Lewisville','Other DFW city']
FREE_FORM = lead_form('free-form', 'free',
  fld('Your name','name',req=True,auto='name') + fld('Business name','business',req=True,auto='organization') +
  fld('Email','email','email',req=True,auto='email') + fld('Phone','phone','tel',req=True,auto='tel') +
  fld('Type of business','industry',req=True,ph='e.g. Food truck, barber, handyman') + sel('City','city',FREE_CITIES,req=True) +
  fld('Current website or Facebook page','current_site',full=True,ph='Leave blank if you don&rsquo;t have one') +
  area('Tell us about your business','message',req=True,ph='What you do, who your customers are, and what you want the website to do for you.') +
  '<label class="agree full"><input type="checkbox" name="agree" value="yes" data-label="Agreed to offer terms" required><span>I understand the website is free, hosted free on a DataSpark address, and that a domain and hosting are optional paid extras. <em>*</em></span></label>',
  'Apply for a free website', 'Application received!', 'We review every application and reply within 2 business days. If you&rsquo;re picked, we&rsquo;ll book a short call to plan your site.', 'Free website application')

FREE_BODY = f'''<section class="dark page-hero free-hero">
  <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="gridlines" aria-hidden="true"></div>
  <div class="wrap">
    <span class="secure reveal">Dallas&ndash;Fort Worth &middot; 10 businesses only</span>
    <h1 class="split-words">A custom website for your business, <span class="grad-text">free.</span></h1>
    <p class="lead reveal" style="--d:.3s">We&rsquo;re building our local portfolio. Ten DFW small businesses get a fully custom website at no cost: no plan, no contract, no card. Want your own domain later? You pay only for the domain and low-cost hosting.</p>
    <div class="free-spots reveal" style="--d:.45s" aria-live="polite"><b id="free-left">10</b><span>of 10 spots left</span></div>
    <p class="reveal" style="--d:.55s;margin-top:22px"><a href="#apply" class="btn btn-primary">Apply now {ARROW}</a></p>
  </div>
</section>
<section class="sec">
  <div class="wrap">
    <div class="sec-head center"><h2>What you get, free</h2><p>The same work we do for paying clients.</p></div>
    <div class="grid-3" data-stagger>
      <div class="card reveal"><h3>Fully custom design</h3><p>Designed from scratch around your business, your photos and your customers. Up to 5 pages: home, services, about, gallery and contact.</p></div>
      <div class="card reveal"><h3>Written for you</h3><p>We write the text with you, so it sounds like your business and answers the questions customers ask before they call.</p></div>
      <div class="card reveal"><h3>Built to bring calls</h3><p>Click-to-call, a contact form that lands in your inbox, Google Maps, and pages that load fast on every phone.</p></div>
      <div class="card reveal"><h3>Free hosting, for good</h3><p>Your site lives at <b>websites.datasparktech.com/c/your-business</b> with free SSL. No monthly fee, no time limit.</p></div>
      <div class="card reveal"><h3>Local SEO basics</h3><p>Page titles, Google-friendly structure and your business details set up so people nearby can find you.</p></div>
      <div class="card reveal"><h3>Changes before launch</h3><p>You see a preview first. Tell us what to change, and we&rsquo;ll revise it until you&rsquo;re happy to go live.</p></div>
    </div>
  </div>
</section>
<section class="sec tint">
  <div class="wrap">
    <div class="sec-head center"><h2>How it works</h2></div>
    <ol class="free-steps" data-stagger>
      <li class="reveal"><b>Apply</b><span>Fill in the short form below. It takes two minutes.</span></li>
      <li class="reveal"><b>Quick call</b><span>If you&rsquo;re picked, we book a 15-minute call to learn about your business and collect photos.</span></li>
      <li class="reveal"><b>Preview</b><span>We design your site and send a private preview, usually within a week.</span></li>
      <li class="reveal"><b>Go live</b><span>Approve it and it goes live on your free DataSpark address. Move to your own domain whenever you like.</span></li>
    </ol>
  </div>
</section>
<section class="sec">
  <div class="wrap narrow">
    <div class="sec-head center"><h2>Want your own domain later?</h2><p>Completely optional. When you&rsquo;re ready, we move your site to a domain like <b>yourbusiness.com</b>.</p></div>
    <table class="table free-costs"><tbody>
      <tr><td>Your website (design, build, free hosting on our address)</td><td><b>Free</b></td></tr>
      <tr><td>Your own domain, e.g. .com</td><td>$17.99/year</td></tr>
      <tr><td>Hosting on your own domain (Starter)</td><td>$5/month</td></tr>
      <tr><td>Moving your site to your domain</td><td><b>Free</b></td></tr>
    </tbody></table>
    <p class="muted center" style="margin-top:14px">Other domain endings start lower. See all prices on our <a href="https://domain.datasparktech.com/#prices">domain store</a>.</p>
  </div>
</section>
<section class="sec tint" id="apply">
  <div class="wrap narrow">
    <div class="sec-head center"><h2>Apply for one of the 10 spots</h2><p>Open to small businesses in the Dallas&ndash;Fort Worth area. We pick a mix of businesses we can help most and reply to everyone within 2 business days.</p></div>
    <div class="free-full card" hidden><h3>All 10 spots are taken.</h3><p>Thank you for your interest! You can still <a href="preview.html">get a free preview</a> or see our <a href="pricing.html">pricing</a>.</p></div>
    {FREE_FORM}
  </div>
</section>
<section class="sec">
  <div class="wrap narrow">
    <div class="sec-head center"><h2>Questions</h2></div>
    {faq([
      ('Is it really free?', 'Yes. Design, build and hosting on our address cost nothing, and we never ask for a card. The only things you&rsquo;d ever pay for are optional: your own domain and hosting on it.'),
      ('Why are you doing this?', 'We&rsquo;re a Dallas&ndash;Fort Worth web studio growing our local portfolio. In return we ask to show your site in our portfolio and keep a small &ldquo;Website by DataSpark&rdquo; credit in the footer.'),
      ('How long does the free hosting last?', 'There&rsquo;s no time limit. Your site stays live at websites.datasparktech.com/c/your-business for as long as you want it.'),
      ('Who owns the content?', 'Your text, photos, logo and business details are yours. If you ever leave, we&rsquo;ll send you a copy of your content.'),
      ('Can I make changes after launch?', 'Small text and photo updates are welcome: just email us. Bigger additions like new pages or online booking can be quoted separately, or covered by our Care plan.'),
      ('What kinds of businesses can apply?', 'Any small local business in the DFW area: trades, shops, restaurants, salons, studios, offices and home-based businesses. We can&rsquo;t take businesses that sell adult content, weapons, or anything illegal.'),
      ('What happens after the 10 spots are gone?', 'The offer closes. You can still get a free preview of a site and our regular prices apply.'),
    ])}
  </div>
</section>
<script>(function(){{fetch("{SUPA_URL}/functions/v1/intake",{{method:"POST",headers:{{"Content-Type":"application/json"}},body:JSON.stringify({{action:"free_spots"}})}}).then(function(r){{return r.json()}}).then(function(j){{if(typeof j.left!=="number")return;document.getElementById("free-left").textContent=j.left;if(j.left<=0){{document.getElementById("free-form").hidden=true;document.querySelector(".free-full").hidden=false;}}}}).catch(function(){{}});}})();</script>'''
PAGES['free-website.html'] = ('Free Custom Website for DFW Small Businesses | DataSpark Tech', 'Ten Dallas-Fort Worth small businesses get a fully custom website free, with free hosting on our address. No plan, no contract. Pay only if you want your own domain.', FREE_BODY)
