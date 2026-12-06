"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { normalizeSearch, parseSymptomNumbers, type SavedRosterEntry, type RosterStudent } from "@/lib/roster";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { paperSymptoms as symptoms } from "@/lib/constants";
import { EyeFields } from "./eye-fields";

type StudentRecord = RosterStudent & { exam: Extract<SavedRosterEntry, {kind:"exam"}> | null; survey: Extract<SavedRosterEntry, {kind:"symptoms"}> | null };

export function RosterWorkspace({ today }: { today: string }) {
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [date, setDate] = useState(today);
  const [grade, setGrade] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [kind, setKind] = useState<"exam" | "symptoms">("exam");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [suggest, setSuggest] = useState(false);
  const [active, setActive] = useState(-1);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState("");
  const visible = students.filter(s => (!grade || s.grade === grade) && normalizeSearch(s.name).includes(normalizeSearch(query)));
  const choices = visible.slice(0,8);
  const student = students.find(s => s.id === selected);
  const discard = () => !saving && (!dirty || window.confirm("Có dữ liệu chưa lưu. Bạn muốn chuyển và bỏ phần đang nhập?"));
  useUnsavedChanges(dirty, saving);
  function reload() {
    if (!discard()) return;
    setDirty(false); setRevision(v => v + 1);
  }
  function choose(s: StudentRecord) {
    if (selected === s.id) { setSuggest(false); return; }
    if (!discard()) return;
    setSelected(s.id); setDirty(false); setSuggest(false); setNotice("");
  }
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    fetch(`/api/roster?date=${date}`, { cache:"no-store", signal:controller.signal }).then(async r => {
      if(r.status===401){window.location.replace("/login");return;}
      const data=await r.json(); if(!r.ok)throw new Error(data.message);
      if (!controller.signal.aborted) setStudents(data.students);
    }).catch(e => {if(!controller.signal.aborted)setError(e.message || "Không tải được danh sách.");})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[date,revision]);

  async function importFile(file?: File) {
    if (!file || !discard()) return;
    setImporting(true); setError("");
    try {
      if(file.size>524288)throw new Error("Tệp quá lớn.");
      const data=JSON.parse(await file.text());
      const r=await fetch("/api/roster",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
      const result=await r.json();if(!r.ok)throw new Error(result.message);
      setDirty(false);setRevision(v=>v+1);setNotice(`Đã nhập ${result.count} học sinh.`);
    }catch(e){setError(e instanceof Error?e.message:"Không nhập được tệp.");}finally{setImporting(false);}
  }

  return <div className="stack gap-6">
    <div className="cluster">
      <Link className="button alt" href="/screening">Dashboard sàng lọc</Link>
      <Link className="button alt" href="/dashboard">Quản lý sàng lọc</Link>
      <a className="button" href="/api/submissions?format=xlsx">Tải Excel</a>
      <button type="button" className="button alt" disabled={saving || loading || importing} onClick={reload}>Tải lại danh sách</button>
    </div>
    <div className="card stack">
      <fieldset className="grid gap-4 sm:grid-cols-3" disabled={saving || loading || importing}>
        <legend className="sr-only">Tìm học sinh và chọn đợt khám</legend>
        <label className="field">Ngày khám / đợt khám
          <input type="date" required value={date} onChange={e=>{if(e.target.value && discard()){setDate(e.target.value);setSelected(null);setDirty(false);}}}/>
        </label>
        <label className="field">Lớp
          <select value={grade} onChange={e=>{setGrade(e.target.value);setActive(-1);}}><option value="">Tất cả các lớp</option>{[...new Set(students.map(s=>s.grade))].sort().map(g=><option key={g}>{g}</option>)}</select>
        </label>
        <div className="roster-search">
          <label className="field" htmlFor="student-search">Họ và tên</label>
          <input id="student-search" className="roster-search-input" role="combobox" aria-autocomplete="list" aria-expanded={suggest&&choices.length>0} aria-controls="student-suggestions" aria-activedescendant={suggest&&active>=0?`suggestion-${active}`:undefined} autoComplete="off" value={query} onFocus={()=>setSuggest(true)} onBlur={()=>setSuggest(false)} onChange={e=>{setQuery(e.target.value);setSuggest(true);setActive(-1);}} onKeyDown={e=>{
            if(e.key==="Escape"){setSuggest(false);return;}
            if(e.key==="ArrowDown"){e.preventDefault();setSuggest(true);setActive(i=>Math.min(i+1,choices.length-1));}
            if(e.key==="ArrowUp"){e.preventDefault();setActive(i=>Math.max(0,i-1));}
            if(e.key==="Enter"&&suggest&&active>=0&&choices[active]){e.preventDefault();choose(choices[active]);}
          }}/>
          {suggest&&choices.length>0&&<ul className="roster-suggestions" id="student-suggestions" role="listbox">{choices.map((s,i)=><li id={`suggestion-${i}`} key={s.id} role="option" aria-selected={active===i} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(s)}><span>{s.name}</span><small>{s.grade} · {s.id}</small></li>)}</ul>}
        </div>
      </fieldset>
      <p className="text-sm" role="status">{loading?"Đang tải…":`${visible.length} / ${students.length} học sinh`}</p>
      {error&&<p className="error" role="alert">{error} <button type="button" disabled={saving || loading} onClick={reload}>Thử lại</button></p>}
      {notice&&<p role="status">{notice}</p>}
      <details><summary className="cursor-pointer">Nhập danh sách từ tệp riêng</summary><p className="text-sm">Chọn tệp student-roster.json đã chuyển từ danh sách gốc. Giữ nguyên mã học sinh khi nhập lại; hệ thống chặn mã đã gắn với tên, lớp hoặc giới tính khác.</p><input type="file" accept=".json,application/json" disabled={importing || saving || loading} onChange={e=>{void importFile(e.target.files?.[0]);e.target.value="";}}/></details>
    </div>
    <div className="roster-workspace">
      <section className="card roster-list" aria-label="Danh sách học sinh">
        <div className="table-scroll"><table><thead><tr><th>Học sinh</th><th>Lớp</th><th>Hai phiếu trong ngày</th></tr></thead><tbody>
          {!loading&&visible.map(s=><tr key={s.id} className={selected===s.id?"roster-selected":""}><td><button className="roster-name" disabled={saving || importing} onClick={()=>choose(s)}>{s.name}</button><small className="block">{s.id}</small></td><td>{s.grade}</td><td><span className={s.exam?"roster-done":""}>Khám {s.exam?"✓":"—"}</span><br/><span className={s.survey?"roster-done":""}>Dấu hiệu {s.survey?"✓":"—"}</span></td></tr>)}
        </tbody></table></div>
        {!loading&&!visible.length&&<p>Không có học sinh phù hợp.</p>}
      </section>
      <section className="card stack" aria-label="Nhập hai phiếu">
        {!student?<p>Chọn học sinh từ danh sách hoặc gợi ý tìm kiếm để bắt đầu.</p>:<>
          <div className="stack"><h2 className="text-2xl">{student.name}</h2><p>Lớp {student.grade} · {student.gender || "Chưa có giới tính"} · {student.id}</p><p className="text-sm">{student.school} · Ngày khám {date}</p></div>
          <div className="cluster" aria-label="Loại phiếu">{(["exam","symptoms"] as const).map(value=><button key={value} disabled={saving || loading || importing} className={`button ${kind===value?"":"alt"}`} aria-pressed={kind===value} onClick={()=>{if(value!==kind&&discard()){setKind(value);setDirty(false);setNotice("");}}}>{value==="exam"?"Phiếu kết quả khám":"Phiếu dấu hiệu"}</button>)}</div>
          {!loading&&<EntryForm key={`${student.id}-${date}-${kind}-${revision}`} student={student} kind={kind} date={date} today={today} onBusyChange={setSaving} onDirty={()=>setDirty(true)} onSaved={entry=>{
            setStudents(rows=>rows.map(row=>row.id!==entry.studentId?row:entry.kind==="exam"?{...row,exam:entry}:{...row,survey:entry}));
            setDirty(false);setNotice("Đã lưu phiếu. Phiếu còn lại được giữ nguyên.");
          }}/>}
        </>}
      </section>
    </div>
  </div>;
}

