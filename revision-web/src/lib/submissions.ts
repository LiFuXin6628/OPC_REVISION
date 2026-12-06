import "server-only";
import type { Student, Submission } from "@/types";

function storageProvider() {
  const storage = process.env.SUBMISSION_STORAGE?.trim() || (process.env.VERCEL ? "turso" : "sqlite");
  if (storage === "sqlite" && process.env.VERCEL) throw new Error("Use Turso storage on Vercel.");
  if (!["sqlite", "turso", "google-sheets"].includes(storage)) throw new Error("Invalid submission storage.");
  return storage;
}

export async function appendSubmission(student: Student): Promise<void> {
  switch (storageProvider()) {
    case "sqlite": return (await import("./local-submissions")).appendLocalSubmission(student);
    case "turso": return (await import("./turso-submissions")).appendTursoSubmission(student);
    default: return (await import("./google-sheets")).appendSubmission(student);
  }
}

export async function readSubmissions(): Promise<Submission[]> {
  const provider = storageProvider();
  if (provider !== "google-sheets") {
    const [legacy, roster] = await Promise.all([
      provider === "sqlite" ? (await import("./local-submissions")).readLocalSubmissions() : (await import("./turso-submissions")).readTursoSubmissions(),
      (await import("./roster-store")).readRosterSubmissions(),
    ]);
    return [...legacy, ...roster];
  }
  return (await import("./google-sheets")).readSubmissions();
}

export function submissionSheetUrl() {
  const id = process.env.GOOGLE_SHEET_ID;
  return storageProvider() === "google-sheets" && id
    ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit` : null;
}
