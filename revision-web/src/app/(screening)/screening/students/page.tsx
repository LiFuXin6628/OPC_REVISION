import { RosterWorkspace } from "@/components/screening/roster-workspace";
import { schoolDate } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Danh sách học sinh" };
export default function StudentsPage() {
  return <div className="wrap section stack">
    <p className="eyebrow">Sàng lọc tại điểm trường</p>
    <h1 className="page-title">Danh sách học sinh</h1>
    <p className="lede">Chọn học sinh để nhập phiếu kết quả khám hoặc phiếu dấu hiệu. Hai phiếu được ghép theo mã học sinh và ngày khám.</p>
    <RosterWorkspace today={schoolDate()} />
  </div>;
}
