// Invoice and receipt PDFs for DataSpark Tech LLC. Shared by the billing and send-emails functions
// (each function folder carries its own copy of this file).
// A paid invoice prints as a receipt: same layout, with a PAID mark, the payment date and the payment method.
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb, type PDFFont, type PDFPage } from "npm:pdf-lib@1.17.1";
import qrcode from "npm:qrcode-generator@1.4.4";

export const SELLER = {
  name: "DataSpark Tech LLC",
  lines: ["Dallas, Texas", "connect@datasparktech.com", "datasparktech.com"],
};
const LOGO_URL = "https://websites.datasparktech.com/assets/img/logo-invoice.png";
// No-sign-in pay page for one invoice (the token is the key).
export const payUrl = (token: string | null | undefined) => token ? `https://websites.datasparktech.com/invoice.html?t=${token}` : null;

export type Item = { desc: string; qty: number; unit: number; amount: number; period?: string };
export type Doc = {
  id: string; number: string | null; receipt_number: string | null; status: "due" | "paid" | "void";
  description: string; items: Item[]; subtotal: number; discount: number; tax: number; total: number;
  created_at: string; due_date: string | null; paid_at: string | null; payment_method: string | null; stripe_ref: string | null;
  pay_link: string | null; bill_to: { name?: string; business?: string; email?: string; address?: string[] };
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const TAX_RE = /sales tax/i;

// Load one invoice as a printable document. Old invoices without line items get one line from their description.
export async function loadDoc(db: any, id: string): Promise<Doc | null> {
  const { data: inv } = await db.from("invoices").select("*, clients(business_name,contact_name,email)").eq("id", id).maybeSingle();
  if (!inv) return null;
  const c = inv.clients || {};
  const b = inv.bill_to || {};
  let items: Item[] = Array.isArray(inv.items) && inv.items.length ? inv.items.map((i: any) => ({ desc: String(i.desc || ""), qty: Number(i.qty || 1), unit: Number(i.unit ?? i.price ?? 0), amount: Number(i.amount ?? Number(i.qty || 1) * Number(i.unit ?? i.price ?? 0)), period: i.period || undefined })) : [];
  if (!items.length) items = [{ desc: inv.description || "Services", qty: 1, unit: Number(inv.amount) + Number(inv.discount || 0), amount: Number(inv.amount) + Number(inv.discount || 0) }];
  const subtotal = r2(items.reduce((a, i) => a + i.amount, 0));
  return {
    id: inv.id, number: inv.number, receipt_number: inv.receipt_number, status: inv.status, description: inv.description || "",
    items, subtotal, discount: Number(inv.discount || 0), tax: Number(inv.tax || 0), total: Number(inv.total || 0),
    created_at: inv.created_at, due_date: inv.due_date, paid_at: inv.paid_at, payment_method: inv.payment_method, stripe_ref: inv.stripe_ref,
    pay_link: payUrl(inv.pay_token) || inv.pay_link,
    bill_to: {
      business: b.business || c.business_name || undefined,
      name: b.name || c.contact_name || undefined,
      email: b.email || inv.email || c.email || undefined,
      address: Array.isArray(b.address) ? b.address.filter(Boolean) : undefined,
    },
  };
}

export const fileName = (d: Doc, receipt: boolean) => `${receipt ? "Receipt" : "Invoice"}-${(receipt ? d.receipt_number : d.number) || d.id.slice(0, 8)}.pdf`;

// ---------------------------------------------------------------- rendering
let logoCache: Uint8Array | null | undefined;
export const setLogo = (b: Uint8Array | null) => { logoCache = b; }; // tests
async function logo(): Promise<Uint8Array | null> {
  if (logoCache !== undefined) return logoCache;
  try { const r = await fetch(LOGO_URL, { signal: AbortSignal.timeout(5000) }); logoCache = r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } catch { logoCache = null; }
  return logoCache;
}

// The standard PDF fonts only cover Western European characters; swap or drop anything else.
const clean = (s: unknown) => String(s ?? "")
  .replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[–—−]/g, "-")
  .replace(/×/g, "x").replace(/…/g, "...").replace(/ /g, " ").replace(/\s+/g, " ")
  .replace(/[^\x20-\x7e¡-ÿ•€™]/g, "").trim();
