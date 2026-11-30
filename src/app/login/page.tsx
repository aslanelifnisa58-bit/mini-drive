"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Cloud } from "lucide-react";
import { api } from "@/lib/client";

const DEMOS = [
  { label: "Hesap A", email: "a@demo.com", password: "Demo1234" },
  { label: "Hesap B", email: "b@demo.com", password: "Demo1234" },
];

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [seedMsg, setSeedMsg] = useState("");

  // Demo hesapların hazır olduğundan emin ol (idempotent)
  useEffect(() => {
    api("/api/seed", { method: "POST", json: {} }).catch((e) => setSeedMsg("Demo veriler hazırlanamadı: " + e.message));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await api("/api/auth/login", { method: "POST", json: { email, password } }); window.location.href = "/"; }
    catch (x) { setErr((x as Error).message); setBusy(false); }
  }

  async function reset() {
    setSeedMsg("Demo veriler sıfırlanıyor…");
    try { await api("/api/seed", { method: "POST", json: { reset: true } }); setSeedMsg("Demo veriler sıfırlandı ve hazırlandı."); }
    catch (x) { setSeedMsg((x as Error).message); }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 to-stone-100 p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-center gap-2 text-brand-600"><Cloud size={32} /><span className="text-2xl font-bold">Mini Drive</span></div>
        <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-6 shadow">
          <h1 className="text-lg font-semibold">Giriş Yap</h1>
          <input className="input" type="email" placeholder="E-posta" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="input" type="password" placeholder="Şifre" value={password} onChange={(e) => setPassword(e.target.value)} />
          {err && <p className="text-sm text-red-600">{err}</p>}
          <button className="btn btn-primary w-full justify-center" disabled={busy}>Giriş Yap</button>
          <p className="text-center text-sm text-stone-600">Hesabınız yok mu? <Link href="/register" className="font-medium text-brand-700 underline">Kayıt olun</Link></p>
        </form>

        <div className="rounded-2xl border border-brand-200 bg-brand-50 p-4 text-sm">
          <h2 className="mb-2 font-semibold">Demo Hesaplar</h2>
          <ul className="space-y-2">
            {DEMOS.map((d) => (
              <li key={d.email} className="flex items-center justify-between gap-2 rounded-lg bg-white p-2">
                <div><div className="font-medium">{d.label}</div><div className="text-xs text-stone-600">E-posta: <b>{d.email}</b> · Şifre: <b>{d.password}</b></div></div>
                <button type="button" className="btn btn-ghost" onClick={() => { setEmail(d.email); setPassword(d.password); }}>Doldur</button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={reset} className="mt-3 text-xs text-brand-700 underline">Demo Verilerini Sıfırla / Hazırla</button>
          {seedMsg && <p className="mt-1 text-xs text-stone-600">{seedMsg}</p>}
        </div>
      </div>
    </div>
  );
}
