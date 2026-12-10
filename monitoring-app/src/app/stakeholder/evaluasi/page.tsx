"use client";

import { useCallback, useEffect, useState } from "react";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/lib/authContext";
import { UNIT_OPTIONS } from "@/lib/roles";
import {
  ACTIVITY_STATUS_LABELS,
  KPI_ACTIVITIES,
  type ActivityStatus,
  type StakeholderActivity,
} from "@/lib/stakeholder";
import { openMediaFile } from "@/lib/mediaClient";

/** Status akhir evaluasi Admin UID (untuk riwayat). */
const DECIDED: ActivityStatus[] = ["approved", "revisi_tl"];

const fileLink: React.CSSProperties = {
  background: "none",
  border: 0,
  padding: 0,
  cursor: "pointer",
  color: "var(--primary)",
  textDecoration: "underline",
  font: "inherit",
  fontSize: "0.8rem",
  fontWeight: 600,
};

/**
 * Evaluasi final Admin UID (KPI 5 & 6, lintas unit) — data nyata dari
 * /api/stakeholder-activities, dipindahkan lewat PATCH `transition`.
 * Lolos → approved (masuk rekap); catatan → revisi_tl (TL perbaiki).
 */
export default function StakeholderEvaluasiPage() {
  const { getToken } = useAuth();
  const [entries, setEntries] = useState<StakeholderActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [unitFilter, setUnitFilter] = useState<string>("SEMUA");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [noting, setNoting] = useState<string | null>(null);

  const labelFor = (e: StakeholderActivity) =>
    KPI_ACTIVITIES.find((a) => a.kpi === e.kpi && a.key === e.activityKey)?.label ??
    e.activityKey;

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = await getToken();
      const res = await fetch("/api/stakeholder-activities", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `API ${res.status}`);
      setEntries(Array.isArray(data.activities) ? data.activities : []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    // Ambil antrean saat halaman dibuka; setState terjadi setelah await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const decide = async (id: string, to: ActivityStatus, note?: string) => {
    setBusyId(id);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Sesi login tidak ditemukan. Silakan login ulang.");
      const res = await fetch(`/api/stakeholder-activities/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "transition", to, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `API ${res.status}`);
      setNoting(null);
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const openEvidence = async (a: StakeholderActivity, index: number) => {
    try {
      await openMediaFile({
        token: getToken,
        target: { collection: "stakeholder_activities", id: a.id, field: "evidencePaths", index },
      });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const queue = entries.filter(
    (e) =>
      e.status === "pending_admin" &&
      (unitFilter === "SEMUA" || e.unitId === unitFilter)
  );
  const done = entries.filter((e) => DECIDED.includes(e.status));

  return (
    <ProtectedRoute allowedRoles={["admin_uid"]}>
      <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
        <header style={{ marginBottom: "24px" }}>
          <h1 style={{ fontSize: "2rem", margin: 0, color: "#111" }}>
            Evaluasi Final — KPI 5 &amp; 6
          </h1>
          <p style={{ margin: "6px 0 0 0", fontSize: "0.9rem", color: "var(--text-muted)" }}>
            Lintas unit • {queue.length} menunggu evaluasi
          </p>
        </header>

        <section className="glass-panel" style={{ padding: "16px 24px", marginBottom: "24px" }}>
          <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--text-muted)", marginBottom: "6px" }}>
            FILTER UNIT
          </label>
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            style={{ width: "100%", maxWidth: "320px", padding: "10px 12px", borderRadius: "10px", border: "1px solid var(--card-border)", fontSize: "0.875rem" }}
          >
            <option value="SEMUA">Semua unit</option>
            {UNIT_OPTIONS.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
        </section>

        {error && (
          <section className="glass-panel" style={{ padding: "14px 20px", marginBottom: "16px", color: "var(--danger)", fontWeight: 600, fontSize: "0.85rem" }}>
            {error}
          </section>
        )}

        {loading ? (
          <section className="glass-panel" style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)" }}>
            Memuat antrean...
          </section>
        ) : queue.length === 0 ? (
          <section className="glass-panel" style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)" }}>
            Antrean kosong untuk filter ini.
          </section>
        ) : (
          queue.map((e) => (
            <section key={e.id} className="glass-panel" style={{ padding: "20px 24px", marginBottom: "16px" }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--primary)" }}>{e.unitId}</div>
              <div style={{ fontWeight: 700, fontSize: "0.95rem", marginTop: "4px" }}>{e.judul}</div>
              <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", margin: "4px 0 8px 0" }}>
                KPI {e.kpi} • {labelFor(e)} • {e.quadrant} • {e.tanggal} • {e.evidencePaths?.length || 0} bukti
              </div>
              <p style={{ fontSize: "0.85rem", margin: "0 0 8px 0" }}>{e.keteranganKepentingan}</p>
              {e.asmanNote && (
                <p style={{ fontSize: "0.8rem", margin: "0 0 8px 0", color: "var(--text-muted)" }}>
                  Catatan Asman: “{e.asmanNote}”
                </p>
              )}
              {e.evidencePaths && e.evidencePaths.length > 0 && (
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "12px" }}>
                  {e.evidencePaths.map((p, idx) => (
                    <button key={p} type="button" style={fileLink} onClick={() => openEvidence(e, idx)}>
                      📎 {e.evidenceNames?.[idx] || `bukti ${idx + 1}`}
                    </button>
                  ))}
                </div>
              )}
              {noting === e.id ? (
                <div>
                  <textarea
                    value={notes[e.id] ?? ""}
                    onChange={(ev) => setNotes((p) => ({ ...p, [e.id]: ev.target.value }))}
                    rows={2}
                    placeholder="Catatan perbaikan untuk TL (wajib, min. 10 karakter)"
                    style={{ width: "100%", padding: "10px 12px", borderRadius: "10px", border: "1px solid var(--card-border)", fontSize: "0.85rem", boxSizing: "border-box", marginBottom: "8px" }}
                  />
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      disabled={busyId === e.id}
                      onClick={() => {
                        const note = (notes[e.id] ?? "").trim();
                        if (note.length < 10) return;
                        void decide(e.id, "revisi_tl", note);
                      }}
                      style={{ padding: "8px 16px", borderRadius: "10px", border: "none", background: "var(--danger)", color: "#fff", fontWeight: 700, fontSize: "0.82rem", cursor: busyId === e.id ? "wait" : "pointer", opacity: busyId === e.id ? 0.6 : 1 }}
                    >
                      {busyId === e.id ? "Mengirim..." : "Kirim catatan"}
                    </button>
                    <button
                      onClick={() => setNoting(null)}
                      style={{ padding: "8px 16px", borderRadius: "10px", border: "1px solid var(--card-border)", background: "transparent", fontWeight: 700, fontSize: "0.82rem", cursor: "pointer" }}
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    disabled={busyId === e.id}
                    onClick={() => void decide(e.id, "approved")}
                    style={{ padding: "8px 16px", borderRadius: "10px", border: "none", background: "var(--success)", color: "#fff", fontWeight: 700, fontSize: "0.82rem", cursor: busyId === e.id ? "wait" : "pointer", opacity: busyId === e.id ? 0.6 : 1 }}
                  >
                    {busyId === e.id ? "Memproses..." : "Lolos final"}
                  </button>
                  <button
                    disabled={busyId === e.id}
                    onClick={() => setNoting(e.id)}
                    style={{ padding: "8px 16px", borderRadius: "10px", border: "1px solid var(--card-border)", background: "transparent", fontWeight: 700, fontSize: "0.82rem", cursor: "pointer" }}
                  >
                    Beri catatan
                  </button>
                </div>
              )}
            </section>
          ))
        )}

        {done.length > 0 && (
          <section className="glass-panel" style={{ padding: "20px 24px", marginTop: "24px" }}>
            <h2 style={{ margin: "0 0 12px 0", fontSize: "1rem", fontWeight: 700 }}>
              Riwayat putusan ({done.length})
            </h2>
            {done.map((e) => (
              <div key={e.id} style={{ fontSize: "0.85rem", padding: "8px 0", borderBottom: "1px solid var(--card-border)" }}>
                <b>{e.unitId}</b> — {e.judul} — {ACTIVITY_STATUS_LABELS[e.status] || e.status}
                {e.status === "revisi_tl" && e.adminNote && (
                  <span style={{ color: "var(--text-muted)" }}> • “{e.adminNote}”</span>
                )}
              </div>
            ))}
          </section>
        )}
      </div>
    </ProtectedRoute>
  );
}
