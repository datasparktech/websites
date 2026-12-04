// New homepage: 3D laptop + phone that build a client site as you scroll, the services ring, and the template carousel.
import * as THREE from './vendor/three.module.min.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p, a, b) => clamp((p - a) / (b - a));
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const progressOf = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); };

/* =====================================================================
   1. Screen artwork: a sample plumbing website, drawn on 2D canvases
   ===================================================================== */
const NAVY = '#123C69', ORANGE = '#FF7A1A', INK = '#0E1B2C', GREY = '#5B6576', LINE = '#E3E7EE';
const photo = new Image(); photo.crossOrigin = 'anonymous'; let photoOk = false;
photo.onload = () => { photoOk = true; dirty = true; };

function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function fillRR(g, x, y, w, h, r, c) { rr(g, x, y, w, h, r); g.fillStyle = c; g.fill(); }
function txt(g, s, x, y, font, c, align = 'left') { g.font = font; g.fillStyle = c; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); }
function typed(s, t) { return s.slice(0, Math.round(s.length * clamp(t))); }
function cover(g, img, x, y, w, h) { const s = Math.max(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s; g.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); }
function check(g, x, y, s, c) { g.strokeStyle = c; g.lineWidth = s / 5; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - s * .45, y); g.lineTo(x - s * .1, y + s * .35); g.lineTo(x + s * .5, y - s * .4); g.stroke(); }
function stars(g, x, y, s, n = 5) { g.fillStyle = '#FBBC04'; for (let i = 0; i < n; i++) { const cx = x + i * s * 1.15; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? s * .22 : s * .5; g.lineTo(cx + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); } }
function shade(g, W, H, a) { if (a <= 0) return; g.fillStyle = `rgba(11,9,32,${a})`; g.fillRect(0, 0, W, H); }

