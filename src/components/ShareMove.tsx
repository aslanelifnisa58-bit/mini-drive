"use client";
import { useCallback, useEffect, useState } from "react";
import { Copy, Link2, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { Modal } from "./Modals";

interface ShareRow { id: string; permission: "viewer" | "editor"; email: string; fullName: string }

export function ShareModal({ itemType, itemId, name, onClose }: {
  itemType: "file" | "folder"; itemId: string; name: string; onClose: () => void;
}) {
  const [shares, setShares] = useState<ShareRow[]>([]);
  const [email, setEmail] = useState("");
  const [perm, setPerm] = useState<"viewer" | "editor">("viewer");
  const [token, setToken] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const q = `itemType=${itemType}&itemId=${itemId}`;

  const load = useCallback(async () => {
    try {
      const [s, l] = await Promise.all([api(`/api/shares?${q}`), api(`/api/links?${q}`)]);
      setShares(s.shares); setToken(l.token);
    } catch (e) { setErr((e as Error).message); }
  }, [q]);
  useEffect(() => { load(); }, [load]);

  async function run(fn: () => Promise<unknown>, okMsg = "") {
    setErr(""); setMsg("");
    try { await fn(); setMsg(okMsg); await load(); } catch (e) { setErr((e as Error).message); }
  }
  const link = token && typeof window !== "undefined" ? `${location.origin}/share/${token}` : "";

  return (
    <Modal title={`Paylaş: ${name}`} onClose={onClose}>
      <form className="flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        run(async () => { await api("/api/shares", { method: "POST", json: { itemType, itemId, email, permission: perm } }); setEmail(""); }, "Paylaşım kaydedildi.");
      }}>
        <input className="input" placeholder="E-posta (örn. b@demo.com)" value={email} onChange={(e) => setEmail(e.target.value)} />
        <select className="input w-auto" value={perm} onChange={(e) => setPerm(e.target.value as "viewer" | "editor")}>
          <option value="viewer">Görüntüleyici</option>
          <option value="editor">Düzenleyici</option>
        </select>
        <button className="btn btn-primary">Paylaş</button>
      </form>
      {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
      {msg && <p className="mt-2 text-sm text-green-700">{msg}</p>}

      <h3 className="mb-2 mt-5 text-sm font-semibold text-stone-600">Erişimi olanlar</h3>
      {shares.length === 0 && <p className="text-sm text-stone-500">Henüz kimseyle paylaşılmadı.</p>}
      <ul className="space-y-2">
        {shares.map((s) => (
          <li key={s.id} className="flex items-center gap-2 rounded-lg border border-stone-200 p-2 text-sm">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{s.fullName}</div>
              <div className="truncate text-xs text-stone-500">{s.email}</div>
            </div>
            <select className="input w-auto" value={s.permission}
              onChange={(e) => run(() => api("/api/shares", { method: "PATCH", json: { shareId: s.id, permission: e.target.value } }), "İzin güncellendi.")}>
              <option value="viewer">Görüntüleyici</option>
              <option value="editor">Düzenleyici</option>
            </select>
            <button title="Paylaşımı kaldır" className="rounded p-2 text-red-600 hover:bg-red-50"
              onClick={() => run(() => api(`/api/shares?shareId=${s.id}`, { method: "DELETE" }), "Paylaşım kaldırıldı.")}>
              <Trash2 size={16} />
            </button>
          </li>
        ))}
      </ul>

      <h3 className="mb-2 mt-5 flex items-center gap-1 text-sm font-semibold text-stone-600"><Link2 size={14} /> Genel bağlantı (salt okunur)</h3>
      {token ? (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input className="input" readOnly value={link} onFocus={(e) => e.target.select()} />
            <button className="btn btn-ghost" onClick={() => { navigator.clipboard?.writeText(link); setMsg("Bağlantı kopyalandı."); }}><Copy size={16} /></button>
          </div>
          <button className="btn btn-ghost text-red-600" onClick={() => run(() => api(`/api/links?${q}`, { method: "DELETE" }), "Bağlantı kapatıldı.")}>Bağlantıyı kapat</button>
        </div>
      ) : (
        <button className="btn btn-ghost" onClick={() => run(() => api("/api/links", { method: "POST", json: { itemType, itemId } }), "Genel bağlantı oluşturuldu.")}>Genel Bağlantı Oluştur</button>
      )}
    </Modal>
  );
}

interface TreeRow { id: string; name: string; parent_id: string | null }

export function MoveModal({ itemType, itemId, name, rootId, canRoot, onMove, onClose }: {
  itemType: "file" | "folder"; itemId: string; name: string; rootId: string | null; canRoot: boolean;
  onMove: (target: string | null) => Promise<void>; onClose: () => void;
}) {
  const [rows, setRows] = useState<TreeRow[]>([]);
  const [target, setTarget] = useState<string | null | undefined>(undefined);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/api/folders/tree${rootId ? `?root=${rootId}` : ""}`).then((d) => setRows(d.folders)).catch((e) => setErr(e.message));
  }, [rootId]);

  // Sıralı ağaç + derinlik; taşınan klasör ve alt ağacı hariç
  const ids = new Set(rows.map((r) => r.id));
  const excluded = new Set<string>();
  if (itemType === "folder") {
    excluded.add(itemId);
    let grew = true;
    while (grew) {
      grew = false;
      for (const r of rows) if (r.parent_id && excluded.has(r.parent_id) && !excluded.has(r.id)) { excluded.add(r.id); grew = true; }
    }
  }
  const out: { r: TreeRow; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => {
    rows.filter((r) => (parent === null ? !r.parent_id || !ids.has(r.parent_id) : r.parent_id === parent))
      .sort((a, b) => a.name.localeCompare(b.name, "tr"))
      .forEach((r) => { if (!excluded.has(r.id)) { out.push({ r, depth }); walk(r.id, depth + 1); } });
  };
  walk(null, 0);

  return (
    <Modal title={`Taşı: ${name}`} onClose={onClose}>
      <div className="max-h-72 space-y-1 overflow-auto rounded-lg border border-stone-200 p-2">
        {canRoot && (
          <button onClick={() => setTarget(null)} className={`block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-stone-100 ${target === null ? "bg-brand-100" : ""}`}>📁 Ana Klasör</button>
        )}
        {out.map(({ r, depth }) => (
          <button key={r.id} onClick={() => setTarget(r.id)} style={{ paddingLeft: 8 + depth * 18 }}
            className={`block w-full rounded py-1.5 pr-2 text-left text-sm hover:bg-stone-100 ${target === r.id ? "bg-brand-100" : ""}`}>📁 {r.name}</button>
        ))}
      </div>
      {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose}>İptal</button>
        <button className="btn btn-primary" disabled={target === undefined || busy} onClick={async () => {
          setBusy(true);
          try { await onMove(target as string | null); onClose(); } catch (e) { setErr((e as Error).message); setBusy(false); }
        }}>Buraya Taşı</button>
      </div>
    </Modal>
  );
}
