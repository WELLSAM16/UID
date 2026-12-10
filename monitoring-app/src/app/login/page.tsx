"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/authContext";

export default function LoginPage() {
  const { login, loading } = useAuth();
  const [nip, setNip] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    if (!nip || !password) {
      setError("Masukkan NIP/email dan password");
      return;
    }
    try {
      setIsLoggingIn(true);
      setError(null);
      await login(nip, password);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login gagal.");
      setIsLoggingIn(false);
    }
  };

  if (loading) {
    return (
      <div className="container flex-center" style={{ minHeight: "100vh" }}>
        <p>Loading Authentication...</p>
      </div>
    );
  }

  return (
    <div className="container flex-center" style={{ minHeight: "100vh" }}>
      <div className="glass-panel" style={{ padding: "40px", width: "100%", maxWidth: "400px", textAlign: "center" }}>
        <h2 style={{ fontSize: "2rem", marginBottom: "8px", color: "#111" }}>
          Login
        </h2>
        <p style={{ marginBottom: "24px", fontSize: "0.9rem" }}>
          Gunakan NIP yang didaftarkan admin (administrator dapat memakai email)
        </p>

        {error && (
          <div style={{ marginBottom: "16px", padding: "10px 14px", borderRadius: "8px", fontSize: "0.875rem", background: "rgba(239, 68, 68, 0.1)", color: "var(--danger)", textAlign: "left" }}>
            {error}
          </div>
        )}

        <div style={{ marginBottom: "16px", textAlign: "left" }}>
          <label style={{ display: "block", marginBottom: "8px", fontSize: "0.9rem", color: "var(--text-muted)" }}>
            NIP / Email
          </label>
          <input
            type="text"
            className="input-field"
            placeholder="cth NIP: 7191037J (admin: email)"
            value={nip}
            onChange={(e) => setNip(e.target.value.trimStart())}
            onKeyDown={(e) => { if (e.key === "Enter") handleLogin(); }}
          />
        </div>

        <div style={{ marginBottom: "30px", textAlign: "left" }}>
          <label style={{ display: "block", marginBottom: "8px", fontSize: "0.9rem", color: "var(--text-muted)" }}>
            Password
          </label>
          <div style={{ position: "relative" }}>
            <input
              type={showPassword ? "text" : "password"}
              className="input-field"
              style={{ paddingRight: "46px" }}
              placeholder="Password dari admin"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleLogin(); }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              title={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              style={{
                position: "absolute",
                right: "6px",
                top: "50%",
                transform: "translateY(-50%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "8px",
                background: "none",
                border: "none",
                borderRadius: "6px",
                color: "var(--text-muted)",
                cursor: "pointer",
              }}
            >
              {showPassword ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
          <button
            className="btn"
            style={{ background: "#38bdf8", color: "white" }}
            onClick={handleLogin}
            disabled={isLoggingIn}
          >
            {isLoggingIn ? "Logging in..." : "Login"}
          </button>
          <Link href="/ajukan-akun">
            <button
              className="btn"
              style={{ width: "100%", background: "white", color: "#0284c7", border: "1px solid #38bdf8" }}
            >
              Ajukan Pembuatan Akun
            </button>
          </Link>
          <Link href="/lupa-sandi" style={{ fontSize: "0.85rem", color: "#0284c7" }}>
            Lupa Sandi?
          </Link>
        </div>

        <p style={{ marginTop: "20px", fontSize: "0.85rem", color: "var(--text-muted)", lineHeight: "1.5" }}>
          *Belum punya akun? Minta administrator mendaftarkan NIP Anda terlebih dahulu.
        </p>
      </div>
    </div>
  );
}
