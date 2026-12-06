import Image from "next/image";
import { assets, schoolDate } from "@/lib/constants";
import { ScreeningForm } from "@/components/screening/screening-form";
import { Dashboard } from "@/components/dashboard/dashboard";
import { readSubmissions, submissionSheetUrl } from "@/lib/submissions";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Phiếu sàng lọc thị lực" };

export default async function Screening({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const form = (await searchParams).view === "form";
  const submissions = form ? [] : await readSubmissions().catch(() => null);
  return <div className={`${form ? "narrow" : "wrap"} section stack`}>
    <nav className="cluster" aria-label="Chế độ sàng lọc">
      <Link href="/screening/students" className="button">Danh sách học sinh</Link>
      <Link href="/screening" className={`button ${form ? "alt" : ""}`} aria-current={!form ? "page" : undefined}>Dashboard</Link>
      <Link href="/screening?view=form" className={`button ${form ? "" : "alt"}`} aria-current={form ? "page" : undefined}>Nhập phiếu sàng lọc</Link>
    </nav>
    {form ? <>
    <Image className="screen-banner" src={assets.banner} alt="" width={1600} height={400} sizes="(max-width: 868px) 100vw, 820px" />
    <p className="eyebrow">Dành cho quản trị viên</p>
    <h1 className="page-title">Phiếu sàng lọc thị lực</h1>
    <p className="lede">Ghi nhận các dấu hiệu quan sát được ở học sinh để hỗ trợ buổi kiểm tra thị lực.</p>
    <ScreeningForm date={schoolDate()} />
    </> : <>
      <p className="eyebrow">Theo dõi hoạt động sàng lọc</p>
      <h1 className="page-title">Dashboard sàng lọc</h1>
      <Dashboard submissions={submissions ?? []} sheetUrl={submissionSheetUrl()} today={schoolDate()} loadFailed={submissions === null} />
    </>}
  </div>;
}
