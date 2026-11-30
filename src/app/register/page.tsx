"use client";
import Link from "next/link";
import { useState } from "react";
import { Cloud } from "lucide-react";
import { api } from "@/lib/client";

export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await api("/api/auth/register", { method: "POST", json: { fullName, email, password } }); window.location.href = "/"; }
    catch (x) { setErr((x as Error).message); setBusy(false); }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 to-stone-100 p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-center gap-2 text-brand-600"><Cloud size={32} /><span className="text-2xl font-bold">Mini Drive</span></div>
        <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-6 shadow">
          <h1 className="text-lg font-semibold">Kayıt Ol</h1>
          <input className="input" placeholder="Ad Soyad" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <input className="input" type="email" placeholder="E-posta" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="input" type="password" placeholder="Şifre (en az 6 karakter)" value={password} onChange={(e) => setPassword(e.target.value)} />
          {err && <p className="text-sm text-red-600">{err}</p>}
          <button className="btn btn-primary w-full justify-center" disabled={busy}>Kayıt Ol</button>
          <p className="text-center text-sm text-stone-600">Zaten hesabınız var mı? <Link href="/login" className="font-medium text-brand-700 underline">Giriş yapın</Link></p>
        </form>
      </div>
    </div>
  );
}
