import { screeningAnalytics } from "@/lib/analytics";
import type { Submission } from "@/types";

export function AnalyticsPanel({ submissions }: { submissions: Submission[] }) {
  const { measured, charts } = screeningAnalytics(submissions);
  return <section className="stack" aria-label="Biểu đồ sàng lọc">
    <p className="text-sm">Đã ghi thị lực không kính trong {measured}/{submissions.length} phiếu. Các số liệu đếm lượt điền phiếu, bao gồm những lần khám lại. Một phiếu có thể có nhiều dấu hiệu.</p>
    <div className="analytics-grid">
      {charts.map(chart => {
        const max = Math.max(1, ...chart.values.map(item => item.count));
        return <section className="card stack" key={chart.title}>
          <h3>{chart.title}</h3>
          {submissions.length === 0 ? <p>Chưa có dữ liệu để hiển thị.</p> : <div className="analytics-bars">
            {chart.values.map(item => <div className="analytics-bar" key={item.label}>
              <div className="analytics-bar-label"><span>{item.label}</span><strong>{item.count} {chart.unit}</strong></div>
              <div className="analytics-track" aria-hidden="true"><span style={{ width: `${item.count / max * 100}%` }} /></div>
            </div>)}
          </div>}
        </section>;
      })}
    </div>
  </section>;
}
