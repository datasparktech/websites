do $$
declare c uuid; sr uuid; ss uuid; sp uuid; r uuid; t uuid; cid uuid; pid uuid; x jsonb; y jsonb; z jsonb; i int; j int;
  allday jsonb := '{"mon":[["00:00","23:59"]],"tue":[["00:00","23:59"]],"wed":[["00:00","23:59"]],"thu":[["00:00","23:59"]],"fri":[["00:00","23:59"]],"sat":[["00:00","23:59"]],"sun":[["00:00","23:59"]]}';
  spice jsonb := '[{"name":"Spice level","required":true,"max":1,"choices":[{"name":"Mild","price_cents":0},{"name":"Medium","price_cents":0},{"name":"Hot","price_cents":0},{"name":"Indian hot","price_cents":0}]}]';
  protein jsonb := '[{"name":"Protein","required":true,"max":1,"choices":[{"name":"Paneer","price_cents":0},{"name":"Chicken","price_cents":0},{"name":"Lamb","price_cents":300},{"name":"Shrimp","price_cents":400}]}]';
  sides jsonb := '[{"name":"Add a side","required":false,"max":3,"choices":[{"name":"Garlic naan","price_cents":350},{"name":"Basmati rice","price_cents":300},{"name":"Raita","price_cents":250}]}]';
  menu jsonb; prods jsonb;