// Laptop screen, 1600 x 1000
function drawDesk(g, p, now) {
  const W = 1600, H = 1000;
  g.save(); g.globalAlpha = 1;
  g.fillStyle = '#FBFBFD'; g.fillRect(0, 0, W, H);
  // browser bar
  g.fillStyle = '#ECEEF3'; g.fillRect(0, 0, W, 64);
  ['#FF5F57', '#FEBC2E', '#28C840'].forEach((c, i) => { g.beginPath(); g.arc(32 + i * 26, 32, 8, 0, 7); g.fillStyle = c; g.fill(); });
  fillRR(g, 520, 16, 560, 34, 17, '#fff');
  txt(g, 'lonestarplumbing.com', 800, 40, '500 18px Inter, sans-serif', GREY, 'center');
  const live = ease(seg(p, .8, .86));
  if (live > 0) { g.globalAlpha = live; fillRR(g, 1440, 16, 130, 34, 17, '#DCFCE7'); g.beginPath(); g.arc(1464, 33, 6, 0, 7); g.fillStyle = '#16A34A'; g.fill(); txt(g, 'Live', 1480, 40, '600 18px Inter, sans-serif', '#15803D'); g.globalAlpha = 1; }

  // design grid (before anything is placed)
  const built = seg(p, .0, .14);
  if (built < 1) { g.globalAlpha = (1 - built) * .7; g.strokeStyle = '#C9C2F2'; g.lineWidth = 1; g.setLineDash([6, 8]); for (let x = 70; x < W; x += 122) { g.beginPath(); g.moveTo(x, 80); g.lineTo(x, H - 20); g.stroke(); } g.setLineDash([]); g.globalAlpha = 1; }

  // nav
  const tn = ease(seg(p, 0, .04));
  g.globalAlpha = tn; g.save(); g.translate(0, (1 - tn) * -20);
  fillRR(g, 70, 90, 44, 44, 12, NAVY); txt(g, 'LS', 92, 120, '700 18px Inter, sans-serif', '#fff', 'center');
  txt(g, 'Lone Star Plumbing', 128, 121, '700 26px Inter, sans-serif', NAVY);
  ['Services', 'Areas', 'Reviews', 'Pricing'].forEach((s, i) => txt(g, s, 760 + i * 128, 120, '500 19px Inter, sans-serif', GREY));
  fillRR(g, 1290, 88, 240, 48, 24, ORANGE); txt(g, 'Call (214) 555-0142', 1410, 119, '600 18px Inter, sans-serif', '#fff', 'center');
  g.restore(); g.globalAlpha = 1;

  // hero copy
  const th = seg(p, .02, .1);
  if (th > 0) {
    txt(g, 'DALLAS  ·  LICENSED & INSURED', 70, 214, '600 16px Inter, sans-serif', ORANGE);
    txt(g, typed('Fast, honest plumbing.', th * 2), 66, 292, '800 62px Inter, sans-serif', INK);
    txt(g, typed('Same-day service.', th * 2 - 1), 66, 366, '800 62px Inter, sans-serif', NAVY);
    const tl = ease(seg(p, .07, .11)); g.globalAlpha = tl;
    txt(g, 'Licensed plumbers on call 24/7. Upfront pricing,', 70, 424, '400 22px Inter, sans-serif', GREY);
    txt(g, 'no surprises, and a 1-year guarantee on every job.', 70, 456, '400 22px Inter, sans-serif', GREY);
    fillRR(g, 70, 494, 240, 60, 30, ORANGE); txt(g, 'Get a free quote', 190, 531, '600 20px Inter, sans-serif', '#fff', 'center');
    rr(g, 326, 494, 200, 60, 30); g.strokeStyle = LINE; g.lineWidth = 2; g.stroke(); txt(g, 'See prices', 426, 531, '600 20px Inter, sans-serif', NAVY, 'center');
    g.globalAlpha = 1;
  }
  // rating line (appears with "Get found")
  const tr = ease(seg(p, .26, .32));
  if (tr > 0) { g.globalAlpha = tr; stars(g, 82, 590, 22); txt(g, '4.9 on Google  ·  128 reviews', 200, 598, '600 19px Inter, sans-serif', INK); g.globalAlpha = 1; }

  // photo
  const tp = ease(seg(p, .05, .13));
  if (tp > 0) {
    g.save(); rr(g, 820, 160, 710, 440, 26); g.clip();
    const gr = g.createLinearGradient(820, 160, 1530, 600); gr.addColorStop(0, '#1F6F8B'); gr.addColorStop(1, NAVY); g.fillStyle = gr; g.fillRect(820, 160, 710, 440);
    if (photoOk) { g.globalAlpha = tp; cover(g, photo, 820, 160, 710, 440); g.globalAlpha = 1; }
    g.restore();
    if (tp < 1) { g.fillStyle = '#FBFBFD'; g.fillRect(820 + 710 * tp, 150, 720, 460); }
  }
  // map-pack badge
  const tb = ease(seg(p, .29, .36));
  if (tb > 0) { g.globalAlpha = tb; g.save(); g.translate(0, (1 - tb) * 20); fillRR(g, 850, 528, 360, 50, 25, 'rgba(255,255,255,.95)'); g.beginPath(); g.arc(878, 553, 13, 0, 7); g.fillStyle = '#16A34A'; g.fill(); txt(g, '1', 878, 559, '700 15px Inter, sans-serif', '#fff', 'center'); txt(g, 'Top result for "plumber near me"', 900, 560, '600 17px Inter, sans-serif', INK); g.restore(); g.globalAlpha = 1; }

  // service cards
  [['Leak repair', 'Same-day fixes, any size'], ['Water heaters', 'Repair and install'], ['Drain cleaning', 'Clogs cleared fast']].forEach((c, i) => {
    const t = ease(seg(p, .1 + i * .02, .16 + i * .02)); if (t <= 0) return;
    const x = 70 + i * 490, y = 650 + (1 - t) * 40; g.globalAlpha = t;
    fillRR(g, x, y, 460, 230, 22, '#fff'); rr(g, x, y, 460, 230, 22); g.strokeStyle = LINE; g.lineWidth = 2; g.stroke();
    fillRR(g, x + 30, y + 30, 56, 56, 16, i === 1 ? '#FFF1E6' : '#E8F0F9'); g.beginPath(); g.arc(x + 58, y + 58, 10, 0, 7); g.fillStyle = i === 1 ? ORANGE : NAVY; g.fill();
    txt(g, c[0], x + 30, y + 130, '700 28px Inter, sans-serif', INK); txt(g, c[1], x + 30, y + 168, '400 20px Inter, sans-serif', GREY);
    txt(g, 'Learn more  →', x + 30, y + 206, '600 18px Inter, sans-serif', NAVY); g.globalAlpha = 1;
  });

  // booking modal
  const bIn = ease(seg(p, .44, .5)), bOut = ease(seg(p, .62, .66)), bk = bIn * (1 - bOut);
  if (bk > 0) {
    shade(g, W, H, .38 * bk);
    g.globalAlpha = bk; g.save(); g.translate(0, (1 - bIn) * 50);
    const x = 870, y = 150; fillRR(g, x, y, 660, 720, 28, '#fff');
    txt(g, 'Book a visit', x + 44, y + 76, '800 38px Inter, sans-serif', INK); txt(g, 'Pick a time that works for you', x + 44, y + 114, '400 20px Inter, sans-serif', GREY);
    txt(g, 'December', x + 44, y + 170, '700 21px Inter, sans-serif', INK);
    'MTWTFSS'.split('').forEach((d, i) => txt(g, d, x + 72 + i * 82, y + 212, '600 16px Inter, sans-serif', GREY, 'center'));
    for (let i = 0; i < 14; i++) { const cx = x + 72 + (i % 7) * 82, cy = y + 256 + Math.floor(i / 7) * 64, sel = i === 12, off = [2, 6, 7].includes(i); if (sel) { g.beginPath(); g.arc(cx, cy - 7, 26, 0, 7); g.fillStyle = NAVY; g.fill(); } txt(g, String(i + 1), cx, cy, '600 19px Inter, sans-serif', sel ? '#fff' : off ? '#C3C8D1' : INK, 'center'); }
    ['8:00', '10:00', '1:30', '3:00'].forEach((s, i) => { const on = i === 1, sx = x + 44 + i * 146; fillRR(g, sx, y + 400, 130, 52, 14, on ? '#E8F0F9' : '#F4F5F8'); if (on) { rr(g, sx, y + 400, 130, 52, 14); g.strokeStyle = NAVY; g.lineWidth = 2.5; g.stroke(); } txt(g, s + (i < 2 ? ' am' : ' pm'), sx + 65, y + 434, '600 18px Inter, sans-serif', on ? NAVY : GREY, 'center'); });
    fillRR(g, x + 44, y + 486, 572, 92, 18, '#F7F8FB'); txt(g, 'Deposit', x + 70, y + 524, '500 18px Inter, sans-serif', GREY); txt(g, '$49.00', x + 70, y + 560, '800 28px Inter, sans-serif', INK);
    fillRR(g, x + 340, y + 512, 250, 42, 10, '#fff'); txt(g, '••••  4242', x + 465, y + 540, '600 18px Inter, sans-serif', INK, 'center');
    const paid = ease(seg(p, .53, .57));
    fillRR(g, x + 44, y + 606, 572, 70, 35, paid > .5 ? '#16A34A' : ORANGE);
    if (paid > .5) { check(g, x + 250, y + 640, 26, '#fff'); txt(g, 'Booked & paid', x + 350, y + 648, '700 22px Inter, sans-serif', '#fff', 'center'); }
    else txt(g, 'Pay deposit & book', x + 330, y + 648, '700 22px Inter, sans-serif', '#fff', 'center');
    g.restore(); g.globalAlpha = 1;
  }

  // AI chat widget
  const cIn = ease(seg(p, .64, .69)), cOut = ease(seg(p, .84, .9)) * .55, ck = cIn * (1 - cOut);
  if (ck > 0) {
    g.globalAlpha = ck; g.save(); g.translate(0, (1 - cIn) * 60);
    const x = 1010, y = 300, w = 530, h = 610;
    g.shadowColor = 'rgba(14,27,44,.25)'; g.shadowBlur = 50; g.shadowOffsetY = 20; fillRR(g, x, y, w, h, 26, '#fff'); g.shadowColor = 'transparent';
    g.save(); rr(g, x, y, w, 92, 26); g.clip(); const hg = g.createLinearGradient(x, y, x + w, y); hg.addColorStop(0, '#5B2EC9'); hg.addColorStop(1, '#00A7C4'); g.fillStyle = hg; g.fillRect(x, y, w, 92); g.restore();
    g.beginPath(); g.arc(x + 48, y + 46, 22, 0, 7); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(); txt(g, 'AI', x + 48, y + 53, '700 17px Inter, sans-serif', '#fff', 'center');
    txt(g, 'Ask Lone Star', x + 86, y + 42, '700 21px Inter, sans-serif', '#fff'); txt(g, 'Replies instantly, day or night', x + 86, y + 68, '400 16px Inter, sans-serif', 'rgba(255,255,255,.85)');
    const msgs = [[.665, 0, 'Do you fix water heaters on Saturdays?'], [.69, 1, 'Yes! We are open Saturday 8 to 4. Want me to book you in?'], [.725, 0, 'Saturday 10am please. 75204.'], [.75, 1, 'Done. You are booked for Sat 10:00 AM and the team has your details.']];
    let my = y + 124;
    msgs.forEach(([at, bot, s]) => {
      const t = seg(p, at, at + .025); if (t <= 0) return;
      g.font = '400 18px Inter, sans-serif'; const words = s.split(' '); const lines = []; let cur = '';
      words.forEach((wd) => { const tst = cur ? cur + ' ' + wd : wd; if (g.measureText(tst).width > 330) { lines.push(cur); cur = wd; } else cur = tst; }); lines.push(cur);
      const bw = Math.max(...lines.map((l) => g.measureText(l).width)) + 36, bh = lines.length * 26 + 22, bx = bot ? x + 26 : x + w - 26 - bw;
      g.globalAlpha = ck * ease(t); fillRR(g, bx, my, bw, bh, 18, bot ? '#F1EEFC' : NAVY);
      const shown = bot ? typed(s, t * 1.3) : s; let left = shown.length;
      lines.forEach((l, i) => { const part = l.slice(0, Math.max(0, left)); left -= l.length + 1; txt(g, part, bx + 18, my + 34 + i * 26, '400 18px Inter, sans-serif', bot ? INK : '#fff'); });
      my += bh + 14;
    });
    g.globalAlpha = ck; fillRR(g, x + 22, y + h - 70, w - 44, 50, 25, '#F4F5F8'); txt(g, 'Type a message…', x + 46, y + h - 38, '400 17px Inter, sans-serif', '#9AA3B2');
    g.restore(); g.globalAlpha = 1;
  }

  // launch toast
  const tl2 = ease(seg(p, .84, .9));
  if (tl2 > 0) {
    g.globalAlpha = tl2; g.save(); g.translate(0, (1 - tl2) * 40);
    g.shadowColor = 'rgba(14,27,44,.25)'; g.shadowBlur = 40; g.shadowOffsetY = 16; fillRR(g, 70, 760, 640, 150, 24, '#0E1B2C'); g.shadowColor = 'transparent';
    g.beginPath(); g.arc(130, 835, 30, 0, 7); g.fillStyle = '#16A34A'; g.fill(); check(g, 130, 835, 28, '#fff');
    txt(g, 'Your site is live', 182, 822, '700 28px Inter, sans-serif', '#fff'); txt(g, 'SSL secure  ·  speed 99  ·  monitored 24/7', 182, 860, '400 19px Inter, sans-serif', 'rgba(255,255,255,.75)');
    g.restore(); g.globalAlpha = 1;
  }
  g.restore();
}

