/**
 * Colourful Excel (.xlsx) export used by every "Download Excel" button
 * in the admin panel. Built on exceljs, loaded only when a user clicks
 * the button so it does not slow down the first page load.
 */

export type ExcelValue = string | number | boolean | Date | null | undefined;
export type ExcelCellType = "text" | "number" | "money" | "percent" | "date" | "datetime" | "status";

export interface ExcelColumn<T> {
  header: string;
  value: (row: T) => ExcelValue;
  type?: ExcelCellType | undefined;
  /** Column width in characters. Calculated from the content when left out. */
  width?: number | undefined;
  /** Adds a SUM in the totals row at the bottom of the sheet. */
  total?: boolean | undefined;
}

export interface ExcelExportOptions<T> {
  /** Short name used in the file name, e.g. "orders" -> jersey-fit-orders-2026-12-12.xlsx */
  fileName: string;
  /** Title printed in the coloured banner at the top of the sheet. */
  title: string;
  /** Extra line under the title, e.g. which filters were used. */
  subtitle?: string | undefined;
  sheetName?: string | undefined;
  columns: ExcelColumn<T>[];
  rows: T[];
}

// Brand colours (ARGB). Change these to restyle every sheet at once.
const COLORS = {
  titleFill: "FF1E3A8A", // deep blue banner
  titleFont: "FFFFFFFF",
  subtitleFill: "FFDBEAFE",
  subtitleFont: "FF1E3A8A",
  headerFill: "FF2563EB", // header row
  headerFont: "FFFFFFFF",
  bandFill: "FFF1F5F9", // every second data row
  border: "FFCBD5E1",
  totalFill: "FFFEF3C7",
  totalFont: "FF92400E",
};

// Background / text colour for status-like cells.
const STATUS_COLORS: Record<string, { fill: string; font: string }> = {
  placed: { fill: "FFFEF3C7", font: "FF92400E" },
  packed: { fill: "FFE0E7FF", font: "FF3730A3" },
  shipped: { fill: "FFDBEAFE", font: "FF1E40AF" },
  "out for delivery": { fill: "FFCFFAFE", font: "FF155E75" },
  delivered: { fill: "FFDCFCE7", font: "FF166534" },
  collected: { fill: "FFDCFCE7", font: "FF166534" },
  pending: { fill: "FFFFEDD5", font: "FF9A3412" },
  active: { fill: "FFDCFCE7", font: "FF166534" },
  paused: { fill: "FFF1F5F9", font: "FF475569" },
  expired: { fill: "FFFEE2E2", font: "FF991B1B" },
  positive: { fill: "FFDCFCE7", font: "FF166534" },
  neutral: { fill: "FFF1F5F9", font: "FF475569" },
  "needs attention": { fill: "FFFEE2E2", font: "FF991B1B" },
  customisable: { fill: "FFEDE9FE", font: "FF5B21B6" },
  readymade: { fill: "FFCCFBF1", font: "FF115E59" },
};

const NUM_FMT: Partial<Record<ExcelCellType, string>> = {
  money: '"₹"#,##0',
  number: "#,##0",
  percent: '0"%"',
    date: "dd-mmm-yyyy",
  datetime: "dd-mmm-yyyy h:mm AM/PM",
};

function toCellValue(value: ExcelValue, type: ExcelCellType | undefined) {
  if (value === null || value === undefined || value === "") return null;
    if (type === "date" || type === "datetime") {
    const date = value instanceof Date ? value : new Date(String(value));
    if (Number.isNaN(date.getTime())) return String(value);
    return new Date(date.getTime() + 330 * 60 * 1000);
  }
  if (type === "money" || type === "number" || type === "percent") {
    const num = typeof value === "number" ? value : Number(value);
    return Number.isFinite(num) ? num : String(value);
  }
  return value;
}

function displayLength(value: unknown, type: ExcelCellType | undefined) {
  if (value === null || value === undefined) return 0;
   if (type === "date") return 12;
  if (type === "datetime") return 20;
  if (type === "money") return String(Math.round(Number(value))).length + 4;
  return String(value).length;
}

