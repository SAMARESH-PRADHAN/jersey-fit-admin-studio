import { jsPDF } from "jspdf";
import type { Order as AdminOrder } from "@/types";

type PrintTypeStr = string;
interface InvoiceItem {
  id: string; productId: string; name: string; code: string; image: string;
  unitPrice: number; printType: PrintTypeStr; printCategories: string[];
  logo?: string; rosterName?: string;
  sizes: { size: string; qty: number }[];
  rows: { key: string; size: string; name: string; number: string }[];
  note: string; totalQty: number; lineTotal: number;
  discountPct?: number; productSubtotal?: number; discountAmount?: number;
  printTotal?: number; perPiece?: number;
}
export interface InvoiceOrder {
  id: string; date: string; items: InvoiceItem[];
  address: { id: string; name: string; phone: string; pincode: string; house: string;
    city: string; state: string; isDefault: boolean; company?: string; gstin?: string };
  payment: string; payMode?: "full" | "advance"; amountPaid?: number; balancePaid?: boolean;
  subtotal: number; discount: number; coupon?: string; gst: number; total: number;
}
type Order = InvoiceOrder;

/** Converts an admin (database) order into the storefront invoice shape. */
export function toInvoiceOrder(o: AdminOrder): InvoiceOrder {
  const base = o.items.map((it) => {
    const productSub = it.unitPrice * it.quantity;
    const pct = Number(it.discountPct ?? 0);
    return { it, productSub, disc: Math.round((productSub * pct) / 100), pct };
  });
  const sumProduct = base.reduce((s, b) => s + b.productSub, 0);
  const totalPrint = Math.max(0, o.subtotal - sumProduct);
  const printable = base.filter(
    (b) => b.it.family === "customisable" && b.it.printType !== "No Print" && b.it.addOns?.length,
  );
  const printableQty = printable.reduce((s, b) => s + b.it.quantity, 0);

  const items: InvoiceItem[] = base.map(({ it, productSub, disc, pct }, idx) => {
    const isPrintable = printable.includes(base[idx]!);
    const printTotal =
      isPrintable && printableQty ? Math.round((totalPrint * it.quantity) / printableQty) : 0;
    const lineTotal = productSub - disc + printTotal;
    const sizes = it.sizeBreakdown?.length
      ? it.sizeBreakdown.map((s) => ({ size: s.size, qty: s.qty }))
      : [{ size: it.size, qty: it.quantity }];
    const rows = (it.sizeBreakdown ?? []).flatMap((s) =>
      Array.from({ length: Math.max(s.names?.length ?? 0, s.numbers?.length ?? 0) }, (_, i) => ({
        key: `${s.size}-${i}`, size: s.size, name: s.names?.[i] ?? "", number: s.numbers?.[i] ?? "",
      })),
    );
    return {
      id: `${o.id}-${idx}`,
      productId: it.productId,
      name: it.productName,
      code: it.productId,
      image: "",
      unitPrice: it.unitPrice,
      printType: it.printType ?? "No Print",
      printCategories: it.addOns ?? [],
      ...(it.logoDataUrl ? { logo: it.logoDataUrl } : {}),
      ...(it.rosterFile?.name ? { rosterName: it.rosterFile.name } : {}),
      sizes, rows,
      note: it.note ?? "",
      totalQty: it.quantity,
      lineTotal,
      discountPct: pct,
      productSubtotal: productSub,
      discountAmount: disc,
      printTotal,
      perPiece: it.quantity ? Math.round(lineTotal / it.quantity) : 0,
    };
  });

  const tierDiscount = items.reduce((s, i) => s + (i.discountAmount ?? 0), 0);
  return {
    id: o.id,
    date: o.createdAt,
    items,
    address: {
      id: "adr", name: o.customerName, phone: o.customerPhone,
      house: o.address.line, city: o.address.city, state: o.address.state,
      pincode: o.address.pincode, isDefault: true,
      ...(o.address.company ? { company: o.address.company } : {}),
      ...(o.address.gstin ? { gstin: o.address.gstin } : {}),
    },
    payment: o.paymentMethod,
    payMode: o.payMode,
    amountPaid: o.amountPaid,
    balancePaid: o.balancePaid === 0,
    subtotal: o.subtotal - tierDiscount,            // storefront subtotal is after bulk discount
    discount: Math.max(0, o.discount - tierDiscount), // coupon only
    ...(o.coupon ? { coupon: o.coupon } : {}),
    gst: o.gst,
    total: o.total,
  };
}