begin
  insert into public.clients (business_name, email, status, notes) values ('DataSpark Demos (internal)', 'demos@datasparktech.com', 'active', 'Fictional demo businesses for sales demos. Do not bill.') returning id into c;
  insert into public.sites (client_id, name, status, notes) values (c, 'Demo: Spice Route Kitchen', 'preview', 'Demo at websites.datasparktech.com/demos/restaurant') returning id into sr;
  insert into public.sites (client_id, name, status, notes) values (c, 'Demo: Bloom Hair Studio', 'preview', 'Demo at websites.datasparktech.com/demos/salon') returning id into ss;
  insert into public.sites (client_id, name, status, notes) values (c, 'Demo: Lone Star Plumbing', 'preview', 'Demo at websites.datasparktech.com/demos/plumbing') returning id into sp;

  -- restaurant
  insert into public.ro_stores (client_id, site_id, name, public_key, accepting, settings) values (c, sr, 'Spice Route Kitchen', 'demo-spice-route-kitchen', true,
    jsonb_build_object('demo', true, 'timezone', 'America/Chicago', 'hours', allday, 'types', '{"pickup":true,"delivery":true,"dinein":true,"catering":true}'::jsonb, 'prep_minutes', 20, 'schedule_days', 3,
      'delivery', '{"zips":[],"fee_cents":399,"min_cents":1500}'::jsonb, 'catering', '{"min_cents":15000,"lead_hours":24}'::jsonb, 'tax_rate', 8.25, 'tips_enabled', true, 'tips', '[15,18,20]'::jsonb, 'notify_emails', '[]'::jsonb,
      'phone', '(214) 555-0177', 'address', 'Dallas, TX', 'note', 'This is a demo restaurant. Order anything: no card is charged, and you can watch your order move through the kitchen.')) returning id into r;
  menu := jsonb_build_array(
    jsonb_build_object('n','Street food','d','Small plates to start or share','i', jsonb_build_array(
      jsonb_build_array('Samosa chaat','Crispy samosas, chickpeas, yogurt, tamarind and mint chutney.',899,'[]'::jsonb),
      jsonb_build_array('Pani puri (8)','Hollow crisps with spiced potato and tangy mint water.',799,'[]'::jsonb),
      jsonb_build_array('Chili paneer','Wok-tossed paneer, peppers and onions in a sticky chili glaze.',1099,spice),
      jsonb_build_array('Tandoori wings','Charred in the tandoor with yogurt and spices.',1199,spice))),
    jsonb_build_object('n','Curries','d','Served with basmati rice','i', jsonb_build_array(
      jsonb_build_array('Butter masala','Creamy tomato and butter sauce.',1599,protein||spice||sides),
      jsonb_build_array('Tikka masala','Smoky, rich and our most-ordered dish.',1649,protein||spice||sides),
      jsonb_build_array('Saag','Slow-cooked spinach with garlic and ginger.',1499,protein||spice||sides),
      jsonb_build_array('Chana masala (vegan)','Chickpeas in an onion-tomato gravy.',1299,spice||sides),
      jsonb_build_array('Dal makhani','Black lentils simmered overnight.',1299,sides))),
    jsonb_build_object('n','From the tandoor','d',null,'i', jsonb_build_array(
      jsonb_build_array('Tandoori chicken (half)','Bone-in, marinated 24 hours.',1699,sides),
      jsonb_build_array('Seekh kebab','Spiced lamb kebabs with mint chutney.',1799,sides),
      jsonb_build_array('Garlic naan','Fresh from the clay oven.',399,'[]'::jsonb),
      jsonb_build_array('Cheese naan','Stuffed with mozzarella and herbs.',499,'[]'::jsonb))),
    jsonb_build_object('n','Drinks & desserts','d',null,'i', jsonb_build_array(
      jsonb_build_array('Mango lassi','Mango, yogurt and cardamom.',549,'[]'::jsonb),
      jsonb_build_array('Masala chai','Brewed with whole spices.',399,'[]'::jsonb),
      jsonb_build_array('Gulab jamun (3)','Warm milk dumplings in rose syrup.',599,'[]'::jsonb),
      jsonb_build_array('Pistachio kulfi','Traditional Indian ice cream.',649,'[]'::jsonb))));
  i := 0;
  for x in select * from jsonb_array_elements(menu) loop
    insert into public.ro_categories (store_id, client_id, name, description, sort) values (r, c, x->>'n', x->>'d', i * 10) returning id into cid;
    j := 0;
    for y in select * from jsonb_array_elements(x->'i') loop
      insert into public.ro_items (store_id, client_id, category_id, name, description, price_cents, options, sort) values (r, c, cid, y->>0, y->>1, (y->>2)::int, y->3, j * 10);
      j := j + 1;
    end loop;
    i := i + 1;
  end loop;
  insert into public.ro_promos (store_id, client_id, code, kind, value) values (r, c, 'WELCOME10', 'percent', 10);

  -- salon shop
  insert into public.st_stores (client_id, site_id, name, public_key, accepting, settings) values (c, ss, 'Bloom Hair Studio', 'demo-bloom-hair-studio', true,
    jsonb_build_object('demo', true, 'shipping', '{"enabled":true,"flat_cents":599,"free_over_cents":5000,"tiers":[]}'::jsonb,
      'pickup', '{"enabled":true,"address":"Bloom Hair Studio, Uptown Dallas","instructions":"Pick up at the front desk, Tue-Sat."}'::jsonb, 'local_delivery', '{"enabled":false}'::jsonb,
      'tax_rate', 8.25, 'low_stock', 3, 'return_days', 30, 'return_policy', 'Unopened products can be returned within 30 days.', 'phone', '(214) 555-0142', 'email', 'hello@example.com',
      'note', 'This is a demo shop. Buy anything: no card is charged, and you can watch your order ship.')) returning id into t;
  -- [category, name, description, price, compare_at, option_names, variants[[title, options, price, stock]], color1, color2, emoji, featured, digital]
  prods := '[
    ["Hair care","Color-safe shampoo","Sulfate-free shampoo that keeps color bright. Gentle enough for every day.",2400,null,["Size"],[["8 oz",{"Size":"8 oz"},null,14],["16 oz",{"Size":"16 oz"},3800,6]],"#f9a8d4","#a855f7","🧴",true,false],
    ["Hair care","Repair conditioner","Rich conditioner for dry or color-treated hair.",2600,null,["Size"],[["8 oz",{"Size":"8 oz"},null,9],["16 oz",{"Size":"16 oz"},4000,2]],"#c4b5fd","#6366f1","🫧",false,false],
    ["Styling","Texture spray","Light hold and soft texture for lived-in waves.",2200,2800,[],[["Default",{},null,20]],"#fde68a","#f97316","✨",true,false],
    ["Styling","Smoothing cream","Tames frizz and adds shine without weighing hair down.",2400,null,[],[["Default",{},null,4]],"#a7f3d0","#0d9488","💧",false,false],
    ["Tools","Round brush","Boar and nylon bristles for a smooth, bouncy blowout.",3200,null,["Size","Color"],[["Small / Rose",{"Size":"Small","Color":"Rose"},null,5],["Small / Black",{"Size":"Small","Color":"Black"},null,0],["Large / Rose",{"Size":"Large","Color":"Rose"},3600,7],["Large / Black",{"Size":"Large","Color":"Black"},3600,3]],"#fbcfe8","#be185d","🪮",false,false],
    ["Tools","Silk scrunchie set","Set of 3 silk scrunchies that will not crease or snag.",1800,null,["Color"],[["Blush",{"Color":"Blush"},null,12],["Neutrals",{"Color":"Neutrals"},null,8]],"#fecdd3","#fb7185","🎀",false,false],
    ["Gifts","Bloom gift card","Use it for any service or product. Sent by email.",5000,null,["Amount"],[["$25",{"Amount":"$25"},2500,0],["$50",{"Amount":"$50"},5000,0],["$100",{"Amount":"$100"},10000,0]],"#7c3aed","#ec4899","🎁",true,true]
  ]';
  i := 0;
  for x in select * from jsonb_array_elements(prods) loop
    select id into cid from public.st_categories where store_id = t and name = x->>0;
    if cid is null then insert into public.st_categories (store_id, client_id, name, sort) values (t, c, x->>0, i * 10) returning id into cid; end if;
    insert into public.st_products (store_id, client_id, category_id, name, slug, description, images, price_cents, compare_at_cents, kind, option_names, track_stock, featured, sort)
    values (t, c, cid, x->>1, regexp_replace(lower(x->>1), '[^a-z0-9]+', '-', 'g'), x->>2,
      jsonb_build_array('data:image/svg+xml;base64,' || replace(encode(convert_to(format('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient></defs><rect width="600" height="600" fill="url(#g)"/><text x="300" y="290" font-size="190" text-anchor="middle" dominant-baseline="central">%s</text><text x="300" y="525" font-family="Helvetica,Arial,sans-serif" font-size="36" font-weight="700" fill="white" text-anchor="middle">%s</text></svg>', x->>7, x->>8, x->>9, x->>1), 'UTF8'), 'base64'), E'\n', '')),
      (x->>3)::int, nullif(x->>4, '')::int, case when (x->>11)::boolean then 'digital' else 'physical' end, x->5, not (x->>11)::boolean, (x->>10)::boolean, i * 10) returning id into pid;
    j := 0;
    for y in select * from jsonb_array_elements(x->6) loop
      insert into public.st_variants (product_id, store_id, client_id, title, options, price_cents, stock, sort, sku)
      values (pid, t, c, y->>0, y->1, nullif(y->>2, '')::int, (y->>3)::int, j, upper('BL-' || left(regexp_replace(x->>1, '[^A-Za-z]', '', 'g'), 6) || '-' || j));
      j := j + 1;
    end loop;
    i := i + 1;
    cid := null;
  end loop;
  insert into public.st_promos (store_id, client_id, code, kind, value) values (t, c, 'FREESHIP', 'free_shipping', 0);

  -- AI assistants on the three demo sites (alerts go to DataSpark: a demo visitor asking for a person is a hot lead)
  insert into public.site_assistants (id, site_id, client_id, enabled, name, greeting, color, allowed_domains, knowledge, faqs, lead_email, free_conversations, max_conversations, overage_cents, handoff, booking, order_lookup, tone) values
  ('ef7adc3f-3c26-4df6-815b-34a75ef5a12e', sr, c, true, 'Sparky', 'Hi! I''m Sparky, Spice Route Kitchen''s AI assistant (this is a demo). Ask me about the menu, catering, or where your order is.', '#9A3412', array['websites.datasparktech.com'],
   E'Business: Spice Route Kitchen (fictional demo restaurant)\nFresh Indian street food and family dinners in Dallas, TX. Small-batch curries, tandoori grills and street-food favorites, made fresh daily for dine-in, takeout, delivery and catering. Family owned, 11 years in Dallas. More than half the menu is vegetarian, with many vegan dishes.\nPhone: (214) 555-0177\nHours: Mon-Thu 11 AM-9 PM; Fri-Sat 11 AM-10 PM; Sun 12 PM-8 PM\nService area: Dallas, Irving, Richardson, Plano, Garland, Addison\nOnline ordering: on the Order online page (https://websites.datasparktech.com/demos/restaurant/order.html) for pickup, delivery ($3.99 fee, $15 minimum), dine-in from the table QR code, or catering (from $150, 24 hours notice). Code WELCOME10 gives 10% off.\nMenu: samosa chaat $8.99, pani puri $7.99, chili paneer $10.99, tandoori wings $11.99, butter masala $15.99, tikka masala $16.49 (paneer or chicken; lamb +$3, shrimp +$4), saag $14.99, chana masala (vegan) $12.99, dal makhani $12.99, tandoori chicken (half) $16.99, seekh kebab $17.99, garlic naan $3.99, cheese naan $4.99, mango lassi $5.49, masala chai $3.99, gulab jamun $5.99, pistachio kulfi $6.49. Spice levels mild to Indian hot.\nWeekly meal plans from $60/week.\nThis is a demo: orders are not cooked and no cards are charged.',
   '[{"q":"Do you have vegetarian options?","a":"Yes, more than half our menu is vegetarian, with many vegan dishes like chana masala."},{"q":"Do you cater?","a":"Yes, from office lunches to weddings. Catering orders start at $150 and need 24 hours notice. You can order catering online or ask for a quote."}]',
   'connect@datasparktech.com', 300, 1500, null, '{"enabled":true,"emails":["connect@datasparktech.com"]}', '{"mode":"off"}', true, 'Warm, upbeat and concise'),
  ('fa428ed8-eaae-4f7d-b772-2ab00b59a448', ss, c, true, 'Sparky', 'Hi! I''m Sparky, Bloom Hair Studio''s AI assistant (this is a demo). I can book your appointment, help with products, or check an order.', '#be185d', array['websites.datasparktech.com'],
   E'Business: Bloom Hair Studio (fictional demo salon)\nModern cuts, color and styling in Uptown Dallas. Appointment-first, color specialists, bridal parties, gift cards.\nPhone: (214) 555-0142\nHours: Tue-Fri 10 AM-7 PM; Sat 9 AM-5 PM; closed Sun-Mon\nServices: haircut & style from $55; color & highlights (balayage, all-over color) from $120; blowout from $45; bridal & events by quote.\nShop: products and gift cards are sold on the Shop page (https://websites.datasparktech.com/demos/salon/shop.html): color-safe shampoo $24, repair conditioner $26, texture spray $22, smoothing cream $24, round brush $32, silk scrunchie set $18, gift cards $25-$100. Shipping $5.99, free over $50, or free pickup at the studio. Code FREESHIP gives free shipping. Unopened products can be returned within 30 days.\nThis is a demo: no real appointments or orders, and no cards are charged.',
   '[{"q":"Do you take walk-ins?","a":"We are appointment-first, but call us and we will fit you in when we can. You can also book right here in the chat."}]',
   'connect@datasparktech.com', 300, 1500, null, '{"enabled":true,"emails":["connect@datasparktech.com"]}',
   '{"mode":"calendar","minutes":60,"days":{"tue":[["10:00","19:00"]],"wed":[["10:00","19:00"]],"thu":[["10:00","19:00"]],"fri":[["10:00","19:00"]],"sat":[["09:00","17:00"]]},"lead_hours":2,"max_days":14,"timezone":"America/Chicago","services":["Haircut & style","Color & highlights","Blowout","Bridal consultation"],"auto_confirm":true,"per_slot":2}', true, 'Warm, upbeat and concise'),
  ('64693407-268f-41dc-b17d-15bd4170358e', sp, c, true, 'Sparky', 'Hi! I''m Sparky, Lone Star Plumbing''s AI assistant (this is a demo). I can answer questions, book a visit, or help with an emergency.', '#1d4ed8', array['websites.datasparktech.com'],
   E'Business: Lone Star Plumbing Co. (fictional demo plumber)\nFast, honest plumbing for Dallas homes and businesses. Family owned, licensed and insured in Texas, free estimates, same-day service, upfront pricing, 11 years in Dallas.\nPhone: (214) 555-0100\nHours: Mon-Fri 7 AM-6 PM; Sat 8 AM-2 PM; Sunday emergency calls only\nService area: Dallas, Irving, Garland, Mesquite, Richardson, Plano, Carrollton, Grand Prairie\nServices: leak repair from $129; drain cleaning from $99; water heater repair and replacement (free estimate); fixture installation (faucets, toilets, disposals) from $149. Emergency service for burst pipes and major leaks: call (214) 555-0100.\nThis is a demo: no real jobs are booked.',
   '[{"q":"Do you offer free estimates?","a":"Yes. We give you a clear price before any work begins."},{"q":"Do you offer emergency service?","a":"Yes. Call (214) 555-0100 any time for emergencies like burst pipes or major leaks."}]',
   'connect@datasparktech.com', 300, 1500, null, '{"enabled":true,"emails":["connect@datasparktech.com"]}',
   '{"mode":"calendar","minutes":120,"days":{"mon":[["08:00","17:00"]],"tue":[["08:00","17:00"]],"wed":[["08:00","17:00"]],"thu":[["08:00","17:00"]],"fri":[["08:00","17:00"]],"sat":[["08:00","13:00"]]},"lead_hours":3,"max_days":14,"timezone":"America/Chicago","services":["Free estimate visit","Leak repair","Drain cleaning","Water heater service"],"auto_confirm":true,"per_slot":3}', true, 'Warm, upbeat and concise');
end $$;