// Phone screen, 640 x 1320
function drawPhone(g, p) {
  const W = 640, H = 1320;
  g.fillStyle = '#FBFBFD'; g.fillRect(0, 0, W, H);
  const A = 1 - ease(seg(p, .22, .27)), B = ease(seg(p, .22, .27)) * (1 - ease(seg(p, .43, .47))), C = ease(seg(p, .43, .47)) * (1 - ease(seg(p, .61, .65))), D = ease(seg(p, .61, .65));
  // status bar
  const status = (dark) => { txt(g, '9:41', 60, 64, '600 26px Inter, sans-serif', dark ? '#fff' : INK); fillRR(g, W - 110, 44, 52, 24, 7, dark ? '#fff' : INK); };
  if (A > 0) { // mobile website
    g.globalAlpha = A; status(false);
    fillRR(g, 40, 100, 40, 40, 11, NAVY); txt(g, 'Lone Star Plumbing', 94, 128, '700 26px Inter, sans-serif', NAVY);
    g.save(); rr(g, 40, 170, 560, 400, 28); g.clip(); const gr = g.createLinearGradient(40, 170, 600, 570); gr.addColorStop(0, '#1F6F8B'); gr.addColorStop(1, NAVY); g.fillStyle = gr; g.fillRect(40, 170, 560, 400);
    if (photoOk && seg(p, .05, .13) > 0) { g.globalAlpha = A * ease(seg(p, .05, .13)); cover(g, photo, 40, 170, 560, 400); } g.restore(); g.globalAlpha = A;
    txt(g, typed('Fast, honest', seg(p, .02, .08)), 40, 650, '800 52px Inter, sans-serif', INK); txt(g, typed('plumbing.', seg(p, .05, .1)), 40, 712, '800 52px Inter, sans-serif', NAVY);
    txt(g, 'Same-day service across Dallas.', 40, 768, '400 25px Inter, sans-serif', GREY);
    fillRR(g, 40, 816, 560, 92, 46, ORANGE); txt(g, 'Call now', 320, 874, '700 30px Inter, sans-serif', '#fff', 'center');
    rr(g, 40, 928, 560, 92, 46); g.strokeStyle = LINE; g.lineWidth = 3; g.stroke(); txt(g, 'Get a free quote', 320, 986, '700 28px Inter, sans-serif', NAVY, 'center');
    ['Leak repair', 'Water heaters'].forEach((s, i) => { const t = ease(seg(p, .12 + i * .02, .17 + i * .02)); g.globalAlpha = A * t; fillRR(g, 40 + i * 290, 1060, 270, 170, 22, '#fff'); rr(g, 40 + i * 290, 1060, 270, 170, 22); g.strokeStyle = LINE; g.lineWidth = 2; g.stroke(); txt(g, s, 64 + i * 290, 1190, '700 26px Inter, sans-serif', INK); });
    g.globalAlpha = 1;
  }
  if (B > 0) { // Google search
    g.globalAlpha = B; status(false);
    fillRR(g, 30, 100, 580, 80, 40, '#fff'); rr(g, 30, 100, 580, 80, 40); g.strokeStyle = LINE; g.lineWidth = 2; g.stroke();
    txt(g, typed('plumber near me', seg(p, .23, .28)), 80, 152, '400 28px Inter, sans-serif', INK);
    g.fillStyle = '#E7EFE9'; g.fillRect(0, 210, W, 400);
    g.strokeStyle = '#fff'; g.lineWidth = 16; [[0, 300, 640, 360], [200, 210, 260, 610], [470, 210, 420, 610]].forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); });
    g.fillStyle = '#CFE3F5'; g.beginPath(); g.moveTo(0, 520); g.bezierCurveTo(200, 480, 380, 600, 640, 540); g.lineTo(640, 610); g.lineTo(0, 610); g.fill();
    const pins = [[330, 400, 1], [150, 470, 0], [520, 320, 0]];
    pins.forEach(([x, y, me]) => { g.beginPath(); g.arc(x, y - 30, me ? 30 : 20, 0, 7); g.fillStyle = me ? '#EA4335' : '#9AA3B2'; g.fill(); g.beginPath(); g.moveTo(x - (me ? 18 : 12), y - 18); g.lineTo(x, y + 6); g.lineTo(x + (me ? 18 : 12), y - 18); g.fill(); });
    const rows = [['Lone Star Plumbing', '4.9', '(128)', 1], ['Competitor', '4.1', '(36)', 0], ['Competitor', '3.8', '(19)', 0]];
    rows.forEach(([n, r, c, me], i) => { const y = 640 + i * 200, t = ease(seg(p, .27 + i * .015, .32 + i * .015)); g.globalAlpha = B * t;
      fillRR(g, 30, y, 580, 180, 24, me ? '#fff' : '#F6F7F9'); if (me) { rr(g, 30, y, 580, 180, 24); g.strokeStyle = '#16A34A'; g.lineWidth = 4; g.stroke(); }
      txt(g, me ? n : '██████  ███', 60, y + 56, `700 ${me ? 30 : 26}px Inter, sans-serif`, me ? INK : '#C7CCD5');
      stars(g, 70, y + 92, 22, me ? 5 : 4); txt(g, r + ' ' + c, 200, y + 100, '500 22px Inter, sans-serif', GREY);
      if (me) { txt(g, 'Open now · 2.1 mi', 60, y + 146, '400 22px Inter, sans-serif', '#16A34A'); fillRR(g, 430, y + 112, 150, 50, 25, '#E8F0FE'); txt(g, 'Call', 505, y + 145, '700 22px Inter, sans-serif', '#1A73E8', 'center'); } });
    g.globalAlpha = 1;
  }
  if (C > 0) { // booking confirmed
    g.globalAlpha = C; status(false);
    const t = ease(seg(p, .54, .58));
    g.beginPath(); g.arc(320, 420, 110, 0, 7); g.fillStyle = t > .5 ? '#16A34A' : '#E5E7EB'; g.fill(); if (t > .5) check(g, 320, 420, 100, '#fff');
    txt(g, t > .5 ? 'You are booked!' : 'Booking…', 320, 620, '800 46px Inter, sans-serif', INK, 'center');
    txt(g, 'Lone Star Plumbing', 320, 680, '500 28px Inter, sans-serif', GREY, 'center');
    fillRR(g, 50, 740, 540, 300, 28, '#F4F6FA');
    [['Date', 'Sat, Dec 13'], ['Time', '10:00 AM'], ['Deposit', t > .5 ? '$49.00 paid' : '$49.00']].forEach(([a, b], i) => { txt(g, a, 90, 820 + i * 80, '500 26px Inter, sans-serif', GREY); txt(g, b, 550, 820 + i * 80, '700 28px Inter, sans-serif', i === 2 && t > .5 ? '#16A34A' : INK, 'right'); });
    g.globalAlpha = 1;
  }
  if (D > 0) { // lock screen notifications
    g.globalAlpha = D; const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#2B1B6B'); bg.addColorStop(.55, '#14112B'); bg.addColorStop(1, '#0B4A5C'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    status(true); txt(g, 'Saturday, December 13', 320, 200, '500 28px Inter, sans-serif', 'rgba(255,255,255,.8)', 'center'); txt(g, '9:41', 320, 340, '300 150px Inter, sans-serif', '#fff', 'center');
    const notes = [[.66, 'Lone Star Website', 'New lead: Maria R.', 'Water heater · Sat 10:00 AM'], [.74, 'Stripe', 'Payment received', '$49.00 deposit, paid out to you'], [.86, 'Google', 'New 5-star review', '"On time, fair price, super clean."']];
    let ny = 440; notes.forEach(([at, app, t1, t2]) => { const t = ease(seg(p, at, at + .03)); if (t <= 0) return; g.globalAlpha = D * t; const y = ny + (1 - t) * -30;
      fillRR(g, 30, y, 580, 170, 32, 'rgba(255,255,255,.16)'); txt(g, app.toUpperCase(), 64, y + 46, '600 19px Inter, sans-serif', 'rgba(255,255,255,.7)'); txt(g, 'now', 576, y + 46, '400 19px Inter, sans-serif', 'rgba(255,255,255,.6)', 'right');
      txt(g, t1, 64, y + 96, '700 28px Inter, sans-serif', '#fff'); txt(g, t2, 64, y + 136, '400 23px Inter, sans-serif', 'rgba(255,255,255,.85)'); ny += 190; });
    g.globalAlpha = 1;
  }
}

