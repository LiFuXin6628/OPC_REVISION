import "server-only";
import sharp from "sharp";
import type { ChartSeries } from "./analytics";

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export async function chartImage(chart: ChartSeries) {
  const max = Math.max(1, ...chart.values.map(value => value.count));
  const height = Math.max(150, 90 + chart.values.length * 64);
  const content = chart.values.map((value, i) => {
    const y = 75 + i * 64;
    const lines = value.label.match(/.{1,65}(?:\s|$)|.{1,65}/g) ?? [value.label];
    return `<text x="24" y="${y}" font-size="15" fill="#15383e">${lines.slice(0, 2).map((line, j) => `<tspan x="24" dy="${j ? 17 : 0}">${escape(line.trim())}</tspan>`).join("")}</text>
      <rect x="24" y="${y + 25}" width="760" height="9" rx="4" fill="#eef9fa"/>
      <rect x="24" y="${y + 25}" width="${760 * value.count / max}" height="9" rx="4" fill="#0b607a"/>
      <text x="850" y="${y + 30}" font-size="16" text-anchor="end" fill="#0b607a">${value.count}</text>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${height}"><rect width="900" height="${height}" fill="white"/><g font-family="sans-serif"><text x="24" y="35" font-size="23" font-weight="bold" fill="#0b607a">${escape(chart.title)}</text>${content || '<text x="24" y="90" fill="#15383e">Chưa có dữ liệu</text>'}</g></svg>`;
  return { buffer: await sharp(Buffer.from(svg)).png().toBuffer(), height };
}
