"use client";
import { useCallback, useEffect, useState } from "react";
import { Folder, RotateCcw, Trash2 } from "lucide-react";
import { api, fmtBytes, fmtDate, refreshQuota } from "@/lib/client";
import { ConfirmModal } from "@/components/Modals";

interface TFolder { id: string; name: string; deleted_at: string }
interface TFile { id: string; name: string; size_bytes: number; deleted_at: string }

export default function TrashPage() {
  const [data, setData] = useState<{ folders: TFolder[]; files: TFile[] } | null>(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<null | { type?: "file" | "folder"; id?: string; name?: string; all?: boolean }>(null);

  const load = useCallback(() => api("/api/trash").then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  async function restore(type: "file" | "folder", id: string) {
    try { await api("/api/trash", { method: "POST", json: { itemType: type, itemId: id } }); await load(); refreshQuota(); }
    catch (e) { alert((e as Error).message); }
  }

  const rows = data ? [
    ...data.folders.map((x) => ({ type: "folder" as const, id: x.id, name: x.name, size: null as number | null, at: x.deleted_at })),
    ...data.files.map((x) => ({ type: "file" as const, id: x.id, name: x.name, size: x.size_bytes, at: x.deleted_at })),
  ] : [];

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold">Çöp Kutusu</h1>
        {rows.length > 0 && <button className="btn btn-danger" onClick={() => setConfirm({ all: true })}><Trash2 size={16} /> Çöp Kutusunu Boşalt</button>}
      </div>
      <p className="mb-4 text-sm text-stone-500">Çöpteki dosyalar kalıcı olarak silinene kadar depolama kotanıza dahildir.</p>
      {error && <p className="text-red-600">{error}</p>}
      {data && rows.length === 0 && <div className="rounded-xl border-2 border-dashed border-stone-300 p-12 text-center text-stone-500">Çöp kutusu boş.</div>}
      {rows.length > 0 && (
        <div className="rounded-xl border border-stone-200 bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-stone-200 text-left text-xs uppercase text-stone-500">
              <tr><th className="p-3">Ad</th><th className="hidden p-3 sm:table-cell">Boyut</th><th className="p-3">Silinme tarihi</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.type + r.id} className="border-b border-stone-100">
                  <td className="p-3"><span className="flex items-center gap-2">{r.type === "folder" && <Folder size={16} className="fill-amber-200 text-amber-500" />}{r.name}</span></td>
                  <td className="hidden p-3 sm:table-cell">{r.size === null ? "—" : fmtBytes(r.size)}</td>
                  <td className="p-3 text-stone-500">{fmtDate(r.at)}</td>
                  <td className="flex justify-end gap-2 p-2">
                    <button className="btn btn-ghost" onClick={() => restore(r.type, r.id)}><RotateCcw size={14} /> Geri Yükle</button>
                    <button className="btn btn-ghost text-red-600" onClick={() => setConfirm({ type: r.type, id: r.id, name: r.name })}><Trash2 size={14} /> Kalıcı Sil</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {confirm && (
        <ConfirmModal danger title={confirm.all ? "Çöp Kutusunu Boşalt" : "Kalıcı Olarak Sil"} confirmText="Kalıcı Olarak Sil"
          message={confirm.all ? "Çöp kutusundaki tüm öğeler depodan ve veri tabanından kalıcı olarak silinecek. Bu işlem geri alınamaz." : `"${confirm.name}" kalıcı olarak silinecek. Bu işlem geri alınamaz.`}
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            await api(confirm.all ? "/api/trash?all=1" : `/api/trash?type=${confirm.type}&id=${confirm.id}`, { method: "DELETE" });
            await load(); refreshQuota();
          }} />
      )}
    </div>
  );
}