/* ───────── EDIT THESE WITH REAL COMPANY DETAILS ───────── */
const SELLER = {
  name: "Arrheniux Enterprises",
  tagline: "Factory-Direct Custom Appare",
  address: "Plot No. 88 Niladrivihar, Chandrasekharapur, Bhubaneswar, 751016", // ← real registered address
  state: "Odisha", // ← state of registration (decides CGST+SGST vs IGST)
  gstin: " 21BLBPB7509J1ZI", // ← real GSTIN
  website: "www.arrheniux.com", // ← real website
  logo: "/arrhenius-logo.png",
};
const BRAND = {
  name: "Jersifit",
  line: "A child brand of Arrheniux Enterprises",
  email: "jersifitofficials@gmail.com",
  phone: "+91 97776 24205",
  logo: "/Logo.png",
};
const GST_PCT = 5;
// One common HSN code for all invoice items
const HSN_SAC_CODE = " 61099010";
/* ───────────────────────────────────────────────────────── */

type RGB = [number, number, number];
const NAVY: RGB = [17, 24, 39];
const ORANGE: RGB = [234, 120, 40];
const GREY: RGB = [100, 110, 125];
const LIGHT: RGB = [245, 247, 250];
const LINE: RGB = [220, 225, 232];

const M = 40; // page margin
const W = 595;
const H = 842;
const CW = W - M * 2;

const money = (n: number) =>
  "Rs. " + (Math.round(n * 100) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Loads a public image as a data URL (PNG/JPG only) with its natural size. */
async function loadImage(url: string): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
    const dim = await new Promise<{ w: number; h: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = reject;
      img.src = data;
    });
    return { data, ...dim };
  } catch {
    return null;
  }
}

function drawLogo(doc: jsPDF, img: { data: string; w: number; h: number } | null, x: number, y: number, maxW: number, maxH: number) {
  if (!img) return 0;
  const scale = Math.min(maxW / img.w, maxH / img.h);
  const w = img.w * scale;
  const h = img.h * scale;
  try {
    doc.addImage(img.data, x, y + (maxH - h) / 2, w, h);
  } catch {
    return 0;
  }
  return w;
}

/** Draw a subtle Jersey Fit watermark behind invoice content. */

/** Draw a subtle Jersey Fit watermark behind invoice content. */
function drawWatermark(
  doc: jsPDF,
  img: { data: string; w: number; h: number } | null
) {
  if (!img) return;

  const maxW = 450;
  const maxH = 450;
  const scale = Math.min(maxW / img.w, maxH / img.h);
  const w = img.w * scale;
  const h = img.h * scale;

  try {
    doc.saveGraphicsState();

    // Set subtle watermark transparency
    doc.setGState(
      doc.GState({ opacity: 0.055 })
    );

    doc.addImage(
      img.data,
      "PNG",
      (W - w) / 2,
      (H - h) / 2,
      w,
      h
    );

    doc.restoreGraphicsState();
  } catch {
    // Continue generating invoice if watermark fails.
  }
}