const money = (n: number) => (n < 0 ? "-$" : "$") + Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const day = (d: string | null) => d ? new Date(d.length <= 10 ? d + "T12:00:00" : d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" }) : "";

const INK = rgb(0.114, 0.102, 0.169), MUTED = rgb(0.42, 0.404, 0.502), LINE = rgb(0.902, 0.882, 0.953), BRAND = rgb(0.357, 0.169, 0.839);
const TINT = rgb(0.965, 0.957, 0.984), GREEN = rgb(0.067, 0.533, 0.278), GREEN_BG = rgb(0.906, 0.969, 0.929);

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = []; let line = "";
  for (const w of clean(text).split(" ")) {
    const t = line ? line + " " + w : w;
    if (font.widthOfTextAtSize(t, size) <= width) { line = t; continue; }
    if (line) out.push(line);
    line = w;
    while (font.widthOfTextAtSize(line, size) > width && line.length > 1) { // a single very long word
      let k = line.length; while (k > 1 && font.widthOfTextAtSize(line.slice(0, k), size) > width) k--;
      out.push(line.slice(0, k)); line = line.slice(k);
    }
  }
  if (line) out.push(line);
  return out.length ? out : [""];
}

export async function renderPdf(d: Doc, opts: { receipt?: boolean } = {}): Promise<Uint8Array> {
  const receipt = opts.receipt ?? d.status === "paid";
  const pdf = await PDFDocument.create();
  const title = receipt ? "Receipt" : "Invoice";
  pdf.setTitle(`${title} ${(receipt ? d.receipt_number : d.number) || ""} - ${SELLER.name}`);
  pdf.setAuthor(SELLER.name); pdf.setCreator(SELLER.name); pdf.setProducer(SELLER.name);
  const reg = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 612, H = 792, M = 54, R = W - M;
  let page: PDFPage = pdf.addPage([W, H]);
  const text = (s: string, x: number, y: number, o: { size?: number; font?: PDFFont; color?: any; right?: boolean } = {}) => {
    const size = o.size || 10, font = o.font || reg, str = clean(s);
    page.drawText(str, { x: o.right ? x - font.widthOfTextAtSize(str, size) : x, y, size, font, color: o.color || INK });
  };

  // ---- header: logo left, document title and numbers right
  let y = H - M;
  const png = await logo();
  if (png) { try { const img = await pdf.embedPng(png); const h = 34, w = img.width * h / img.height; page.drawImage(img, { x: M, y: y - h + 4, width: w, height: h }); } catch { text("DataSpark", M, y - 22, { size: 22, font: bold, color: BRAND }); } }
  else { text("DataSpark", M, y - 22, { size: 22, font: bold, color: BRAND }); text("TECH LLC", M + 2, y - 34, { size: 8, font: bold, color: MUTED }); }
  text(title.toUpperCase(), R, y - 18, { size: 22, font: bold, right: true });
  const meta: [string, string][] = receipt
    ? [["Receipt no.", d.receipt_number || "-"], ...(d.number ? [["Invoice no.", d.number] as [string, string]] : []), ["Date paid", day(d.paid_at || d.created_at)]]
    : [["Invoice no.", d.number || "-"], ["Date", day(d.created_at)], ...(d.due_date ? [["Due", day(d.due_date)] as [string, string]] : [])];
  let my = y - 38;
  for (const [k, v] of meta) { text(k, R - 150, my, { size: 9, color: MUTED }); text(v, R, my, { size: 9, font: bold, right: true }); my -= 14; }

  // ---- from / bill to
  y = Math.min(y - 64, my) - 18;
  const colW = (R - M - 24) / 2;
  text("FROM", M, y, { size: 8, font: bold, color: MUTED }); text(receipt ? "PAID BY" : "BILL TO", M + colW + 24, y, { size: 8, font: bold, color: MUTED });
  let fy = y - 15, by = y - 15;
  text(SELLER.name, M, fy, { size: 10.5, font: bold }); fy -= 14;
  for (const l of SELLER.lines) { text(l, M, fy, { size: 9.5, color: MUTED }); fy -= 13; }
  const bt = d.bill_to, bx = M + colW + 24;
  const billLines = [bt.business && bt.name && bt.name !== bt.business ? bt.name : "", ...(bt.address || []), bt.email || ""].filter(Boolean) as string[];
  text(bt.business || bt.name || bt.email || "Customer", bx, by, { size: 10.5, font: bold }); by -= 14;
  for (const l of billLines) for (const w of wrap(l, reg, 9.5, colW)) { text(w, bx, by, { size: 9.5, color: MUTED }); by -= 13; }
  y = Math.min(fy, by) - 14;

  // ---- status banner
  if (receipt) {
    page.drawRectangle({ x: M, y: y - 34, width: R - M, height: 38, color: GREEN_BG });
    text(`Paid ${money(d.total)}`, M + 14, y - 20, { size: 13, font: bold, color: GREEN });
    text([day(d.paid_at || d.created_at), d.payment_method].filter(Boolean).join("  |  "), R - 14, y - 19, { size: 9.5, color: GREEN, right: true });
  } else {
    page.drawRectangle({ x: M, y: y - 34, width: R - M, height: 38, color: TINT });
    text(`Amount due ${money(d.total)}`, M + 14, y - 20, { size: 13, font: bold, color: BRAND });
    if (d.due_date) text(`Due ${day(d.due_date)}`, R - 14, y - 19, { size: 9.5, color: BRAND, right: true });
  }
  y -= 58;

  // ---- line items
  const cQty = R - 190, cUnit = R - 95, descW = cQty - M - 40;
  const header = () => {
    text("DESCRIPTION", M, y, { size: 8, font: bold, color: MUTED }); text("QTY", cQty, y, { size: 8, font: bold, color: MUTED, right: true });
    text("UNIT PRICE", cUnit, y, { size: 8, font: bold, color: MUTED, right: true }); text("AMOUNT", R, y, { size: 8, font: bold, color: MUTED, right: true });
    y -= 8; page.drawLine({ start: { x: M, y }, end: { x: R, y }, thickness: 1, color: LINE }); y -= 16;
  };
  header();
  for (const it of d.items) {
    const lines = wrap(it.desc, reg, 10, descW);
    const need = lines.length * 13 + (it.period ? 12 : 0) + 12;
    if (y - need < 150) { page = pdf.addPage([W, H]); y = H - M; header(); }
    lines.forEach((l, i) => text(l, M, y - i * 13, { size: 10 }));
    text(String(it.qty), cQty, y, { size: 10, right: true }); text(money(it.unit), cUnit, y, { size: 10, right: true }); text(money(it.amount), R, y, { size: 10, right: true });
    y -= lines.length * 13;
    if (it.period) { text(it.period, M, y, { size: 8.5, color: MUTED }); y -= 12; }
    y -= 6; page.drawLine({ start: { x: M, y: y + 2 }, end: { x: R, y: y + 2 }, thickness: 0.6, color: LINE }); y -= 12;
  }

  // ---- totals
  if (y < 170) { page = pdf.addPage([W, H]); y = H - M; }
  const tx = R - 220;
  const row = (k: string, v: string, strong = false) => { text(k, tx, y, { size: strong ? 11 : 10, font: strong ? bold : reg, color: strong ? INK : MUTED }); text(v, R, y, { size: strong ? 11 : 10, font: strong ? bold : reg, right: true }); y -= strong ? 18 : 16; };
  row("Subtotal", money(d.subtotal));
  if (d.discount > 0) row("Discount", "-" + money(d.discount));
  row(d.tax > 0 ? "Texas sales tax (6.6%)" : "Sales tax", money(d.tax));
  page.drawLine({ start: { x: tx, y: y + 8 }, end: { x: R, y: y + 8 }, thickness: 1, color: LINE }); y -= 4;
  row(receipt ? "Amount paid" : "Total due", money(d.total) + " USD", true);

  // ---- payment details / how to pay
  y -= 10;
  if (receipt) {
    text("PAYMENT", M, y, { size: 8, font: bold, color: MUTED }); y -= 14;
    const pl: string[] = [`Paid ${day(d.paid_at || d.created_at)}${d.payment_method ? " by " + d.payment_method : ""}.`];
    if (d.stripe_ref) pl.push(`Payment reference: ${d.stripe_ref.length > 28 ? d.stripe_ref.slice(0, 28) + "..." : d.stripe_ref}`);
    for (const l of pl) { text(l, M, y, { size: 9.5, color: MUTED }); y -= 13; }
  } else if (d.status === "due") {
    const link = d.pay_link && /^https:\/\//.test(d.pay_link) ? d.pay_link : null;
    if (link) {
      const Q = 78, boxH = Q + 24;
      if (y - boxH < 84) { page = pdf.addPage([W, H]); y = H - M; }
      page.drawRectangle({ x: M, y: y - boxH, width: R - M, height: boxH, color: TINT });
      // QR code on the right
      const qr = qrcode(0, "M"); qr.addData(link); qr.make();
      const n = qr.getModuleCount(), cell = Q / n, qx = R - 12 - Q, qy = y - 12 - Q;
      page.drawRectangle({ x: qx - 4, y: qy - 4, width: Q + 8, height: Q + 8, color: rgb(1, 1, 1) });
      for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (qr.isDark(r, col)) page.drawRectangle({ x: qx + col * cell, y: qy + (n - 1 - r) * cell, width: cell + 0.05, height: cell + 0.05, color: INK });
      // text and button on the left
      const lx = M + 16;
      text("PAY ONLINE", lx, y - 22, { size: 8, font: bold, color: MUTED });
      text(`Pay ${money(d.total)} securely by card, Apple Pay or Google Pay.`, lx, y - 38, { size: 10.5, font: bold });
      text("Click the button or scan the code with your phone camera.", lx, y - 53, { size: 9.5, color: MUTED });
      const label = "Pay invoice online", bw = bold.widthOfTextAtSize(label, 10.5) + 28, by0 = y - 86;
      page.drawRectangle({ x: lx, y: by0, width: bw, height: 24, color: BRAND });
      text(label, lx + 14, by0 + 8, { size: 10.5, font: bold, color: rgb(1, 1, 1) });
      const short = link.replace(/^https:\/\//, "");
      text(short.length > 70 ? short.slice(0, 70) + "..." : short, lx + bw + 10, by0 + 8, { size: 7.5, color: MUTED });
      // clickable areas: the button and the QR code
      const annot = (x: number, yy: number, w: number, h: number) => pdf.context.register(pdf.context.obj({ Type: "Annot", Subtype: "Link", Rect: [x, yy, x + w, yy + h], Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(link) } }));
      page.node.set(PDFName.of("Annots"), pdf.context.obj([annot(lx, by0, bw, 24), annot(qx, qy, Q, Q)]));
      y -= boxH + 12;
    } else {
      text("HOW TO PAY", M, y, { size: 8, font: bold, color: MUTED }); y -= 14;
      for (const l of wrap("Pay online by card, Apple Pay or Google Pay in your client portal at websites.datasparktech.com/portal (Billing).", reg, 9.5, R - M)) { text(l, M, y, { size: 9.5, color: MUTED }); y -= 13; }
    }
  }

  // ---- footer on every page
  pdf.getPages().forEach((p, i, all) => {
    p.drawLine({ start: { x: M, y: 70 }, end: { x: R, y: 70 }, thickness: 0.6, color: LINE });
    const f1 = "Thank you for your business! Questions about this " + title.toLowerCase() + "? Email connect@datasparktech.com.";
    p.drawText(clean(f1), { x: M, y: 54, size: 8.5, font: reg, color: MUTED });
    p.drawText(clean(`${SELLER.name}  |  Dallas, Texas  |  datasparktech.com`), { x: M, y: 41, size: 8, font: reg, color: MUTED });
    if (all.length > 1) { const s = `Page ${i + 1} of ${all.length}`; p.drawText(s, { x: R - reg.widthOfTextAtSize(s, 8), y: 41, size: 8, font: reg, color: MUTED }); }
  });
  return await pdf.save();
}

export function toBase64(bytes: Uint8Array) {
  let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
