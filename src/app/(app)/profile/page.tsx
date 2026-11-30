"use client";
import { useEffect, useState } from "react";
import { api, fmtBytes, refreshQuota } from "@/lib/client";
import { ConfirmModal } from "@/components/Modals";

export default function ProfilePage() {
  const [me, setMe] = useState<{ user: { fullName: string; email: string }; used: number; quota: number } | null>(null);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [del, setDel] = useState(false);

  useEffect(() => {
    api("/api/me").then((d) => { setMe(d); setName(d.user.fullName); });
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(""); setErr("");
    try { await api("/api/profile", { method: "PATCH", json: { fullName: name } }); setMsg("Adınız güncellendi."); refreshQuota(); }
    catch (x) { setErr((x as Error).message); }
  }

  const pct = me ? Math.min(100, (me.used / me.quota) * 100) : 0;
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-lg font-semibold">Profil</h1>
      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-3 font-semibold">Depolama Alanı</h2>
        <div className="h-3 overflow-hidden rounded-full bg-stone-200"><div className="h-full bg-brand-500" style={{ width: `${pct}%` }} /></div>
        <p className="mt-2 text-sm">{me ? `${fmtBytes(me.used)} / ${fmtBytes(me.quota)} kullanıldı` : "…"}</p>
      </section>
      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-3 font-semibold">Bilgilerim</h2>
        <form onSubmit={save} className="space-y-3">
          <div><label className="text-sm text-stone-600">E-posta</label><input className="input bg-stone-100" disabled value={me?.user.email ?? ""} /></div>
          <div><label className="text-sm text-stone-600">Ad Soyad</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
          {err && <p className="text-sm text-red-600">{err}</p>}
          {msg && <p className="text-sm text-green-700">{msg}</p>}
          <button className="btn btn-primary">Kaydet</button>
        </form>
      </section>
      <section className="rounded-xl border border-red-200 bg-white p-5">
        <h2 className="mb-1 font-semibold text-red-700">Hesabı Sil</h2>
        <p className="mb-3 text-sm text-stone-600">Tüm dosyalarınız, klasörleriniz ve paylaşımlarınız kalıcı olarak silinir.</p>
        <button className="btn btn-danger" onClick={() => setDel(true)}>Hesabımı Sil</button>
      </section>
      {del && (
        <ConfirmModal danger title="Hesabı Sil" confirmText="Evet, hesabımı sil" onClose={() => setDel(false)}
          message="Hesabınız ve tüm verileriniz kalıcı olarak silinecek. Bu işlem geri alınamaz. Emin misiniz?"
          onConfirm={async () => { await api("/api/profile", { method: "DELETE", json: { confirm: true } }); window.location.href = "/login"; }} />
      )}
    </div>
  );
}