/** Amount in words, Indian numbering. */
function inWords(num: number): string {
  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
    "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  const two = (n: number): string => {
    if (n < 20) return a[n] ?? "";
    const tens = b[Math.floor(n / 10)] ?? "";
    const unit = n % 10 ? " " + (a[n % 10] ?? "") : "";
    return tens + unit;
  };

  const three = (n: number): string => {
    if (n >= 100) {
      const hundreds = (a[Math.floor(n / 100)] ?? "") + " Hundred";
      return hundreds + (n % 100 ? " " + two(n % 100) : "");
    }
    return two(n);
  };

  const n = Math.round(num);
  if (n === 0) return "Zero Rupees Only";

  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thou = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  if (crore) parts.push(three(crore) + " Crore");
  if (lakh) parts.push(three(lakh) + " Lakh");
  if (thou) parts.push(three(thou) + " Thousand");
  if (rest) parts.push(three(rest));

  return parts.join(" ") + " Rupees Only";
}
/** Makes near-white pixels transparent so only the logo artwork remains. */
async function removeLightBackground(
  img: { data: string; w: number; h: number },
  threshold = 235
): Promise<{ data: string; w: number; h: number }> {
  try {
    const el = new Image();
    await new Promise<void>((resolve, reject) => {
      el.onload = () => resolve();
      el.onerror = reject;
      el.src = img.data;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.w;
    canvas.height = img.h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return img;
    ctx.drawImage(el, 0, 0);
    const imageData = ctx.getImageData(0, 0, img.w, img.h);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
  const r = d[i] ?? 0;
  const g = d[i + 1] ?? 0;
  const b = d[i + 2] ?? 0;
  if (r >= threshold && g >= threshold && b >= threshold) {
    d[i + 3] = 0; // make transparent
  }
}
    ctx.putImageData(imageData, 0, 0);
    return { data: canvas.toDataURL("image/png"), w: img.w, h: img.h };
  } catch {
    return img;
  }
}
export async function downloadInvoice(order: Order) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
 const [parentLogo, brandLogoRaw] = await Promise.all([loadImage(SELLER.logo), loadImage(BRAND.logo)]);
const brandLogo = brandLogoRaw ? await removeLightBackground(brandLogoRaw) : null;
drawWatermark(doc, brandLogo);
  const a = order.address;
  const isB2B = !!(a.company && a.gstin);
  const intraState = (a.state ?? "").trim().toLowerCase() === SELLER.state.trim().toLowerCase();

  const taxable = Math.max(0, order.subtotal - order.discount);
  const gstAmt = order.gst;
  const paid = order.payMode === "advance" && !order.balancePaid ? (order.amountPaid ?? Math.round(order.total / 2)) : order.total;
  const due = Math.max(0, order.total - paid);

  const setFill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
  const setText = (c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
  const setDraw = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2]);

 /* ───────── HEADER ───────── */
setText(NAVY);

// Arrheniux logo, then its text sits tight against it
const logoW = drawLogo(doc, parentLogo, M, 12, 90, 50);
const tx = M + logoW + 6; // small gap = text feels attached to the logo

doc.setFont("helvetica", "bold");
doc.setFontSize(15);
doc.text(SELLER.name, tx, 26);

doc.setFont("helvetica", "normal");
doc.setFontSize(8);
setText(GREY);
doc.text(SELLER.tagline, tx, 38);

setText(NAVY);
doc.text(`Phone: ${BRAND.phone}`, tx, 50);
doc.text(`Email: ${BRAND.email}`, tx, 61);

// Jersey Fit logo: top-right corner
const bMaxW = 90;
const bMaxH = 50;
let bw = 0;
if (brandLogo) {
  const s = Math.min(bMaxW / brandLogo.w, bMaxH / brandLogo.h);
  bw = brandLogo.w * s;
  drawLogo(doc, brandLogo, W - M - bw, 12, bMaxW, bMaxH);
}

// Invoice title: sits to the left of the logo
const titleRight = W - M - bw - 14;
doc.setFont("helvetica", "bold");
doc.setFontSize(14);
setText(NAVY);
doc.text(isB2B ? "TAX INVOICE (B2B)" : "TAX INVOICE", titleRight, 40, { align: "right" });
doc.setFont("helvetica", "normal");
doc.setFontSize(7.5);
setText(GREY);
doc.text("Original for Recipient", titleRight, 53, { align: "right" });