function EntryForm({ student, kind, date, today, onDirty, onSaved, onBusyChange }: { student: StudentRecord; kind:"exam"|"symptoms"; date:string; today:string; onDirty:()=>void; onSaved:(entry:SavedRosterEntry)=>void; onBusyChange:(busy:boolean)=>void }) {
  const saved=kind==="exam"?student.exam:student.survey;
  const [numbers,setNumbers]=useState(student.survey?.symptoms.map(i=>i+1).join(", ")??"");
  const [confirmed,setConfirmed]=useState(student.survey?.symptoms.length === 0);
  const [expired,setExpired]=useState(false);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  let checked:number[]=[];
  try{checked=parseSymptomNumbers(numbers);}catch{/* Validation is reported on save. */}
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(lock.current)return;setError("");
    const fields=new FormData(event.currentTarget);
    const common={studentId:student.id,date,surveyDate:String(fields.get("surveyDate")),notes:String(fields.get("notes")??""),expectedRevision:saved?.revision??null};
    try{
      const readEye=(side:string)=>Object.fromEntries(["uncorrectedVision","sph","cyl","axis","correctedVision","lensType"].map(key=>{const value=String(fields.get(side+"."+key)??"");return [key,key==="lensType"?value:value.trim()===""?null:Number(value)];}));
      const selected=parseSymptomNumbers(numbers);
      if(kind==="symptoms"&&!selected.length&&!confirmed)throw new Error("Đánh dấu xác nhận nếu phiếu không có dấu hiệu nào.");
      const payload=kind==="exam"?{...common,kind,leftEye:readEye("leftEye"),rightEye:readEye("rightEye")}:{...common,kind,symptoms:selected};
      lock.current=true;setBusy(true);onBusyChange(true);setExpired(false);
      const r=await fetch("/api/roster",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      if(r.status===401){setExpired(true);throw new Error("Phiên đăng nhập đã hết hạn. Mở đăng nhập ở tab mới, sau đó quay lại đây bấm lưu. Nội dung đang nhập được giữ lại.");}
      const result=await r.json();if(!r.ok)throw new Error(result.message);
      onSaved(result.entry);
    }catch(e){setError(e instanceof Error?e.message:"Chưa xác nhận được kết quả lưu.");}finally{lock.current=false;setBusy(false);onBusyChange(false);}
  }
  return <form onSubmit={submit} onChange={onDirty} className="stack">
    <fieldset disabled={busy} className="stack">
      <legend className="sr-only">{kind==="exam"?"Kết quả khám":"Dấu hiệu"}</legend>
      {saved&&<p className="text-sm">Phiếu này đã nhập. Lưu sẽ cập nhật phần phiếu đang mở của ngày khám này.</p>}
      <label className="field">Ngày điền phiếu<input type="date" name="surveyDate" defaultValue={saved?.surveyDate??today} required/></label>
      {kind==="exam"?<div className="grid gap-4 xl:grid-cols-2"><EyeFields side="leftEye" label="Mắt trái" values={student.exam?.leftEye}/><EyeFields side="rightEye" label="Mắt phải" values={student.exam?.rightEye}/></div>:<>
        <label className="field">Nhập nhanh số dấu hiệu<input value={numbers} onChange={e=>{setNumbers(e.target.value);setConfirmed(false);}} placeholder="Ví dụ: 1, 3, 7, 10" aria-describedby="number-help"/></label>
        <p className="text-sm" id="number-help">Dùng số 1–10, cách nhau bằng dấu phẩy hoặc khoảng trắng. Thứ tự từ trái sang phải, rồi xuống dòng.</p>
        <div className="checklist">{symptoms.map((label,i)=><label className="check" key={label}><input type="checkbox" checked={checked.includes(i)} onChange={e=>{setConfirmed(false);setNumbers([...new Set(e.target.checked?[...checked,i]:checked.filter(n=>n!==i))].sort((a,b)=>a-b).map(n=>n+1).join(", "));}}/><span><strong>{i+1}.</strong> {label}</span></label>)}</div>
        {!checked.length&&<label className="check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Phiếu đã được kiểm tra và không đánh dấu dấu hiệu nào.</label>}
      </>}
      <label className="field">Ghi chú cho phiếu này<textarea name="notes" maxLength={2000} rows={3} defaultValue={saved?.notes??""}/></label>
      {error&&<p className="error" role="alert">{error}</p>}
      {expired&&<a href="/login" target="_blank" rel="noopener noreferrer" className="text-link">Đăng nhập ở tab mới</a>}
      <button className="button" disabled={busy}>{busy?"Đang lưu…":kind==="exam"?"Lưu phiếu kết quả khám":"Lưu phiếu dấu hiệu"}</button>
    </fieldset>
  </form>;
}
