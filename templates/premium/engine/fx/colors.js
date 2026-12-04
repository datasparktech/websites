// Painting: the color studio. Pick siding, trim and shutter colors on an illustrated house; the siding repaints
// with a wet-paint sweep and the picks carry into the quote form link.
const UI = "<div class=\"x-studio__inner\"><div class=\"x-studio__copy\">\n<div class=\"x-studio__tabs\" role=\"tablist\" aria-label=\"Part of the house\"><button type=\"button\" role=\"tab\" aria-selected=\"true\" data-part=\"body\">Siding</button><button type=\"button\" role=\"tab\" aria-selected=\"false\" data-part=\"trim\">Trim</button><button type=\"button\" role=\"tab\" aria-selected=\"false\" data-part=\"accent\">Shutters &amp; door</button></div>\n<div class=\"x-chips\" data-chips role=\"radiogroup\" aria-label=\"Color\"></div>\n<div class=\"x-studio__combos\"><span>Popular combinations</span><div data-combos></div></div>\n<div class=\"x-studio__pick\"><p data-pick-text></p><a class=\"p-btn p-btn--solid\" href=\"QUOTE\" data-use-colors>Use these colors in my quote</a></div>\n<p class=\"x-studio__note\">Screen colors are a guide. Final colors are chosen from physical samples.</p></div>\n<figure class=\"x-studio__stage\"><svg class=\"x-house\" viewBox=\"0 0 800 560\" role=\"img\" aria-labelledby=\"x-house-label\">\n        <title id=\"x-house-label\">Illustrated raised coastal home showing the selected colors</title>\n        <defs>\n          <linearGradient id=\"hs-sky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#cfe6ee\"/><stop offset=\"1\" stop-color=\"#eef5f3\"/></linearGradient>\n          <linearGradient id=\"hs-glass\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#a9cfdf\"/><stop offset=\".55\" stop-color=\"#6f9fb6\"/><stop offset=\"1\" stop-color=\"#4f7f96\"/></linearGradient>\n          <linearGradient id=\"hs-wet\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#fff\" stop-opacity=\"0\"/><stop offset=\".7\" stop-color=\"#fff\" stop-opacity=\".0\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\".55\"/></linearGradient>\n          <pattern id=\"hs-lap\" width=\"12\" height=\"11\" patternUnits=\"userSpaceOnUse\"><rect width=\"12\" height=\"11\" fill=\"none\"/><path d=\"M0 10.5H12\" stroke=\"#000\" stroke-opacity=\".13\" stroke-width=\"1.2\"/><path d=\"M0 9H12\" stroke=\"#fff\" stroke-opacity=\".18\" stroke-width=\"1\"/></pattern>\n          <g id=\"hs-siding\">\n            <rect x=\"150\" y=\"196\" width=\"500\" height=\"186\"/>\n            <polygon points=\"150,200 275,108 400,200\"/>\n            <polygon points=\"400,200 525,108 650,200\"/>\n          </g>\n          <clipPath id=\"hs-sweep\"><rect data-sweep x=\"140\" y=\"100\" width=\"0\" height=\"290\"/></clipPath>\n          <clipPath id=\"hs-siding-clip\"><use href=\"#hs-siding\"/></clipPath>\n        </defs>\n\n        <rect width=\"800\" height=\"560\" fill=\"url(#hs-sky)\"/>\n        <ellipse cx=\"400\" cy=\"520\" rx=\"430\" ry=\"46\" fill=\"#e7dcc4\"/>\n        <path d=\"M0 500 C140 486 260 494 400 498 C560 503 680 488 800 494 V560 H0Z\" fill=\"#dccfb2\"/>\n        <g class=\"x-house__grass\" fill=\"#8fa077\"><path d=\"M40 500 l6-26 4 26z\"/><path d=\"M52 500 l10-34 2 34z\"/><path d=\"M716 497 l8-30 3 30z\"/><path d=\"M730 497 l4-20 5 20z\"/><path d=\"M742 497 l9-26 1 26z\"/></g>\n\n        <!-- roof -->\n        <polygon points=\"128,206 672,206 640,166 160,166\" fill=\"#4a5258\"/>\n        <polygon points=\"138,204 275,96 412,204\" fill=\"#3f474d\"/>\n        <polygon points=\"388,204 525,96 662,204\" fill=\"#3f474d\"/>\n\n        <!-- siding: current color, then the new color sweeping in -->\n        <use href=\"#hs-siding\" class=\"x-house__body\" data-fill=\"body\"/>\n        <use href=\"#hs-siding\" class=\"x-house__body-next\" data-next clip-path=\"url(#hs-sweep)\"/>\n        <rect x=\"140\" y=\"100\" width=\"520\" height=\"290\" fill=\"url(#hs-lap)\" clip-path=\"url(#hs-siding-clip)\" pointer-events=\"none\"/>\n        <rect data-wet x=\"140\" y=\"100\" width=\"60\" height=\"290\" fill=\"url(#hs-wet)\" clip-path=\"url(#hs-siding-clip)\" opacity=\"0\" pointer-events=\"none\"/>\n\n        <!-- trim: fascia, corner boards, gable vents -->\n        <g data-fill=\"trim\" class=\"x-house__trim\">\n          <polygon points=\"140,204 275,96 410,204 400,204 275,110 150,204\"/>\n          <polygon points=\"390,204 525,96 660,204 650,204 525,110 400,204\"/>\n          <rect x=\"146\" y=\"196\" width=\"10\" height=\"188\"/><rect x=\"644\" y=\"196\" width=\"10\" height=\"188\"/><rect x=\"395\" y=\"196\" width=\"10\" height=\"188\"/>\n          <path d=\"M258 150 h34 l-17 -18z\"/><path d=\"M508 150 h34 l-17 -18z\"/>\n          <rect x=\"140\" y=\"380\" width=\"520\" height=\"14\"/>\n        </g>\n\n        <!-- windows -->\n        <g class=\"x-house__win\">\n          <rect x=\"186\" y=\"226\" width=\"50\" height=\"84\" fill=\"url(#hs-glass)\"/><rect x=\"300\" y=\"226\" width=\"50\" height=\"84\" fill=\"url(#hs-glass)\"/>\n          <rect x=\"506\" y=\"228\" width=\"32\" height=\"84\" fill=\"url(#hs-glass)\"/><rect x=\"542\" y=\"228\" width=\"32\" height=\"84\" fill=\"url(#hs-glass)\"/><rect x=\"578\" y=\"228\" width=\"32\" height=\"84\" fill=\"url(#hs-glass)\"/>\n          <rect x=\"434\" y=\"248\" width=\"32\" height=\"44\" fill=\"url(#hs-glass)\"/>\n          <path d=\"M190 232 l18 0 -14 28z M304 232 l18 0 -14 28z M509 233 l13 0 -10 22z M545 233 l13 0 -10 22z M581 233 l13 0 -10 22z\" fill=\"#fff\" opacity=\".35\"/>\n        </g>\n        <!-- shutters and door -->\n        <g data-fill=\"accent\" class=\"x-house__accent\">\n          <rect x=\"162\" y=\"222\" width=\"18\" height=\"92\" rx=\"1\"/><rect x=\"242\" y=\"222\" width=\"18\" height=\"92\" rx=\"1\"/>\n          <rect x=\"276\" y=\"222\" width=\"18\" height=\"92\" rx=\"1\"/><rect x=\"356\" y=\"222\" width=\"18\" height=\"92\" rx=\"1\"/>\n          <path d=\"M424 236h52v144h-52z M434 248v44h32v-44z\" fill-rule=\"evenodd\"/>\n        </g>\n        <g class=\"x-house__louver\" stroke=\"#000\" stroke-opacity=\".2\" stroke-width=\"1.5\" fill=\"none\">\n          <path d=\"M165 232h12M165 240h12M165 248h12M165 256h12M165 264h12M165 272h12M165 280h12M165 288h12M165 296h12M165 304h12M245 232h12M245 240h12M245 248h12M245 256h12M245 264h12M245 272h12M245 280h12M245 288h12M245 296h12M245 304h12M279 232h12M279 240h12M279 248h12M279 256h12M279 264h12M279 272h12M279 280h12M279 288h12M279 296h12M279 304h12M359 232h12M359 240h12M359 248h12M359 256h12M359 264h12M359 272h12M359 280h12M359 288h12M359 296h12M359 304h12\"/>\n          <path d=\"M432 302h36v30h-36z M432 340h36v30h-36z\" stroke-opacity=\".14\"/>\n        </g>\n        <circle cx=\"466\" cy=\"316\" r=\"3\" fill=\"#c9b27a\"/>\n        <g data-fill=\"trim\" class=\"x-house__trim\">\n          <path d=\"M182 222h58v92h-58z M186 226v84h50v-84z M209 226h4v84h-4z M186 266h50v4h-50z\" fill-rule=\"evenodd\"/>\n          <path d=\"M296 222h58v92h-58z M300 226v84h50v-84z M323 226h4v84h-4z M300 266h50v4h-50z\" fill-rule=\"evenodd\"/>\n          <path d=\"M418 230h64v150h-64z M424 236v144h52v-144z\" fill-rule=\"evenodd\"/>\n          <path d=\"M500 222h116v96h-116z M506 228v84h32v-84z M542 228v84h32v-84z M578 228v84h32v-84z\" fill-rule=\"evenodd\"/>\n          <rect x=\"176\" y=\"314\" width=\"70\" height=\"7\"/><rect x=\"290\" y=\"314\" width=\"70\" height=\"7\"/><rect x=\"494\" y=\"318\" width=\"128\" height=\"8\"/>\n        </g>\n\n        <!-- deck railing -->\n        <g data-fill=\"trim\" class=\"x-house__trim\">\n          <rect x=\"126\" y=\"342\" width=\"548\" height=\"7\"/>\n          <path d=\"M140 349h5v31h-5zM162 349h5v31h-5zM184 349h5v31h-5zM206 349h5v31h-5zM228 349h5v31h-5zM250 349h5v31h-5zM272 349h5v31h-5zM294 349h5v31h-5zM316 349h5v31h-5zM338 349h5v31h-5zM360 349h5v31h-5zM382 349h5v31h-5zM404 349h5v31h-5zM426 349h5v31h-5zM448 349h5v31h-5zM470 349h5v31h-5zM492 349h5v31h-5zM514 349h5v31h-5zM536 349h5v31h-5zM558 349h5v31h-5zM580 349h5v31h-5zM602 349h5v31h-5zM624 349h5v31h-5zM646 349h5v31h-5zM668 349h5v31h-5z\"/>\n          <!-- pilings -->\n          <rect x=\"160\" y=\"394\" width=\"16\" height=\"112\"/><rect x=\"290\" y=\"394\" width=\"16\" height=\"112\"/><rect x=\"420\" y=\"394\" width=\"16\" height=\"112\"/><rect x=\"550\" y=\"394\" width=\"16\" height=\"112\"/><rect x=\"630\" y=\"394\" width=\"16\" height=\"112\"/>\n        </g>\n        <!-- stairs -->\n        <g class=\"x-house__stairs\">\n          <path d=\"M674 346 L760 500\" stroke=\"#7b7266\" stroke-width=\"7\"/>\n          <path d=\"M660 346 L746 500\" stroke=\"#8a8174\" stroke-width=\"5\"/>\n          <path d=\"M668 362h14M676 378h14M685 394h14M694 410h14M703 426h14M712 442h14M721 458h14M730 474h14M739 490h14\" stroke=\"#9b9283\" stroke-width=\"5\"/>\n        </g>\n        <rect x=\"150\" y=\"394\" width=\"500\" height=\"6\" fill=\"#000\" opacity=\".08\"/>\n      </svg><figcaption>Illustration for trying colors.</figcaption></figure></div>";
const CSS = "/* =================== color studio =================== */\n.x-studio { background: #fff; padding: clamp(72px, 9vw, 128px) 0; border-top: 1px solid rgba(14,87,70,.08); }\n.x-studio__inner { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: clamp(32px, 5vw, 80px); align-items: center; }\n.x-studio h2, .x-quote h2 { margin: 0 0 16px; font-size: clamp(32px, 4.2vw, 56px); line-height: 1.02; font-weight: 800; font-stretch: 112%; letter-spacing: -.02em; color: var(--brand); }\n.x-studio__copy > p { margin: 0 0 28px; font-size: 18px; line-height: 1.6; color: var(--muted); max-width: 52ch; }\n.x-studio__tabs { display: inline-flex; padding: 4px; border-radius: 999px; background: var(--soft); border: 1px solid rgba(14,87,70,.12); margin-bottom: 20px; }\n.x-studio__tabs button { border: 0; background: none; padding: 10px 18px; border-radius: 999px; font: 650 15px/1 var(--fb); color: var(--muted); cursor: pointer; transition: background .25s, color .25s; }\n.x-studio__tabs button[aria-selected=\"true\"] { background: var(--brand); color: #fff; }\n.x-chips { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 24px; }\n.x-chip { position: relative; display: flex; flex-direction: column; border: 1px solid rgba(18,32,28,.12); border-radius: 8px; overflow: hidden; background: #fff; cursor: pointer; padding: 0; text-align: left; font: inherit; transition: transform .2s var(--ease), box-shadow .2s; }\n.x-chip:hover { transform: translateY(-3px); box-shadow: 0 10px 22px -12px rgba(8,52,43,.45); }\n.x-chip i { display: block; height: 54px; background: var(--c); }\n.x-chip b { display: block; padding: 8px 10px 9px; font-size: 13px; font-weight: 600; color: var(--ink); }\n.x-chip[aria-checked=\"true\"] { border-color: var(--brand); box-shadow: 0 0 0 2px var(--brand); }\n.x-chip[aria-checked=\"true\"]::after { content: \"\"; position: absolute; top: 8px; right: 8px; width: 18px; height: 18px; border-radius: 50%; background: #fff url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.5 8.5l3 3 6-7' fill='none' stroke='%230E5746' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\") center/12px no-repeat; box-shadow: 0 1px 4px rgba(0,0,0,.2); }\n.x-chip:focus-visible, .x-studio__tabs button:focus-visible, .x-combo:focus-visible { outline: 3px solid var(--brand-2); outline-offset: 2px; }\n.x-studio__combos { margin-bottom: 26px; }\n.x-studio__combos > span { display: block; font-size: 14px; font-weight: 650; color: var(--muted); margin-bottom: 10px; }\n.x-studio__combos > div { display: flex; flex-wrap: wrap; gap: 8px; }\n.x-combo { display: inline-flex; align-items: center; gap: 8px; border: 1px solid rgba(18,32,28,.14); background: #fff; border-radius: 999px; padding: 6px 14px 6px 6px; font: 600 14px/1 var(--fb); color: var(--ink); cursor: pointer; transition: border-color .2s, transform .2s; }\n.x-combo:hover { border-color: var(--brand-2); transform: translateY(-1px); }\n.x-combo em { display: inline-flex; border-radius: 999px; overflow: hidden; box-shadow: inset 0 0 0 1px rgba(0,0,0,.12); }\n.x-combo em s { display: block; width: 14px; height: 22px; background: var(--c); }\n.x-studio__pick { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 20px; padding: 18px 20px; border-radius: 10px; background: var(--soft); border: 1px solid rgba(14,87,70,.1); }\n.x-studio__pick p { margin: 0; flex: 1 1 220px; font-weight: 600; line-height: 1.4; }\n.x-studio__note { margin: 12px 0 0; font-size: 13px; color: var(--muted); }\n.x-studio__stage { margin: 0; position: relative; }\n.x-house { display: block; width: 100%; height: auto; border-radius: 14px; box-shadow: 0 40px 70px -40px rgba(8,52,43,.55); background: #eef5f3; }\n.x-house [data-fill] { transition: fill .7s var(--ease); }\n.x-studio__stage figcaption { margin-top: 10px; font-size: 13px; color: var(--muted); }\n.x-house__body { fill: #F2F0E9; } .x-house__trim { fill: #FAFAF7; } .x-house__accent { fill: #249696; }\n\n\n@media (max-width: 900px) { .x-studio__inner { grid-template-columns: 1fr; } .x-studio__stage { order: -1; } }\n@media (max-width: 560px) { .x-chips { grid-template-columns: repeat(3, minmax(0, 1fr)); } }\n";
export default function (el, opts) {
  el.innerHTML = UI.replace('QUOTE', el.dataset.quote || 'get-a-quote.html');
  const st = document.createElement('style'); st.textContent = CSS; el.appendChild(st);
  const _r = opts.reduce, reduce = opts.reduce;
  const PALETTE = {
  body: [['Porch white', '#F2F0E9'], ['Sea oat', '#E4DCC7'], ['Harbor fog', '#C9D1CE'], ['Tidewater blue', '#9DB7C4'], ['Marsh green', '#8FA58E'], ['Sandbar', '#D9C6A5'], ['Driftwood gray', '#A69F94'], ['Sound navy', '#3A5068']],
  trim: [['Bright white', '#FAFAF7'], ['Cream', '#EFE8D6'], ['Light gray', '#D5D8D6'], ['Charcoal', '#3A3F42']],
  accent: [['Teal', '#249696'], ['Pine', '#0E5746'], ['Navy', '#24384D'], ['Black', '#23272A'], ['Seafoam', '#7FBFB0'], ['Coral', '#D9735B'], ['Sunflower', '#E2B54A'], ['Barn red', '#8E3B32']]
};
const COMBOS = [
  ['Classic beach', 'Porch white', 'Bright white', 'Teal'],
  ['Low country', 'Marsh green', 'Cream', 'Black'],
  ['Harbor', 'Tidewater blue', 'Bright white', 'Navy'],
  ['Dune', 'Sandbar', 'Bright white', 'Seafoam'],
  ['Bold coast', 'Sound navy', 'Bright white', 'Sunflower']
];
const picked = { body: 'Porch white', trim: 'Bright white', accent: 'Teal' };
const hexOf = (part, name) => (PALETTE[part].find((c) => c[0] === name) || [])[1];
const colorText = () => `${picked.body} siding, ${picked.trim.toLowerCase()} trim, ${picked.accent.toLowerCase()} shutters and door`;


function initStudio(el) {
  const svg = el.querySelector('.x-house');
  const chipsBox = el.querySelector('[data-chips]');
  const tabs = [...el.querySelectorAll('[data-part]')];
  const pickText = el.querySelector('[data-pick-text]');
  const body = svg.querySelector('.x-house__body'), next = svg.querySelector('[data-next]');
  const sweep = svg.querySelector('[data-sweep]'), wet = svg.querySelector('[data-wet]');
  let part = 'body', anim = 0;

  const paintPart = (p, name, instant) => {
    picked[p] = name; const hex = hexOf(p, name);
    if (p !== 'body') { svg.querySelectorAll(`[data-fill="${p}"]`).forEach((g) => { g.style.fill = hex; }); }
    else if (instant || reduce) { body.style.fill = hex; }
    else {
      // the new siding color sweeps in from left to right like a fresh coat
      cancelAnimationFrame(anim);
      next.style.fill = hex; const t0 = performance.now(), D = 1100;
      wet.setAttribute('opacity', '1');
      const step = (t) => {
        const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3), w = 520 * e;
        sweep.setAttribute('width', w.toFixed(1)); wet.setAttribute('x', (140 + w - 60).toFixed(1));
        if (k < 1) anim = requestAnimationFrame(step);
        else { body.style.fill = hex; sweep.setAttribute('width', '0'); wet.setAttribute('opacity', '0'); }
      };
      anim = requestAnimationFrame(step);
    }
    pickText.textContent = colorText();
  };

  const drawChips = () => {
    chipsBox.innerHTML = '';
    chipsBox.style.gridTemplateColumns = PALETTE[part].length === 4 ? 'repeat(4, minmax(0, 1fr))' : '';
    for (const [name, hex] of PALETTE[part]) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'x-chip'; b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(picked[part] === name)); b.style.setProperty('--c', hex);
      b.innerHTML = `<i></i><b>${name}</b>`;
      b.addEventListener('click', () => { paintPart(part, name); chipsBox.querySelectorAll('.x-chip').forEach((c) => c.setAttribute('aria-checked', String(c === b))); });
      chipsBox.appendChild(b);
    }
  };
  tabs.forEach((t) => t.addEventListener('click', () => {
    part = t.dataset.part; tabs.forEach((x) => x.setAttribute('aria-selected', String(x === t))); drawChips();
  }));

  const comboBox = el.querySelector('[data-combos]');
  for (const [label, b, tr, a] of COMBOS) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'x-combo';
    btn.innerHTML = `<em><s style="--c:${hexOf('body', b)}"></s><s style="--c:${hexOf('trim', tr)}"></s><s style="--c:${hexOf('accent', a)}"></s></em>${label}`;
    btn.addEventListener('click', () => { paintPart('trim', tr); paintPart('accent', a); paintPart('body', b); drawChips(); });
    comboBox.appendChild(btn);
  }

  const use = el.querySelector('[data-use-colors]');
  const base = use.getAttribute('href').split('?')[0];
  const syncLink = () => { use.href = `${base}?body=${encodeURIComponent(picked.body)}&trim=${encodeURIComponent(picked.trim)}&accent=${encodeURIComponent(picked.accent)}`; };
  use.addEventListener('click', () => {  });
  el.addEventListener('click', () => setTimeout(syncLink, 0));

  paintPart('body', picked.body, true); paintPart('trim', picked.trim); paintPart('accent', picked.accent);
  drawChips(); syncLink();
}


  initStudio(el);
}
