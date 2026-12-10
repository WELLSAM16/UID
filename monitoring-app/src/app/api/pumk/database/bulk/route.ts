import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { requireAdmin } from "@/lib/authServer";
import {
  PUMK_DB_COLLECTION,
  validatePumkDbInput,
} from "@/lib/pumkDatabase";

/** Batas baris per impor. Lebih dari ini: bagi file lalu impor bertahap. */
const MAX_ROWS = 500;
/** Firestore batched write maksimal 500 operasi; sisakan ruang. */
const BATCH_SIZE = 250;


type ImportMode = "skip" | "upsert";
type RowStatus = "create" | "update" | "skip" | "error";
type RowStatusFinal = RowStatus | "created" | "updated" | "skipped";

interface RowResult {
  row: number;
  noId: string;
  nama: string;
  unitId: string;
  status: RowStatusFinal;
  message: string;
}

interface PlanItem {
  type: "create" | "update";
  docId?: string;
  data: Record<string, unknown>;
}

type Summary = {
  total: number;
  create: number;
  update: number;
  skip: number;
  error: number;
  created: number;
  updated: number;
  skipped: number;
};

function readBody(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * POST /api/pumk/database/bulk — impor massal mitra PUMK (admin).
 * Body: { rows: object[], mode: "skip"|"upsert", dryRun?: boolean }
 * - `dryRun: true` hanya memvalidasi + melaporkan status per baris (untuk pratinjau).
 * - `mode: "skip"` melewati NO ID yang sudah ada; `"upsert"` memperbarui data lama.
 * Baris `rows` sudah memakai kunci field (noId, nama, unitId, ...), bukan label header.
 */
export async function POST(request: NextRequest) {
  const { response, user } = await requireAdmin(request);
  if (response || !user) {
    return response || NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = readBody(await request.text());
  if (!body) return NextResponse.json({ error: "Body JSON tidak valid" }, { status: 400 });

  const rawRows = body.rows;
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return NextResponse.json({ error: "rows wajib berisi minimal 1 baris" }, { status: 400 });
  }
  if (rawRows.length > MAX_ROWS) {
    return NextResponse.json(
      { error: `Maksimal ${MAX_ROWS} baris per impor. Bagi file lalu impor bertahap.` },
      { status: 400 }
    );
  }

  const mode: ImportMode = body.mode === "upsert" ? "upsert" : "skip";
  const dryRun = body.dryRun === true;

  const db = getAdminDb();
  const collection = db.collection(PUMK_DB_COLLECTION);

  // Peta NO ID (uppercase) → id dokumen untuk deteksi duplikat / upsert.
  const existing = new Map<string, string>();
  try {
    const snap = await collection.select("noIdKey", "noId").get();
    snap.forEach((doc) => {
      const key = String(doc.get("noIdKey") || doc.get("noId") || "").trim().toUpperCase();
      if (key) existing.set(key, doc.id);
    });
  } catch (err) {
    console.error("POST /api/pumk/database/bulk (baca existing) error:", err);
    return NextResponse.json({ error: "Gagal membaca database PUMK" }, { status: 500 });
  }

  const results: RowResult[] = [];
  const plans: PlanItem[] = [];
  const seen = new Map<string, number>();

  rawRows.forEach((raw, index) => {
    const row = index + 1;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      results.push({ row, noId: "", nama: "", unitId: "", status: "error", message: "Baris bukan objek data" });
      return;
    }
    const rawObj = raw as Record<string, unknown>;
    const parsed = validatePumkDbInput(rawObj);
    if (!parsed.ok || !parsed.data) {
      results.push({
        row,
        noId: String(rawObj.noId ?? "").trim(),
        nama: String(rawObj.nama ?? "").trim(),
        unitId: "",
        status: "error",
        message: parsed.error || "Data tidak valid",
      });
      return;
    }

    const data = parsed.data;
    const key = String(data.noIdKey || data.noId).trim().toUpperCase();
    const base = { row, noId: data.noId, nama: data.nama, unitId: data.unitId || "" };

    const firstRow = seen.get(key);
    if (firstRow !== undefined) {
      results.push({
        ...base,
        status: "error",
        message: `NO ID duplikat di file (sama dengan baris ${firstRow})`,
      });
      return;
    }
    seen.set(key, row);

    const existingId = existing.get(key);
    if (!existingId) {
      results.push({ ...base, status: "create", message: "Mitra baru" });
      plans.push({ type: "create", data: { ...data } });
      return;
    }

    if (mode === "skip") {
      results.push({ ...base, status: "skip", message: "NO ID sudah ada — dilewati" });
      return;
    }

    // Upsert: hanya perbarui field yang memang ada di baris impor, agar kolom
    // yang tidak disertakan di file tidak mengosongkan data lama.
    const present = new Set(Object.keys(rawObj));
    const patch: Record<string, unknown> = {};
    for (const [fieldKey, value] of Object.entries(data)) {
      if (fieldKey === "noIdKey" || present.has(fieldKey)) patch[fieldKey] = value;
    }
    results.push({ ...base, status: "update", message: "Data lama akan diperbarui" });
    plans.push({ type: "update", docId: existingId, data: patch });
  });

  let created = 0;
  let updated = 0;
  let skipped = 0;
  let finalRows: RowResult[] = results;

  if (!dryRun) {
    if (plans.length > 0) {
      const now = new Date().toISOString();
      const meta = {
        updatedAt: now,
        updatedBy: user.uid,
        updatedByEmail: user.email || null,
      };
      try {
        for (let i = 0; i < plans.length; i += BATCH_SIZE) {
          const batch = db.batch();
          for (const plan of plans.slice(i, i + BATCH_SIZE)) {
            if (plan.type === "create") {
              batch.set(collection.doc(), {
                ...plan.data,
                source: "import",
                createdAt: now,
                ...meta,
              });
            } else if (plan.docId) {
              batch.set(collection.doc(plan.docId), { ...plan.data, ...meta }, { merge: true });
            }
          }
          await batch.commit();
        }
      } catch (err) {
        console.error("POST /api/pumk/database/bulk (commit) error:", err);
        return NextResponse.json(
          { error: "Gagal menyimpan sebagian data impor. Muat ulang daftar sebelum mencoba lagi." },
          { status: 500 }
        );
      }
    }

    finalRows = results.map((r) => {
      if (r.status === "create") {
        created += 1;
        return { ...r, status: "created", message: "Berhasil ditambahkan" };
      }
      if (r.status === "update") {
        updated += 1;
        return { ...r, status: "updated", message: "Berhasil diperbarui" };
      }
      if (r.status === "skip") {
        skipped += 1;
        return { ...r, status: "skipped", message: "Sudah ada — dilewati" };
      }
      return r;
    });
  }

  const summary: Summary = {
    total: results.length,
    create: results.filter((r) => r.status === "create").length,
    update: results.filter((r) => r.status === "update").length,
    skip: results.filter((r) => r.status === "skip").length,
    error: results.filter((r) => r.status === "error").length,
    created,
    updated,
    skipped,
  };

  return NextResponse.json({ ok: true, dryRun, mode, summary, rows: finalRows });
}
