"use client";

import { Send } from "lucide-react";
import { defaultSchool, genders, grades, symptoms } from "@/lib/constants";
import { useScreeningForm } from "@/hooks/use-screening-form";
import { EyeFields } from "./eye-fields";

export function ScreeningForm({ date }: { date: string }) {
  const { submit, submitting, error, expired, markDirty } = useScreeningForm();

  return <form method="post" onSubmit={submit} onChange={markDirty} className="card stack gap-7">
    <fieldset disabled={submitting} className="stack">
      <legend>Thông tin học sinh</legend>
      <label className="field">Họ và tên học sinh (bắt buộc)
        <input name="name" required maxLength={120} autoComplete="off" />
      </label>
      <label className="field">Trường học (bắt buộc)
        <input name="school" required defaultValue={defaultSchool} maxLength={200} autoComplete="off" />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="field">Lớp (bắt buộc)
          <select name="grade" required defaultValue="">
            <option value="" disabled>Chọn lớp</option>
            {grades.map(grade => <option key={grade}>{grade}</option>)}
          </select>
        </label>
        <label className="field">Giới tính
          <select name="gender" defaultValue="">
            <option value="">Chưa chọn</option>
            {genders.map(gender => <option key={gender}>{gender}</option>)}
          </select>
        </label>
      </div>
      <label className="field">Ngày khám
        <input type="date" name="date" required defaultValue={date} />
      </label>
      <label className="field">Ngày điền phiếu (bắt buộc)
        <input type="date" name="surveyDate" required defaultValue={date} />
      </label>
    </fieldset>

    <fieldset disabled={submitting} className="stack">
      <legend>Kết quả kiểm tra mắt</legend>
      <p className="text-sm">Nhập phần tử số của thị lực /10, ví dụ nhập 8 cho 8/10. Để trống thông số chưa đo.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <EyeFields side="leftEye" label="Mắt trái" />
        <EyeFields side="rightEye" label="Mắt phải" />
      </div>
    </fieldset>

    <fieldset disabled={submitting}>
      <legend>Dấu hiệu quan sát được</legend>
      <p className="mb-3 text-sm" id="symptom-help">Chọn tất cả dấu hiệu ghi nhận được. Để trống nếu chưa ghi nhận dấu hiệu nào.</p>
      <div className="checklist" aria-describedby="symptom-help">
        {symptoms.map((label, index) => <label key={label} className="check">
          <input type="checkbox" name="symptoms" value={index} /> <span>{label}</span>
        </label>)}
      </div>
    </fieldset>

    <label className="field">Ghi chú thêm (không bắt buộc)
      <textarea name="notes" disabled={submitting} rows={4} maxLength={2000} />
    </label>
    <p className="text-sm">Thông tin được lưu để ban tổ chức quản lý đợt sàng lọc. Chỉ nhập thông tin cần thiết cho việc hỗ trợ học sinh.</p>
    {error && <p className="error" role="alert">{error}</p>}
    {expired && <a href="/login" target="_blank" rel="noopener noreferrer" className="text-link">Đăng nhập ở tab mới</a>}
    <div>
      <button className="button" disabled={submitting}>
        <Send aria-hidden="true" /> {submitting ? "Đang lưu phiếu…" : "Gửi phiếu sàng lọc"}
      </button>
    </div>
  </form>;
}

