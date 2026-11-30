"use client";

import { useEffect, useState } from "react";
import type { Submission } from "@/types";

export function useLiveSubmissions(initial: Submission[], initiallyFailed: boolean) {
  const [submissions, setSubmissions] = useState(initial);
  const [loadFailed, setLoadFailed] = useState(initiallyFailed);
  const [status, setStatus] = useState("Đang kết nối cập nhật dữ liệu…");
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController | undefined;
    async function refresh() {
      if (disposed || controller || document.hidden) return;
      clearTimeout(timer);
      controller = new AbortController();
      try {
        const response = await fetch("/api/submissions", { cache: "no-store", signal: controller.signal });
        if (response.status === 401) { window.location.replace("/login"); return; }
        if (!response.ok) throw new Error("Refresh failed");
        const data = await response.json();
        if (disposed) return;
        setSubmissions(data.submissions);
        setLoadFailed(false);
        setStatus(`Cập nhật lúc ${new Date().toLocaleTimeString("vi-VN")} · tự làm mới mỗi 10 giây`);
      } catch {
        if (!disposed) setStatus("Chưa cập nhật được. Đang giữ dữ liệu lần gần nhất và sẽ thử lại.");
      } finally {
        controller = undefined;
        if (!disposed) timer = setTimeout(refresh, 10_000);
      }
    }
    const resume = () => { if (!document.hidden) void refresh(); };
    void refresh();
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      disposed = true;
      clearTimeout(timer);
      controller?.abort();
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);
  return { submissions, loadFailed, status };
}