/* =====================================================================
   2. Hero: Three.js laptop + phone, driven by scroll
   ===================================================================== */
let dirty = true;
function hero() {
  const sec = $('#h2-hero'), stage = $('#h2-stage'), cv = $('#h2-gl'); if (!sec || !stage || !cv) return;
  const steps = $$('.h2-steps li'), bounds = [0, .22, .44, .62, .8, 1.01];
  photo.src = stage.dataset.photo || '';
  const deskC = document.createElement('canvas'); deskC.width = 1600; deskC.height = 1000; const dg = deskC.getContext('2d');
  const phoneC = document.createElement('canvas'); phoneC.width = 640; phoneC.height = 1320; const pg = phoneC.getContext('2d');

  const setStep = (p) => {
    sec.classList.toggle('is-story', p > .035);
    const k = bounds.findIndex((b, i) => p >= b && p < bounds[i + 1]);
    steps.forEach((li, i) => { li.classList.toggle('on', i === k); li.classList.toggle('done', i < k); });
  };

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { renderer = null; }
  if (!renderer) { // no WebGL: show the finished screen as an image
    const fb = $('#h2-fallback'); const paint = () => { drawDesk(dg, 1); try { fb.src = deskC.toDataURL('image/jpeg', .9); } catch (e) {} };
    photo.addEventListener('load', paint); paint(); fb.hidden = false; cv.remove();
    if (!RM) addEventListener('scroll', () => setStep(progressOf(sec)), { passive: true }); setStep(RM ? 0 : progressOf(sec));
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .1, 100);

  // soft studio reflections built from glowing panels (no external files)
  const pm = new THREE.PMREMGenerator(renderer), envS = new THREE.Scene();
  envS.background = new THREE.Color('#0d0a24');
  [[0x7a4df0, [-6, 3, 2], [4, 6]], [0x00c2d1, [6, 1, -1], [3, 6]], [0xffffff, [0, 7, 4], [8, 1.5]], [0x3b1f87, [0, -4, 0], [12, 12]]].forEach(([c, pos, [w, h]]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); envS.add(m); });
  scene.environment = pm.fromScene(envS, .04).texture;
  scene.add(new THREE.HemisphereLight(0xbfb4ff, 0x0b0920, .6));
  const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(3, 6, 5); scene.add(key);
  const rimV = new THREE.PointLight(0x7a4df0, 30, 20); rimV.position.set(-4, 2.5, -2); scene.add(rimV);
  const rimC = new THREE.PointLight(0x00c2d1, 22, 20); rimC.position.set(4.5, 1, -1.5); scene.add(rimC);

  const roundedSlab = (w, h, d, r, bevel = .02) => {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 10 }); g.center(); return g;
  };
  const metal = new THREE.MeshStandardMaterial({ color: 0x5a5290, metalness: .8, roughness: .26 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0d0b1c, metalness: .3, roughness: .6 });
  const screenMat = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return [t, new THREE.MeshBasicMaterial({ map: t, toneMapped: false })]; };
  const [deskTex, deskMat] = screenMat(deskC), [phoneTex, phoneMat] = screenMat(phoneC);

  // laptop
  const laptop = new THREE.Group(); scene.add(laptop);
  const base = new THREE.Mesh(roundedSlab(3.5, 2.35, .1, .14), metal); base.rotation.x = -Math.PI / 2; laptop.add(base);
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.15), dark); deck.rotation.x = -Math.PI / 2; deck.position.set(0, .052, -.35); laptop.add(deck);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .62), new THREE.MeshStandardMaterial({ color: 0x2c2650, metalness: .7, roughness: .35 })); pad.rotation.x = -Math.PI / 2; pad.position.set(0, .053, .62); laptop.add(pad);
  const hinge = new THREE.Group(); hinge.position.set(0, .05, -1.16); laptop.add(hinge);
  const lid = new THREE.Mesh(roundedSlab(3.5, 2.28, .07, .14), metal); lid.position.set(0, 1.14, -.0); hinge.add(lid);
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(3.38, 2.16), new THREE.MeshBasicMaterial({ color: 0x05040c })); bezel.position.set(0, 1.14, .037); hinge.add(bezel);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.22, 2.0125), deskMat); screen.position.set(0, 1.16, .039); hinge.add(screen);
  // phone
  const phone = new THREE.Group(); scene.add(phone);
  const pBody = new THREE.Mesh(roundedSlab(.96, 1.98, .09, .16), metal); phone.add(pBody);
  const pBez = new THREE.Mesh(new THREE.PlaneGeometry(.9, 1.9), new THREE.MeshBasicMaterial({ color: 0x05040c })); pBez.position.z = .046; phone.add(pBez);
  const pScr = new THREE.Mesh(new THREE.PlaneGeometry(.86, .86 * 1320 / 640), phoneMat); pScr.position.z = .047; phone.add(pScr);
  // soft contact shadow
  const shC = document.createElement('canvas'); shC.width = shC.height = 256; const sg = shC.getContext('2d'); const rg = sg.createRadialGradient(128, 128, 10, 128, 128, 128); rg.addColorStop(0, 'rgba(0,0,0,.65)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = rg; sg.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shC), transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = -.06; laptop.add(shadow);

  // keyframes: [p, laptop rotY, phone x, y, z, phone rotY, phone rotZ]
  const KF = [[0, -.5, 1.95, .95, .9, -.45, .08], [.2, -.36, 1.95, .95, .9, -.4, .06], [.3, -.26, .95, 1.1, 2.1, -.14, .02], [.42, -.2, .95, 1.1, 2.1, -.14, .02], [.5, -.04, 2.05, .9, .5, -.5, .08], [.6, -.02, 2.05, .9, .5, -.5, .08], [.7, .08, 1.85, 1, 1.2, -.35, .05], [.82, -.12, 1.0, 1.12, 2.1, -.12, 0], [1, -.16, 1.0, 1.12, 2.1, -.12, 0]];
  const pose = (p) => { let i = 0; while (i < KF.length - 2 && p > KF[i + 1][0]) i++; const a = KF[i], b = KF[i + 1], t = ease(seg(p, a[0], b[0])); return a.map((v, k) => lerp(v, b[k], t)); };

  let W = 0, H = 0, mobile = false;
  const resize = () => { W = stage.clientWidth; H = stage.clientHeight; mobile = innerWidth <= 1000; renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
    const s = mobile ? .82 : 1; laptop.scale.setScalar(s); phone.scale.setScalar(s); const fit = 5.6 * s / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect); const d = Math.max(mobile ? 7.5 : 9, fit); cam.position.set(0, d * .2, d); cam.lookAt(mobile ? .35 : .5, mobile ? .75 : .7, 0); dirty = true; };
  new ResizeObserver(resize).observe(stage); resize();

  let p = RM ? 1 : progressOf(sec), sp = p, boot = RM ? 1 : 0, bootStart = 0, mx = 0, my = 0, smx = 0, smy = 0, visible = true, lastDraw = -1, t0 = performance.now();
  if (!RM) {
    addEventListener('scroll', () => { p = progressOf(sec); }, { passive: true });
    sec.addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; });
    new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) loop(); }, { rootMargin: '100px' }).observe(sec);
  }
  setStep(p);
  const frame = (now) => {
    if (!bootStart) bootStart = now;
    if (!RM) boot = clamp((now - bootStart - 250) / 1700);
    sp += (p - sp) * (RM ? 1 : .12); smx += (mx - smx) * .06; smy += (my - smy) * .06;
    const q = sp, bo = 1 - Math.pow(1 - boot, 3);
    hinge.rotation.x = lerp(Math.PI / 2 - .02, -.24, bo);
    const k = pose(q);
    laptop.rotation.y = k[1] + smx * .25; laptop.rotation.x = smy * .08; laptop.position.y = Math.sin((now - t0) / 1800) * .03;
    phone.position.set(k[2] * (mobile ? .72 : 1), k[3] + Math.sin((now - t0) / 1300) * .05, k[4]); phone.rotation.set(-.05 + smy * .1, k[5] + smx * .3, k[6]);
    phone.visible = bo > .6; phone.scale.setScalar((mobile ? .78 : 1) * ease(seg(bo, .6, 1)));
    // repaint screens only when something changed
    const intro = RM ? 1 : .2 * ease(clamp((now - bootStart - 1500) / 2600)); const drawP = Math.max(q, intro) * (bo < 1 ? bo : 1);
    if (intro < .2 && !RM) dirty = true;
    if (Math.abs(drawP - lastDraw) > .0004 || dirty) { drawDesk(dg, drawP, now); drawPhone(pg, drawP); deskTex.needsUpdate = phoneTex.needsUpdate = true; lastDraw = drawP; dirty = false; }
    screen.material.color.setScalar(lerp(.15, 1, ease(seg(bo, .4, 1))));
    renderer.render(scene, cam);
    setStep(p);
  };
  let raf = 0;
  const loop = () => { cancelAnimationFrame(raf); const tick = (now) => { frame(now); if (visible && !RM && !document.hidden) raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && visible) loop(); });
  if (RM) { photo.addEventListener('load', () => { dirty = true; frame(performance.now()); }); frame(performance.now()); } else loop();
}

