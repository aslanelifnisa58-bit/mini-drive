"use client";
import { useEffect, useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { api } from "@/lib/client";

export function Modal({ title, onClose, children, wide }: {
  title: string; onClose: () => void; children: React.ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={onClose}>
      <div
        className={`max-h-[90vh] w-full overflow-auto rounded-2xl bg-white shadow-xl ${wide ? "max-w-4xl" : "max-w-md"}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3">
          <h2 className="font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded p-1 hover:bg-stone-100" aria-label="Kapat"><X size={18} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function PromptModal({ title, label, initial = "", submitText = "Kaydet", onSubmit, onClose }: {
  title: string; label: string; initial?: string; submitText?: string;
  onSubmit: (v: string) => Promise<void>; onClose: () => void;
}) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await onSubmit(v); onClose(); } catch (x) { setErr((x as Error).message); setBusy(false); }
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={go} className="space-y-3">
        <label className="block text-sm text-stone-600">{label}</label>
        <input ref={ref} className="input" value={v} onChange={(e) => setV(e.target.value)} />
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>İptal</button>
          <button className="btn btn-primary" disabled={busy}>{submitText}</button>
        </div>
      </form>
    </Modal>
  );
}

export function ConfirmModal({ title, message, confirmText = "Onayla", danger, onConfirm, onClose }: {
  title: string; message: string; confirmText?: string; danger?: boolean;
  onConfirm: () => Promise<void>; onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm text-stone-700">{message}</p>
      {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose}>Vazgeç</button>
        <button
          className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try { await onConfirm(); onClose(); } catch (x) { setErr((x as Error).message); setBusy(false); }
          }}
        >{confirmText}</button>
      </div>
    </Modal>
  );
}

/** Sayfa içi önizleme: her açılışta sunucudan kısa süreli Signed URL alınır. */
export function PreviewModal({ name, mime, getUrl, downloadHref, onClose }: {
  name: string; mime: string; getUrl: () => Promise<string>; downloadHref: string; onClose: () => void;
}) {
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    getUrl().then(setUrl).catch((e) => setErr(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Modal title={name} onClose={onClose} wide>
      <div className="flex min-h-[300px] items-center justify-center">
        {err ? <p className="text-red-600">{err}</p> : !url ? <p className="text-stone-500">Yükleniyor…</p> :
          mime.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={name} className="max-h-[70vh] max-w-full rounded" />
          ) : (
            <iframe src={url} title={name} className="h-[70vh] w-full rounded border" />
          )}
      </div>
      <div className="mt-4 flex justify-end">
        <a className="btn btn-primary" href={downloadHref}><Download size={16} /> İndir</a>
      </div>
    </Modal>
  );
}

export { api };