// Normal full-width divider (no gap now)
setDraw(LINE);
doc.setLineWidth(0.8);
doc.line(M, 85, W - M, 85);

  /* ───────── INVOICE META + PARTIES ───────── */
  let y = 115;
  const boxH = 108;
  const colW = (CW - 20) / 3;

  const box = (x: number, title: string, lines: Array<{ t: string; bold?: boolean }>) => {
    setDraw(LINE);
doc.setLineWidth(0.6);
doc.roundedRect(x, y, colW, boxH, 4, 4, "S");
    setText(ORANGE);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(title.toUpperCase(), x + 10, y + 16);
    setText(NAVY);
    let ly = y + 30;
    lines.forEach((l) => {
      doc.setFont("helvetica", l.bold ? "bold" : "normal");
      doc.setFontSize(l.bold ? 9.5 : 8.5);
      const wrapped = doc.splitTextToSize(l.t, colW - 20) as string[];
      wrapped.forEach((w) => {
        if (ly < y + boxH - 4) doc.text(w, x + 10, ly);
        ly += 11;
      });
    });
  };

  box(M, "Invoice details", [
    { t: `Order ID: ${order.id}`, bold: true },
    { t: `Date: ${new Date(order.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}` },
    { t: `Payment: ${order.payment}` },
    { t: order.payMode === "advance" ? "Mode: 50% Advance" : "Mode: Full payment" },
    { t: `Place of supply: ${a.state}` },
  ]);
  box(M + colW + 10, "Bill to", [
    { t: isB2B ? String(a.company) : a.name, bold: true },
    ...(isB2B ? [{ t: `GSTIN: ${a.gstin}` }, { t: `Attn: ${a.name}` }] : []),
    { t: `Ph: ${a.phone}` },
    { t: `${a.house}, ${a.city}, ${a.state} - ${a.pincode}` },
  ]);
  box(M + (colW + 10) * 2, "Sold by", [
    { t: SELLER.name, bold: true },
    { t: `Brand: ${BRAND.name}` },
    { t: SELLER.address },
    { t: `GSTIN: ${SELLER.gstin}` },
    { t: `${BRAND.email} | ${BRAND.phone}` },
  ]);
  y += boxH + 18;

  /* ───────── ITEMS TABLE ───────── */
  const cols = { no: 22, desc: 205, qty: 34, rate: 58, disc: 56, print: 58, amt: 82 }; // = 515
  const x0 = M;
  const xs = {
    no: x0,
    desc: x0 + cols.no,
    qty: x0 + cols.no + cols.desc,
    rate: x0 + cols.no + cols.desc + cols.qty,
    disc: x0 + cols.no + cols.desc + cols.qty + cols.rate,
    print: x0 + cols.no + cols.desc + cols.qty + cols.rate + cols.disc,
    amt: x0 + cols.no + cols.desc + cols.qty + cols.rate + cols.disc + cols.print,
  };

  const tableHeader = () => {
     setDraw(NAVY);
  doc.setLineWidth(0.8);
  doc.rect(M, y, CW, 22, "S");      // was "F" with NAVY fill
  setText(NAVY); 
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("#", xs.no + 6, y + 14);
    doc.text("ITEM DESCRIPTION", xs.desc + 4, y + 14);
    doc.text("QTY", xs.qty + cols.qty - 4, y + 14, { align: "right" });
    doc.text("RATE", xs.rate + cols.rate - 4, y + 14, { align: "right" });
    doc.text("BULK DISC.", xs.disc + cols.disc - 4, y + 14, { align: "right" });
    doc.text("PRINTING", xs.print + cols.print - 4, y + 14, { align: "right" });
    doc.text("TAXABLE AMT", xs.amt + cols.amt - 4, y + 14, { align: "right" });
    y += 22;
  };
 const newPage = () => {
  doc.addPage();
  drawWatermark(doc, brandLogo);
  y = 50;
  tableHeader();
};
  tableHeader();

  order.items.forEach((it, idx) => {
    const qty = it.totalQty;
    const productSub = it.productSubtotal ?? it.unitPrice * qty;
    const rate = qty ? productSub / qty : it.unitPrice;
    const discAmt = it.discountAmount ?? 0;
    const printAmt = it.printTotal ?? Math.max(0, it.lineTotal - (productSub - discAmt));

   const detail: string[] = [];

detail.push(`Product Code: ${it.code}`);

detail.push(`Print: ${it.printType}`);
    if (it.printCategories.length) detail.push(`Add-ons: ${it.printCategories.join(", ")}`);
    detail.push(`Sizes: ${it.sizes.map((s) => `${s.size} x ${s.qty}`).join(", ")}`);
    if (it.rows.length) detail.push(`Personalisation: ${it.rows.length} player name/number entries`);
    if (it.rosterName) detail.push(`Roster file: ${it.rosterName}`);
    if (it.logo) detail.push("Customer logo/design: attached");
    if (it.discountPct) detail.push(`Bulk discount applied: ${it.discountPct}%`);
    if (it.note) detail.push(`Note: ${it.note}`);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    const nameLines = doc.splitTextToSize(it.name, cols.desc - 8) as string[];
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    const detailLines = detail.flatMap((d) => doc.splitTextToSize(d, cols.desc - 8) as string[]);
    const rowH = Math.max(30, 10 + nameLines.length * 11 + detailLines.length * 9.5 + 6);

    if (y + rowH > H - 150) newPage();

    // if (idx % 2 === 0) {
    //   setFill(LIGHT);
    //   doc.rect(M, y, CW, rowH, "F");
    // }
    setText(NAVY);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text(String(idx + 1), xs.no + 6, y + 14);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    nameLines.forEach((l, i) => doc.text(l, xs.desc + 4, y + 14 + i * 11));
    setText(GREY);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    detailLines.forEach((l, i) => doc.text(l, xs.desc + 4, y + 14 + nameLines.length * 11 + 2 + i * 9.5));

    setText(NAVY);
    doc.setFontSize(8.5);
    doc.text(String(qty), xs.qty + cols.qty - 4, y + 14, { align: "right" });
    doc.text(money(rate), xs.rate + cols.rate - 4, y + 14, { align: "right" });
    doc.text(discAmt ? "- " + money(discAmt) : "-", xs.disc + cols.disc - 4, y + 14, { align: "right" });
    doc.text(printAmt ? money(printAmt) : "-", xs.print + cols.print - 4, y + 14, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(money(it.lineTotal), xs.amt + cols.amt - 4, y + 14, { align: "right" });

    setDraw(LINE);
    doc.line(M, y + rowH, M + CW, y + rowH);
    y += rowH;
  });

  /* ───────── TOTALS ───────── */
  if (y > H - 270) newPage();
  y += 14;

  const tx0 = M + CW - 230;
  const trow = (label: string, value: string, bold = false, color: RGB = NAVY) => {
    setText(color);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 10 : 9);
    doc.text(label, tx0, y);
    doc.text(value, M + CW - 4, y, { align: "right" });
    y += 15;
  };


  // right: totals
  trow("Items subtotal", money(order.subtotal));
  if (order.discount) trow(`Coupon discount${order.coupon ? ` (${order.coupon})` : ""}`, "- " + money(order.discount), false, [22, 130, 70]);
  trow("Taxable value", money(taxable));
  if (intraState) {
    trow(`CGST @ ${GST_PCT / 2}%`, money(gstAmt / 2));
    trow(`SGST @ ${GST_PCT / 2}%`, money(gstAmt / 2));
  } else {
    trow(`IGST @ ${GST_PCT}%`, money(gstAmt));
  }
  y += 2;
 setDraw(NAVY);