/* =====================================================================
   3. Services ring (CSS 3D), turns with scroll
   ===================================================================== */
function ring() {
  const sec = $('#h2-services'), el = $('#sv-ring'); if (!sec || !el) return;
  const cards = $$('.sv-card', el), n = cards.length, step = 360 / n;
  const flat = () => innerWidth <= 700 || RM;
  const size = () => { el.style.setProperty('--r', Math.round(clamp(innerWidth * .4, 330, 600)) + 'px'); };
  size(); addEventListener('resize', size);
  let p = 0, sp = 0, raf = 0;
  const apply = () => { sp += (p - sp) * .1; const rot = -sp * step * (n - 1); el.style.setProperty('--ry', rot + 'deg');
    const front = Math.round(sp * (n - 1)); cards.forEach((c, i) => c.classList.toggle('on', i === front));
    if (Math.abs(p - sp) > .0005) raf = requestAnimationFrame(apply); else raf = 0; };
  const onScroll = () => { if (flat()) return; p = progressOf(sec); if (!raf) raf = requestAnimationFrame(apply); };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  // keyboard users: focusing a card turns it to the front
  cards.forEach((c, i) => c.addEventListener('focus', () => { if (flat()) return; const r = sec.getBoundingClientRect(), span = sec.offsetHeight - innerHeight; scrollTo({ top: scrollY + r.top + span * (i / (n - 1)), behavior: 'auto' }); }));
}

