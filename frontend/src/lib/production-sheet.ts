import { jsPDF } from "jspdf";
import type { Order, OrderItem } from "@/types";

type RGB = [number, number, number];
const NAVY: RGB = [15, 23, 42];
const ORANGE: RGB = [234, 120, 40];
const BLUE: RGB = [37, 99, 235];
const GREY: RGB = [100, 110, 125];
const LIGHT: RGB = [243, 246, 250];
const LINE: RGB = [220, 225, 232];
const AMBER: RGB = [255, 247, 222];
const WHITE: RGB = [255, 255, 255];

const W = 595, H = 842, M = 36, CW = W - M * 2;
const TOP = 92, BOTTOM = H - 46;

async function loadImage(url: string) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const objUrl = URL.createObjectURL(await res.blob());
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = objUrl;
    });
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext("2d")?.drawImage(img, 0, 0);
    URL.revokeObjectURL(objUrl);
    return { data: c.toDataURL("image/png"), w: c.width, h: c.height };
  } catch {
    return null;
  }
}

function buildRoster(item: OrderItem) {
  const rows: { size: string; name: string; number: string }[] = [];
  if (item.sizeBreakdown?.length) {
    for (const s of item.sizeBreakdown) {
      const n = Math.max(s.qty, s.names?.length ?? 0, s.numbers?.length ?? 0);
      for (let i = 0; i < n; i++)
        rows.push({ size: s.size, name: s.names?.[i] ?? "", number: s.numbers?.[i] ?? "" });
    }
  } else {
    const n = Math.max(item.names?.length ?? 0, item.numbers?.length ?? 0);
    for (let i = 0; i < n; i++)
      rows.push({ size: item.size, name: item.names?.[i] ?? "", number: item.numbers?.[i] ?? "" });
  }
  return rows;
}