function columnLetter(index: number) {
  let n = index;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor); // Firefox needs the link in the page
  anchor.click();
  anchor.remove();
  // Revoking straight away can cancel the download in some browsers.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function buildWorkbook<T>(options: ExcelExportOptions<T>) {
  const { default: ExcelJS } = await import("exceljs");
  const { columns, rows } = options;
  const colCount = Math.max(1, columns.length);
  const lastCol = columnLetter(colCount);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Jersey Fit Admin";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet((options.sheetName ?? options.title).slice(0, 31), {
    views: [{ state: "frozen", ySplit: 3 }], // title, subtitle and header stay visible
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  // Row 1: coloured title banner
  sheet.mergeCells(`A1:${lastCol}1`);
  const title = sheet.getCell("A1");
  title.value = options.title;
  title.font = { bold: true, size: 16, color: { argb: COLORS.titleFont } };
  title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.titleFill } };
  title.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(1).height = 30;

  // Row 2: when it was generated and how many records
  sheet.mergeCells(`A2:${lastCol}2`);
  const subtitle = sheet.getCell("A2");
  const generated = new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  subtitle.value = [options.subtitle, `${rows.length} records`, `Generated ${generated}`]
    .filter(Boolean)
    .join("  ·  ");
  subtitle.font = { italic: true, size: 10, color: { argb: COLORS.subtitleFont } };
  subtitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.subtitleFill } };
  subtitle.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(2).height = 20;

  // Row 3: header
  const header = sheet.getRow(3);
  columns.forEach((column, index) => {
    const cell = header.getCell(index + 1);
    cell.value = column.header;
    cell.font = { bold: true, color: { argb: COLORS.headerFont } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.headerFill } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = { bottom: { style: "medium", color: { argb: COLORS.titleFill } } };
  });
  header.height = 24;

  // Data rows with banding, number formats and status colours
  const widths = columns.map((column) => column.header.length + 2);
  rows.forEach((row, rowIndex) => {
    const excelRow = sheet.getRow(rowIndex + 4);
    columns.forEach((column, colIndex) => {
      const value = toCellValue(column.value(row), column.type);
      const cell = excelRow.getCell(colIndex + 1);
      cell.value = value as never;
      const fmt = column.type ? NUM_FMT[column.type] : undefined;
      if (fmt) cell.numFmt = fmt;
      cell.border = {
        top: { style: "thin", color: { argb: COLORS.border } },
        bottom: { style: "thin", color: { argb: COLORS.border } },
        left: { style: "thin", color: { argb: COLORS.border } },
        right: { style: "thin", color: { argb: COLORS.border } },
      };
      const numeric =
        column.type === "money" || column.type === "number" || column.type === "percent";
      cell.alignment = {
        vertical: "middle",
        horizontal: numeric ? "right" : "left",
        indent: numeric ? 0 : 1,
      };

      const status =
        column.type === "status" ? STATUS_COLORS[String(value ?? "").toLowerCase()] : undefined;
      if (status) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: status.fill } };
        cell.font = { bold: true, color: { argb: status.font } };
        cell.alignment = { vertical: "middle", horizontal: "center" };
      } else if (rowIndex % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.bandFill } };
      }
      widths[colIndex] = Math.max(widths[colIndex] ?? 0, displayLength(value, column.type) + 2);
    });
  });

  // Totals row
  if (rows.length > 0 && columns.some((column) => column.total)) {
    const first = 4;
    const last = rows.length + 3;
    const totalRow = sheet.getRow(last + 1);
    columns.forEach((column, index) => {
      const cell = totalRow.getCell(index + 1);
      const col = columnLetter(index + 1);
      if (index === 0) cell.value = "TOTAL";
      if (column.total) {
        cell.value = { formula: `SUM(${col}${first}:${col}${last})` };
        const fmt = column.type ? NUM_FMT[column.type] : undefined;
        if (fmt) cell.numFmt = fmt;
        cell.alignment = { horizontal: "right" };
      }
      cell.font = { bold: true, color: { argb: COLORS.totalFont } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.totalFill } };
      cell.border = { top: { style: "double", color: { argb: COLORS.totalFont } } };
    });
    totalRow.height = 22;
  }

  columns.forEach((column, index) => {
    sheet.getColumn(index + 1).width =
      column.width ?? Math.min(Math.max(widths[index] ?? 10, 10), 50);
  });

  // Filter arrows on the header row
  if (rows.length > 0) {
    sheet.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: rows.length + 3, column: colCount },
    };
  }

  return workbook;
}

export async function downloadExcel<T>(options: ExcelExportOptions<T>) {
  const workbook = await buildWorkbook(options);
  const buffer = await workbook.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 10);
  saveFile(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `jersey-fit-${options.fileName}-${stamp}.xlsx`,
  );
}