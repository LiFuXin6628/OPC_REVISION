import "server-only";
import { Workbook } from "exceljs";
import { sheetHeaders, submissionRow } from "./submission-data";
import { screeningAnalytics } from "./analytics";
import { chartImage } from "./chart-image";
import type { Submission } from "@/types";

function rows(submissions: Submission[]) {
  return [sheetHeaders, ...submissions.map((student, index) => submissionRow({ ...student, id: index + 1 }))];
}

export function exportCsv(submissions: Submission[]) {
  return "\uFEFF" + rows(submissions).map(row => row.map(cell => {
    const value = String(cell);
    const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
}

export async function exportExcel(submissions: Submission[]) {
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet("Phieu sang loc", { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.addRows(rows(submissions));
    sheet.getRow(1).font = { bold: true };
    sheet.getRow(1).alignment = { wrapText: true, vertical: "middle" };
    sheet.getRow(1).height = 48;
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheetHeaders.length } };
    sheet.columns.forEach((column, index) => { column.width = index === 0 ? 7 : 26; });
  const dashboard = workbook.addWorksheet("Dashboard");
  dashboard.columns = Array.from({ length: 14 }, () => ({ width: 12 }));
  dashboard.addRow(["RE:VISION – Dashboard sàng lọc"]);
  dashboard.getRow(1).font = { size: 20, bold: true, color: { argb: "FF0B607A" } };
  const analytics = screeningAnalytics(submissions);
  dashboard.addRow(["Tổng phiếu", analytics.total, "Phiếu có dấu hiệu", analytics.flagged]);
  dashboard.addRow(["Phiếu có thị lực không kính", analytics.measured]);
  dashboard.addRow(["Xuất lúc", new Date().toISOString()]);
  dashboard.addRow(["Biểu đồ là ảnh tại thời điểm xuất. Số liệu đếm phiếu, gồm lần khám lại."]);
  let row = 7;
  for (const chart of analytics.charts) {
    const image = await chartImage(chart);
    const imageId = workbook.addImage({ base64: `data:image/png;base64,${image.buffer.toString("base64")}`, extension: "png" });
    dashboard.addImage(imageId, { tl: { col: 0, row: row - 1 }, ext: { width: 900, height: image.height } });
    row += Math.ceil(image.height / 20) + 1;
    dashboard.getCell(row, 1).value = chart.title;
    dashboard.getCell(row, 1).font = { bold: true };
    row++;
    for (const value of chart.values) {
      dashboard.mergeCells(row, 1, row, 8);
      dashboard.getCell(row, 1).value = value.label;
      dashboard.getCell(row, 1).alignment = { wrapText: true };
      dashboard.getRow(row).height = 32;
      dashboard.getCell(row, 10).value = value.count;
      row++;
    }
    row += 2;
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