export async function downloadProductionSheet(order: Order) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  let y = TOP;

  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
  const ink = (c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
  const stroke = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2]);
  const font = (bold: boolean, size: number) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
  };

  const header = () => {
    fill(NAVY);
    doc.rect(0, 0, W, 66, "F");
    fill(ORANGE);
    doc.rect(0, 66, W, 4, "F");
    ink(WHITE);
    font(true, 20);
    doc.text("JERSEY FIT", M, 32);
    ink(ORANGE);
    font(true, 9);
    doc.text("PRODUCTION SHEET  ·  INTERNAL USE", M, 48);
    ink(WHITE);
    font(true, 15);
    doc.text(`#${order.id}`, W - M, 32, { align: "right" });
    font(false, 8.5);
    doc.text(
      `Placed ${new Date(order.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`,
      W - M, 48, { align: "right" },
    );
  };
  const newPage = () => {
    doc.addPage();
    header();
    y = TOP;
  };
  const ensure = (h: number) => {
    if (y + h > BOTTOM) newPage();
  };

  header();

  /* ---------- info cards ---------- */
  const cardW = (CW - 20) / 3;
  const cardH = 88;
  const card = (x: number, title: string, lines: string[]) => {
    fill(LIGHT);
    stroke(LINE);
    doc.roundedRect(x, y, cardW, cardH, 5, 5, "FD");
    ink(ORANGE);
    font(true, 7.5);
    doc.text(title, x + 10, y + 15);
    ink(NAVY);
    let ly = y + 29;
    lines.forEach((l, i) => {
      font(i === 0, i === 0 ? 10 : 8.5);
      (doc.splitTextToSize(l, cardW - 20) as string[]).forEach((w) => {
        if (ly < y + cardH - 4) doc.text(w, x + 10, ly);
        ly += 11;
      });
    });
  };
  const addr = order.address;
  card(M, "ORDER", [
    order.status,
    `Payment: ${order.paymentMethod} · ${order.payMode === "advance" ? "50% advance" : "Full"}`,
    `Items: ${order.items.length} · Pieces: ${order.items.reduce((s, i) => s + i.quantity, 0)}`,
  ]);
  card(M + cardW + 10, "CUSTOMER", [order.customerName, order.customerPhone, order.customerEmail]);
  card(M + (cardW + 10) * 2, "SHIP TO", [
    `${addr.city}, ${addr.state}`,
    `${addr.line}`,
    `PIN ${addr.pincode}${addr.company ? ` · ${addr.company}` : ""}`,
  ]);
  y += cardH + 20;

  /* ---------- items ---------- */
  for (let n = 0; n < order.items.length; n++) {
    const item = order.items[n]!;
    const custom = item.family === "customisable";
    const logo = custom && item.logoDataUrl ? await loadImage(item.logoDataUrl) : null;

    ensure(150);
    // banner
    fill(NAVY);
    doc.roundedRect(M, y, CW, 34, 5, 5, "F");
    fill(ORANGE);
    doc.rect(M, y, 5, 34, "F");
    ink(ORANGE);
    font(true, 7.5);
    doc.text(`ITEM ${n + 1} OF ${order.items.length}`, M + 16, y + 13);
    ink(WHITE);
    font(true, 11);
    doc.text((doc.splitTextToSize(item.productName, CW - 150) as string[])[0] ?? "", M + 16, y + 27);
    font(true, 18);
    doc.text(String(item.quantity), W - M - 14, y + 25, { align: "right" });
    font(false, 7);
    doc.text("PCS", W - M - 14, y + 11, { align: "right" });
    y += 46;

    // specs + logo
    const specW = custom ? CW - 112 : CW;
    const specs: [string, string][] = [
      ["Section", item.section],
      ["Category", `${item.category}${item.subCategory ? ` / ${item.subCategory}` : ""}`],
      ["Type", custom ? "Customisable" : "Readymade · no customisation"],
      ...(custom
        ? ([
            ["Print type", item.printType ?? "—"],
            ["Add-ons", item.addOns?.length ? item.addOns.join(", ") : "None"],
            ["Bulk discount", `${item.discountPct ?? 0}%`],
          ] as [string, string][])
        : []),
    ];
    const colW = specW / 2;
    const specTop = y;
    specs.forEach(([label, value], i) => {
      const cx = M + (i % 2) * colW;
      const cy = specTop + Math.floor(i / 2) * 30;
      ink(GREY);
      font(true, 7);
      doc.text(label.toUpperCase(), cx, cy + 8);
      ink(NAVY);
      font(false, 9.5);
      doc.text((doc.splitTextToSize(value, colW - 12) as string[])[0] ?? "", cx, cy + 20);
    });
    const specH = Math.ceil(specs.length / 2) * 30;

    if (custom) {
      const bx = W - M - 100;
      stroke(LINE);
      fill(LIGHT);
      doc.roundedRect(bx, specTop - 4, 100, 100, 5, 5, "FD");
      if (logo) {
        const s = Math.min(88 / logo.w, 88 / logo.h);
        doc.addImage(logo.data, "PNG", bx + (100 - logo.w * s) / 2, specTop - 4 + (100 - logo.h * s) / 2, logo.w * s, logo.h * s);
      } else {
        ink(GREY);
        font(false, 8);
        doc.text("No logo / design", bx + 50, specTop + 46, { align: "center" });
      }
    }
    y = specTop + Math.max(specH, custom ? 104 : 0) + 8;

    // size summary chips
    const sizes = item.sizeBreakdown?.length
      ? item.sizeBreakdown.map((s) => ({ size: s.size, qty: s.qty }))
      : [{ size: item.size, qty: item.quantity }];
    ensure(56);
    ink(GREY);
    font(true, 7.5);
    doc.text("SIZE BREAKDOWN", M, y + 6);
    y += 12;
    let cx = M;
    sizes.forEach((s) => {
      if (cx + 52 > W - M) { cx = M; y += 44; ensure(44); }
      stroke(BLUE);
      fill(WHITE);
      doc.roundedRect(cx, y, 48, 36, 5, 5, "FD");
      ink(GREY);
      font(true, 8);
      doc.text(s.size, cx + 24, y + 12, { align: "center" });
      ink(NAVY);
      font(true, 14);
      doc.text(String(s.qty), cx + 24, y + 29, { align: "center" });
      cx += 54;
    });
    y += 50;

    // roster
    const roster = custom ? buildRoster(item) : [];
    if (roster.length) {
      const cols = [34, 60, CW - 34 - 60 - 90, 90];
      const head = () => {
        fill(BLUE);
        doc.rect(M, y, CW, 18, "F");
        ink(WHITE);
        font(true, 8);
        doc.text("#", M + 8, y + 12);
        doc.text("SIZE", M + cols[0]! + 4, y + 12);
        doc.text("PLAYER NAME", M + cols[0]! + cols[1]! + 4, y + 12);
        doc.text("NUMBER", M + CW - 8, y + 12, { align: "right" });
        y += 18;
      };
      ensure(18 + 16 * 3 + 20);
      ink(GREY);
      font(true, 7.5);
      doc.text(`PLAYER ROSTER (${roster.length})`, M, y + 6);
      y += 12;
      head();
      roster.forEach((r, i) => {
        if (y + 16 > BOTTOM) { newPage(); head(); }
        if (i % 2 === 0) { fill(LIGHT); doc.rect(M, y, CW, 16, "F"); }
        ink(NAVY);
        font(false, 9);
        doc.text(String(i + 1), M + 8, y + 11);
        doc.text(r.size, M + cols[0]! + 4, y + 11);
        font(true, 9);
        doc.text(r.name || "—", M + cols[0]! + cols[1]! + 4, y + 11);
        doc.text(r.number || "—", M + CW - 8, y + 11, { align: "right" });
      });
      y += 16;
      stroke(LINE);
      doc.line(M, y, M + CW, y);
      y += 14;
    }

    if (item.rosterFile?.name) {
      ink(GREY);
      font(false, 8.5);
      doc.text(`Roster file attached: ${item.rosterFile.name}`, M, y + 4);
      y += 16;
    }

    // note
    if (item.note) {
      const lines = doc.splitTextToSize(item.note, CW - 24) as string[];
      const h = 24 + lines.length * 11;
      ensure(h + 6);
      fill(AMBER);
      stroke([240, 200, 110]);
      doc.roundedRect(M, y, CW, h, 5, 5, "FD");
      ink([160, 100, 10]);
      font(true, 7.5);
      doc.text("CUSTOMER NOTE", M + 12, y + 14);
      ink(NAVY);
      font(false, 9);
      lines.forEach((l, i) => doc.text(l, M + 12, y + 27 + i * 11));
      y += h + 12;
    }
    y += 10;
  }

  /* ---------- checklist ---------- */
  ensure(130);
  ink(NAVY);
  font(true, 10);
  doc.text("PRODUCTION CHECKLIST", M, y + 6);
  y += 16;
  const steps = ["Artwork approved", "Printing", "Cut & stitch", "Quality check", "Packing"];
  const sw = (CW - (steps.length - 1) * 8) / steps.length;
  steps.forEach((s, i) => {
    const x = M + i * (sw + 8);
    stroke(LINE);
    doc.roundedRect(x, y, sw, 52, 5, 5, "S");
    stroke(NAVY);
    doc.rect(x + 8, y + 9, 10, 10, "S");
    ink(NAVY);
    font(true, 8);
    doc.text(s, x + 24, y + 17);
    ink(GREY);
    font(false, 7);
    doc.text("Done by: ________", x + 8, y + 36);
    doc.text("Date: __________", x + 8, y + 46);
  });
  y += 70;
  ensure(40);
  stroke(GREY);
  doc.line(M, y + 24, M + 180, y + 24);
  doc.line(W - M - 180, y + 24, W - M, y + 24);
  ink(GREY);
  font(false, 8);
  doc.text("Production supervisor", M, y + 36);
  doc.text("Quality inspector", W - M, y + 36, { align: "right" });

  /* ---------- footer on every page ---------- */
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    stroke(LINE);
    doc.line(M, H - 34, W - M, H - 34);
    ink(GREY);
    font(false, 7.5);
    doc.text(`Jersey Fit · Production sheet · Order ${order.id} · Internal use only`, M, H - 20);
    doc.text(`Page ${p} of ${pages}`, W - M, H - 20, { align: "right" });
  }

  doc.save(`${order.id}-production-sheet.pdf`);
}