doc.setLineWidth(0.8);
  doc.roundedRect(tx0 - 8, y - 12, 238, 26, 4, 4, "S");
  setText(NAVY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("GRAND TOTAL", tx0, y + 5)
  doc.text(money(order.total), M + CW - 4, y + 5, { align: "right" });
  y += 30;
 
  trow("Amount paid", money(paid), false, [22, 130, 70]);

  if (due > 0) {
    trow("Balance due on dispatch", money(due), true, [200, 70, 30]);
  } else {
    trow("Balance due", "Nil (fully paid)", false, GREY);
  }

  // Amount in words - directly below Grand Total section
  y += 8;

  const amountWords = doc.splitTextToSize(
    inWords(order.total),
    218
  ) as string[];

  const wordsBoxH = 22 + amountWords.length * 10;

  setFill(LIGHT);
  setDraw(LINE);
  doc.roundedRect(
    tx0 - 8,
    y - 5,
    238,
    wordsBoxH,
    4,
    4,
    "FD"
  );

  setText(ORANGE);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("TOTAL AMOUNT IN WORDS", tx0, y + 8);

  setText(NAVY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);

  amountWords.forEach((line, index) => {
    doc.text(line, tx0, y + 21 + index * 10);
  });

 y += wordsBoxH + 6;

// Common HSN/SAC box (transparent, same width as words box)
setDraw(LINE);
doc.setLineWidth(0.6);
doc.roundedRect(tx0 - 8, y - 5, 238, 22, 4, 4, "S");
setText(ORANGE);
doc.setFont("helvetica", "bold");
doc.setFontSize(7.5);
doc.text("HSN/SAC CODE (ALL ITEMS)", tx0, y + 9);
setText(NAVY);
doc.setFontSize(8.5);
doc.text(HSN_SAC_CODE.trim(), M + CW - 4, y + 9, { align: "right" });

y += 22 + 5;


  
  
/* ───────── TERMS & SIGNATURE: SIDE BY SIDE AT PAGE END ───────── */

const terms = [
  "1. Goods once printed/customised are non-returnable except for manufacturing defects reported within 48 hours of delivery.",
  "2. We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.",
  `3. ${BRAND.name} is a brand of ${SELLER.name}. All invoices are issued by ${SELLER.name} (GSTIN ${SELLER.gstin.trim()}).`,
  "4. Subject to the jurisdiction of the courts at the seller's registered city.",
];

// Layout dimensions
const termsWidth = 345;
const signatureWidth = CW - termsWidth - 15;
const signatureX = M + termsWidth + 15;
const termLineHeight = 10;

// Prepare terms text for the left column
doc.setFont("helvetica", "normal");
doc.setFontSize(7);

const termLines = terms.flatMap((term) =>
  doc.splitTextToSize(term, termsWidth) as string[]
);

// Calculate the required height dynamically
const termsHeadingHeight = 14;
const termsContentHeight = termLines.length * termLineHeight;
const termsBlockHeight =
  termsHeadingHeight + 7 + termsContentHeight;

const signatureBlockHeight = 65;

const sectionHeight = Math.max(
  termsBlockHeight,
  signatureBlockHeight
);

// Keep the section at the bottom of the final page,
// above the footer.
const footerTop = H - 34;
const bottomGap = 16;

const sectionTop =
  footerTop - bottomGap - sectionHeight;

// If there isn't enough space after the totals,
// create a clean final page.
if (y + 15 > sectionTop - 8) {
  doc.addPage();
  drawWatermark(doc, brandLogo);
}

// Draw a separator above both columns
setDraw(LINE);
doc.setLineWidth(0.8);
doc.line(M, sectionTop - 10, W - M, sectionTop - 10);

// LEFT COLUMN: TERMS & CONDITIONS
let termsY = sectionTop;

setText(NAVY);
doc.setFont("helvetica", "bold");
doc.setFontSize(9);
doc.text("TERMS & CONDITIONS", M, termsY);

termsY += 20;

setText(GREY);
doc.setFont("helvetica", "normal");
doc.setFontSize(7);

termLines.forEach((line) => {
  doc.text(line, M, termsY);
  termsY += termLineHeight;
});

// RIGHT COLUMN: AUTHORISED SIGNATORY
const signHeadingY = sectionTop;

setText(NAVY);
doc.setFont("helvetica", "bold");
doc.setFontSize(9);

doc.text(
  `For ${SELLER.name}`,
  W - M,
  signHeadingY,
  { align: "right" }
);

// Signature line
const signatureLineY = signHeadingY + 42;

setDraw(LINE);
doc.setLineWidth(0.8);

doc.line(
  signatureX,
  signatureLineY,
  W - M,
  signatureLineY
);

// Signature label
setText(GREY);
doc.setFont("helvetica", "normal");
doc.setFontSize(7.5);

doc.text(
  "Authorised Signatory",
  W - M,
  signatureLineY + 13,
  { align: "right" }
);


  /* ───────── FOOTER ON EVERY PAGE ───────── */
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    setFill(NAVY);
    doc.rect(0, H - 34, W, 34, "F");
    setText([255, 255, 255]);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text(`${BRAND.name} - a brand of ${SELLER.name}  |  ${SELLER.website}  |  ${BRAND.email}`, M, H - 18);
    doc.text("This is a computer-generated invoice.", M, H - 8);
    doc.text(`Page ${p} of ${pages}`, W - M, H - 14, { align: "right" });
  }

  doc.save(`Jersifit-Invoice-${order.id}.pdf`);
}