/* =====================================================================
   4. Template carousel (CSS 3D coverflow), drag, arrows, autoplay
   ===================================================================== */
function carousel() {
  const root = $('#tc'); if (!root) return;
  const cards = $$('.tc-card', root), n = cards.length, count = $('.tc-count'); if (!n) return;
  let pos = 0, target = 0, raf = 0, dragging = false, moved = 0, sx = 0, st = 0, auto = !RM, inView = false;
  const spacing = () => cards[0].offsetWidth * .62;
  const wrap = (d) => { d = ((d % n) + n) % n; return d > n / 2 ? d - n : d; };
  const render = () => {
    const sp = spacing();
    cards.forEach((c, i) => { const d = wrap(i - pos), a = Math.abs(d);
      c.style.transform = `translateX(${d * sp}px) translateZ(${-a * 260}px) rotateY(${clamp(-d * 32, -60, 60)}deg)`;
      c.style.opacity = a > 3.2 ? 0 : 1 - a * .12; c.style.zIndex = String(100 - Math.round(a * 10)); c.style.pointerEvents = a < .5 ? 'auto' : 'none';
      c.classList.toggle('on', a < .5); });
    const cur = ((Math.round(pos) % n) + n) % n; if (count) count.textContent = `${cur + 1} / ${n}`;
  };
  const anim = () => { pos += (target - pos) * .12; render(); if (Math.abs(target - pos) > .001) raf = requestAnimationFrame(anim); else { pos = target; render(); raf = 0; } };
  const go = (t) => { target = t; if (!raf) raf = requestAnimationFrame(anim); };
  root.addEventListener('pointerdown', (e) => { dragging = true; moved = 0; sx = e.clientX; st = target; auto = false; root.setPointerCapture(e.pointerId); });
  root.addEventListener('pointermove', (e) => { if (!dragging) return; const dx = e.clientX - sx; moved = Math.max(moved, Math.abs(dx)); target = st - dx / spacing(); pos = target; render(); });
  const end = () => { if (!dragging) return; dragging = false; go(Math.round(target)); };
  root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
  root.addEventListener('click', (e) => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } }, true);
  root.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { auto = false; go(Math.round(target) + 1); } if (e.key === 'ArrowLeft') { auto = false; go(Math.round(target) - 1); } });
  $('.tc-next')?.addEventListener('click', () => { auto = false; go(Math.round(target) + 1); });
  $('.tc-prev')?.addEventListener('click', () => { auto = false; go(Math.round(target) - 1); });
  new IntersectionObserver((es) => { inView = es[0].isIntersecting; }).observe(root);
  setInterval(() => { if (auto && inView && !document.hidden) go(Math.round(target) + 1); }, 3800);
  addEventListener('resize', render); render();
}

hero(); ring(); carousel();
