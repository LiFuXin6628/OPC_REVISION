import { combinedSymptomLabels as symptoms } from "./constants";
import type { Submission } from "@/types";

export type ChartSeries = { title: string; unit: string; values: { label: string; count: number }[] };

export function screeningAnalytics(submissions: Submission[]) {
  const countBy = (key: "grade" | "surveyDate") => {
    const counts = new Map<string, number>();
    for (const row of submissions) counts.set(row[key], (counts.get(row[key]) ?? 0) + 1);
    return [...counts].sort(([a], [b]) => a.localeCompare(b, "vi", { numeric: true }))
      .map(([label, count]) => ({ label, count }));
  };
  const flagged = submissions.filter(row => row.symptoms.length > 0).length;
  const surveyed = submissions.filter(row => row.symptomsCompleted !== false).length;
  const measured = submissions.filter(row => row.leftEye.uncorrectedVision != null || row.rightEye.uncorrectedVision != null).length;
  const charts: ChartSeries[] = [
    { title: "Phiếu theo lớp", unit: "phiếu", values: countBy("grade") },
    { title: "Phiếu theo ngày điền", unit: "phiếu", values: countBy("surveyDate") },
    { title: "Dấu hiệu được ghi nhận", unit: "phiếu", values: symptoms.map((label, i) => ({ label, count: submissions.filter(row => row.symptoms.includes(i)).length })) },
    { title: "Mức độ ghi nhận dấu hiệu", unit: "phiếu", values: [
      { label: "Chưa ghi nhận dấu hiệu", count: surveyed - flagged },
      { label: "Có dấu hiệu cần kiểm tra", count: flagged },
      { label: "Chưa nhập phiếu dấu hiệu", count: submissions.length - surveyed },
    ] },
  ];
  return { total: submissions.length, flagged, measured, charts };
}
