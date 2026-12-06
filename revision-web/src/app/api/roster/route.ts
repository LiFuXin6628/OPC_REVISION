import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin, sessionCookie } from "@/lib/auth";
import { errorResponse, noStore, readJson } from "@/lib/http";
import { importRoster, readRoster, saveRosterEntry, RosterConflict, StudentNotFound } from "@/lib/roster-store";
import { rosterEntrySchema, rosterStudentSchema } from "@/lib/roster";

export async function GET(request: NextRequest) {
  if (!(await isAdmin(request.cookies.get(sessionCookie)?.value))) return errorResponse("Vui lòng đăng nhập quản trị.", 401);
  const date = z.iso.date().safeParse(request.nextUrl.searchParams.get("date"));
  if (!date.success) return errorResponse("Ngày khám không hợp lệ.", 400);
  try { return NextResponse.json({ students: await readRoster(date.data) }, { headers: noStore }); }
  catch { return errorResponse("Không đọc được danh sách. Kiểm tra kết nối cơ sở dữ liệu.", 503); }
}

export async function POST(request: NextRequest) {
  if (!(await isAdmin(request.cookies.get(sessionCookie)?.value))) return errorResponse("Vui lòng đăng nhập quản trị.", 401);
  const body = await readJson(request, 524288);
  if (!body.ok) return body.response;
  const data = z.array(rosterStudentSchema).min(1).max(2000).safeParse(body.data);
  if (!data.success || new Set(data.data?.map(s => s.id)).size !== data.data?.length) return errorResponse("Danh sách không hợp lệ hoặc trùng mã học sinh.", 422);
  try { await importRoster(data.data); return NextResponse.json({ count: data.data.length }, { headers: noStore }); }
  catch (error) { return errorResponse(error instanceof RosterConflict ? error.message : "Không nhập được danh sách. Kiểm tra cấu hình Turso hoặc SQLite.", error instanceof RosterConflict ? 409 : 503); }
}

export async function PUT(request: NextRequest) {
  if (!(await isAdmin(request.cookies.get(sessionCookie)?.value))) return errorResponse("Vui lòng đăng nhập quản trị.", 401);
  const body = await readJson(request, 16384);
  if (!body.ok) return body.response;
  const data = rosterEntrySchema.safeParse(body.data);
  if (!data.success) return errorResponse("Kiểm tra ngày và các thông số phiếu.", 422);
  try { const entry = await saveRosterEntry(data.data); return NextResponse.json({ ok: true, entry }, { headers: noStore }); }
  catch (error) {
    if (error instanceof RosterConflict || error instanceof StudentNotFound) return errorResponse(error.message, error instanceof RosterConflict ? 409 : 404);
    return errorResponse("Chưa lưu được phiếu. Giữ thông tin đã nhập và kiểm tra kết nối trước khi thử lại.", 503);
  }
}
