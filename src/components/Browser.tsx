"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronRight, Download, Edit3, FileText, Folder, FolderInput, FolderPlus, Image as ImageIcon,
  LayoutGrid, List, MoreVertical, Share2, Star, Trash2, Upload, type LucideIcon,
} from "lucide-react";
import { api, fmtBytes, fmtDate, refreshQuota, typeLabel } from "@/lib/client";
import { ConfirmModal, PreviewModal, PromptModal } from "./Modals";
import { MoveModal, ShareModal } from "./ShareMove";

type Role = "owner" | "editor" | "viewer";
interface FolderItem { id: string; name: string; created_at: string; role?: Role; ownerName?: string }
interface FileItem {
  id: string; name: string; mime_type: string; size_bytes: number; created_at: string;
  is_starred: boolean; thumbUrl: string | null; role?: Role; ownerName?: string;
}
interface Data {
  folders: FolderItem[]; files: FileItem[]; breadcrumb: { id: string; name: string }[];
  role: Role; folderId?: string | null; sharedRoot?: boolean;
}
type Mode = "my" | "shared" | "starred" | "search";
interface UploadJob { id: number; name: string; progress: number; status: "up" | "done" | "error"; error?: string }

const ROLE_TR: Record<Role, string> = { owner: "Sahip", editor: "Düzenleyici", viewer: "Görüntüleyici" };

function Menu({ items }: { items: { label: string; icon: LucideIcon; onClick: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button onClick={() => setOpen(!open)} className="rounded-full p-1.5 hover:bg-stone-200" aria-label="Seçenekler"><MoreVertical size={16} /></button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-1 w-48 rounded-xl border border-stone-200 bg-white py-1 shadow-lg">
            {items.map((i) => (
              <button key={i.label} onClick={() => { setOpen(false); i.onClick(); }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-stone-100 ${i.danger ? "text-red-600" : ""}`}>
                <i.icon size={15} /> {i.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function FileIcon({ mime, size = 20 }: { mime: string; size?: number }) {
  return mime.startsWith("image/") ? <ImageIcon size={size} className="text-emerald-600" /> : <FileText size={size} className="text-red-500" />;
}

type Modalstate =
  | null
  | { k: "newFolder" }
  | { k: "rename"; type: "file" | "folder"; id: string; name: string }
  | { k: "move"; type: "file" | "folder"; id: string; name: string }
  | { k: "share"; type: "file" | "folder"; id: string; name: string }
  | { k: "delete"; type: "file" | "folder"; id: string; name: string }
  | { k: "preview"; file: FileItem };

function BrowserInner({ mode }: { mode: Mode }) {
  const sp = useSearchParams();
  const f = sp.get("f");
  const q = sp.get("q") || "";
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [modal, setModal] = useState<Modalstate>(null);
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const jobId = useRef(0);

  useEffect(() => {
    const v = localStorage.getItem("md_view");
    if (v === "list" || v === "grid") setView(v);
  }, []);
  const setViewMode = (v: "grid" | "list") => { setView(v); localStorage.setItem("md_view", v); };

  const load = useCallback(async () => {
    const url =
      mode === "starred" ? "/api/browse?view=starred"
      : mode === "search" ? `/api/browse?view=search&q=${encodeURIComponent(q)}`
      : mode === "shared" && !f ? "/api/shared"
      : `/api/browse?view=my${f ? `&folder=${f}` : ""}`;
    try {
      setError("");
      setData(await api<Data>(url));
    } catch (e) {
      setData(null);
      setError((e as Error).message);
    }
  }, [mode, f, q]);
  useEffect(() => { setData(null); load(); }, [load]);

  const hrefFor = (id: string) => (mode === "shared" ? `/shared?f=${id}` : `/?f=${id}`);
  const roleOf = (i: { role?: Role }) => i.role ?? data?.role ?? "viewer";
  const inFolderView = mode === "my" || (mode === "shared" && !!f);
  const canWrite = inFolderView && !!data && (data.role === "owner" || data.role === "editor");
  const shareRootId = data && data.role !== "owner" && data.breadcrumb[0] ? data.breadcrumb[0].id : null;

  async function act(fn: () => Promise<unknown>) {
    try { await fn(); await load(); refreshQuota(); } catch (e) { alert((e as Error).message); }
  }

  // ---- Yükleme ----
  function upload(file: File) {
    const id = ++jobId.current;
    setJobs((j) => [...j, { id, name: file.name, progress: 0, status: "up" }]);
    const upd = (p: Partial<UploadJob>) => setJobs((j) => j.map((x) => (x.id === id ? { ...x, ...p } : x)));
    const fd = new FormData();
    fd.append("file", file);
    if (f) fd.append("folderId", f);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/files");
    xhr.upload.onprogress = (e) => e.lengthComputable && upd({ progress: Math.round((e.loaded / e.total) * 100) });
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        upd({ progress: 100, status: "done" });
        load(); refreshQuota();
        setTimeout(() => setJobs((j) => j.filter((x) => x.id !== id)), 4000);
      } else {
        let msg = "Yükleme başarısız.";
        try { msg = JSON.parse(xhr.responseText).error || msg; } catch { /* yoksay */ }
        upd({ status: "error", error: msg });
      }
    };
    xhr.onerror = () => upd({ status: "error", error: "Ağ hatası oluştu." });
    xhr.send(fd);
  }
  const uploadMany = (list: FileList | null) => list && Array.from(list).forEach(upload);

  // ---- Listeleme yardımcıları ----
  const folderMenu = (x: FolderItem) => {
    const r = roleOf(x);
    const items: { label: string; icon: LucideIcon; onClick: () => void; danger?: boolean }[] = [];
    if (r !== "viewer") {
      items.push({ label: "Yeniden adlandır", icon: Edit3, onClick: () => setModal({ k: "rename", type: "folder", id: x.id, name: x.name }) });
      items.push({ label: "Taşı", icon: FolderInput, onClick: () => setModal({ k: "move", type: "folder", id: x.id, name: x.name }) });
    }
    if (r === "owner") {
      items.push({ label: "Paylaş", icon: Share2, onClick: () => setModal({ k: "share", type: "folder", id: x.id, name: x.name }) });
      items.push({ label: "Çöp kutusuna taşı", icon: Trash2, danger: true, onClick: () => setModal({ k: "delete", type: "folder", id: x.id, name: x.name }) });
    }
    return items;
  };
  const fileMenu = (x: FileItem) => {
    const r = roleOf(x);
    const items: { label: string; icon: LucideIcon; onClick: () => void; danger?: boolean }[] = [
      { label: "Önizle", icon: FileText, onClick: () => setModal({ k: "preview", file: x }) },
      { label: "İndir", icon: Download, onClick: () => { window.location.href = `/api/files/${x.id}/download`; } },
    ];
    if (r === "owner") items.push({ label: x.is_starred ? "Yıldızı kaldır" : "Yıldızla", icon: Star, onClick: () => act(() => api(`/api/files/${x.id}`, { method: "PATCH", json: { starred: !x.is_starred } })) });
    if (r !== "viewer") {
      items.push({ label: "Yeniden adlandır", icon: Edit3, onClick: () => setModal({ k: "rename", type: "file", id: x.id, name: x.name }) });
      items.push({ label: "Taşı", icon: FolderInput, onClick: () => setModal({ k: "move", type: "file", id: x.id, name: x.name }) });
    }
    if (r === "owner") {
      items.push({ label: "Paylaş", icon: Share2, onClick: () => setModal({ k: "share", type: "file", id: x.id, name: x.name }) });
      items.push({ label: "Çöp kutusuna taşı", icon: Trash2, danger: true, onClick: () => setModal({ k: "delete", type: "file", id: x.id, name: x.name }) });
    }
    return items;
  };

  const rootLabel = mode === "shared" ? "Benimle Paylaşılanlar" : "Ana Klasör";
  const rootHref = mode === "shared" ? "/shared" : "/";
  const title = mode === "starred" ? "Yıldızlı Dosyalar" : mode === "search" ? `"${q}" için arama sonuçları` : null;
  const empty = data && !data.folders.length && !data.files.length;

  return (
    <div
      className={`relative min-h-full rounded-xl ${drag ? "ring-2 ring-brand-500" : ""}`}
      onDragOver={(e) => { if (canWrite) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); if (canWrite) uploadMany(e.dataTransfer.files); }}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1 text-lg font-semibold">
          {title ? <span>{title}</span> : (
            <>
              {f || mode === "shared" ? <Link href={rootHref} className="rounded px-1 hover:bg-stone-200">{rootLabel}</Link> : <span>{rootLabel}</span>}
              {data?.breadcrumb.map((b, i) => (
                <span key={b.id} className="flex items-center gap-1">
                  <ChevronRight size={16} className="text-stone-400" />
                  {i === data.breadcrumb.length - 1 ? <span>{b.name}</span> : <Link href={hrefFor(b.id)} className="rounded px-1 hover:bg-stone-200">{b.name}</Link>}
                </span>
              ))}
            </>
          )}
          {inFolderView && data && data.role !== "owner" && (
            <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-700">{ROLE_TR[data.role]}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {canWrite && (
            <>
              <button className="btn btn-ghost" onClick={() => setModal({ k: "newFolder" })}><FolderPlus size={16} /> Yeni Klasör</button>
              <button className="btn btn-primary" onClick={() => input.current?.click()}><Upload size={16} /> Dosya Yükle</button>
              <input ref={input} type="file" multiple hidden accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={(e) => { uploadMany(e.target.files); e.target.value = ""; }} />
            </>
          )}
          <div className="flex overflow-hidden rounded-lg border border-stone-200 bg-white">
            <button title="Izgara görünümü" onClick={() => setViewMode("grid")} className={`p-2 ${view === "grid" ? "bg-brand-100 text-brand-700" : ""}`}><LayoutGrid size={16} /></button>
            <button title="Liste görünümü" onClick={() => setViewMode("list")} className={`p-2 ${view === "list" ? "bg-brand-100 text-brand-700" : ""}`}><List size={16} /></button>
          </div>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      {!data && !error && <p className="text-stone-500">Yükleniyor…</p>}
      {empty && (
        <div className="rounded-xl border-2 border-dashed border-stone-300 p-12 text-center text-stone-500">
          {mode === "search" ? "Sonuç bulunamadı." : mode === "starred" ? "Henüz yıldızlı dosyanız yok." : mode === "shared" && !f ? "Sizinle paylaşılan öğe yok." : canWrite ? "Bu klasör boş. Dosyaları buraya sürükleyip bırakabilirsiniz." : "Bu klasör boş."}
        </div>
      )}

      {data && !empty && view === "grid" && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {data.folders.map((x) => (
            <div key={x.id} className="rounded-xl border border-stone-200 bg-white p-3 hover:shadow-md">
              <div className="flex items-center gap-2">
                <Link href={hrefFor(x.id)} className="flex min-w-0 flex-1 items-center gap-2">
                  <Folder size={22} className="shrink-0 fill-amber-200 text-amber-500" />
                  <span className="truncate text-sm font-medium">{x.name}</span>
                </Link>
                <Menu items={folderMenu(x)} />
              </div>
              {x.ownerName && <p className="mt-1 text-xs text-stone-500">{x.ownerName} · {ROLE_TR[roleOf(x)]}</p>}
            </div>
          ))}
          {data.files.map((x) => (
            <div key={x.id} className="rounded-xl border border-stone-200 bg-white hover:shadow-md">
              <button onClick={() => setModal({ k: "preview", file: x })} className="flex h-28 w-full items-center justify-center overflow-hidden rounded-t-xl bg-stone-100">
                {x.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={x.thumbUrl} alt={x.name} className="h-full w-full object-cover" />
                ) : <FileIcon mime={x.mime_type} size={40} />}
              </button>
              <div className="flex items-center gap-1 p-2">
                <FileIcon mime={x.mime_type} size={16} />
                <span className="min-w-0 flex-1 truncate text-sm" title={x.name}>{x.name}</span>
                {x.is_starred && <Star size={14} className="fill-amber-400 text-amber-400" />}
                <Menu items={fileMenu(x)} />
              </div>
              <p className="px-2 pb-2 text-xs text-stone-500">{fmtBytes(x.size_bytes)}{x.ownerName ? ` · ${x.ownerName} · ${ROLE_TR[roleOf(x)]}` : ""}</p>
            </div>
          ))}
        </div>
      )}

      {data && !empty && view === "list" && (
        <div className="rounded-xl border border-stone-200 bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-stone-200 text-left text-xs uppercase text-stone-500">
              <tr><th className="p-3">Ad</th><th className="hidden p-3 md:table-cell">Tür</th><th className="hidden p-3 sm:table-cell">Boyut</th><th className="hidden p-3 lg:table-cell">Tarih</th><th className="w-10" /></tr>
            </thead>
            <tbody>
              {data.folders.map((x) => (
                <tr key={x.id} className="border-b border-stone-100 hover:bg-stone-50">
                  <td className="p-3"><Link href={hrefFor(x.id)} className="flex items-center gap-2 font-medium"><Folder size={18} className="fill-amber-200 text-amber-500" /> {x.name}</Link></td>
                  <td className="hidden p-3 text-stone-500 md:table-cell">Klasör{x.ownerName ? ` · ${x.ownerName}` : ""}</td>
                  <td className="hidden p-3 sm:table-cell">—</td>
                  <td className="hidden p-3 text-stone-500 lg:table-cell">{fmtDate(x.created_at)}</td>
                  <td className="p-2"><Menu items={folderMenu(x)} /></td>
                </tr>
              ))}
              {data.files.map((x) => (
                <tr key={x.id} className="border-b border-stone-100 hover:bg-stone-50">
                  <td className="p-3">
                    <button onClick={() => setModal({ k: "preview", file: x })} className="flex items-center gap-2 text-left">
                      {x.thumbUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={x.thumbUrl} alt="" className="h-8 w-8 rounded object-cover" />
                      ) : <FileIcon mime={x.mime_type} />}
                      <span>{x.name}</span>
                      {x.is_starred && <Star size={14} className="fill-amber-400 text-amber-400" />}
                    </button>
                  </td>
                  <td className="hidden p-3 text-stone-500 md:table-cell">{typeLabel(x.mime_type)}</td>
                  <td className="hidden p-3 sm:table-cell">{fmtBytes(x.size_bytes)}</td>
                  <td className="hidden p-3 text-stone-500 lg:table-cell">{fmtDate(x.created_at)}</td>
                  <td className="p-2"><Menu items={fileMenu(x)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {jobs.length > 0 && (
        <div className="fixed bottom-4 right-4 z-40 w-80 space-y-2 rounded-xl border border-stone-200 bg-white p-3 shadow-xl">
          <p className="text-sm font-semibold">Yüklemeler</p>
          {jobs.map((j) => (
            <div key={j.id} className="text-xs">
              <div className="flex justify-between"><span className="truncate pr-2">{j.name}</span>
                <span>{j.status === "done" ? "Tamamlandı" : j.status === "error" ? "Hata" : `%${j.progress}`}</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-200">
                <div className={`h-full ${j.status === "error" ? "bg-red-500" : j.status === "done" ? "bg-green-500" : "bg-brand-500"}`} style={{ width: `${j.progress}%` }} />
              </div>
              {j.error && (
                <p className="mt-1 flex justify-between gap-2 text-red-600">{j.error}
                  <button className="underline" onClick={() => setJobs((x) => x.filter((y) => y.id !== j.id))}>Kapat</button></p>
              )}
            </div>
          ))}
        </div>
      )}

      {modal?.k === "newFolder" && (
        <PromptModal title="Yeni Klasör" label="Klasör adı" submitText="Oluştur" onClose={() => setModal(null)}
          onSubmit={async (name) => { await api("/api/folders", { method: "POST", json: { name, parentId: f } }); await load(); }} />
      )}
      {modal?.k === "rename" && (
        <PromptModal title="Yeniden Adlandır" label="Yeni ad" initial={modal.name} onClose={() => setModal(null)}
          onSubmit={async (name) => {
            await api(modal.type === "folder" ? `/api/folders/${modal.id}` : `/api/files/${modal.id}`, { method: "PATCH", json: { name } });
            await load();
          }} />
      )}
      {modal?.k === "move" && (
        <MoveModal itemType={modal.type} itemId={modal.id} name={modal.name}
          rootId={data?.role === "owner" ? null : shareRootId} canRoot={data?.role === "owner"}
          onClose={() => setModal(null)}
          onMove={async (target) => {
            await api(modal.type === "folder" ? `/api/folders/${modal.id}` : `/api/files/${modal.id}`,
              { method: "PATCH", json: modal.type === "folder" ? { parentId: target } : { folderId: target } });
            await load();
          }} />
      )}
      {modal?.k === "share" && <ShareModal itemType={modal.type} itemId={modal.id} name={modal.name} onClose={() => setModal(null)} />}
      {modal?.k === "delete" && (
        <ConfirmModal title="Çöp Kutusuna Taşı" danger confirmText="Çöpe Taşı" onClose={() => setModal(null)}
          message={`"${modal.name}" çöp kutusuna taşınacak.${modal.type === "folder" ? " İçindeki tüm klasör ve dosyalar da taşınır." : ""}`}
          onConfirm={async () => {
            await api(modal.type === "folder" ? `/api/folders/${modal.id}` : `/api/files/${modal.id}`, { method: "DELETE" });
            await load();
          }} />
      )}
      {modal?.k === "preview" && (
        <PreviewModal name={modal.file.name} mime={modal.file.mime_type} onClose={() => setModal(null)}
          downloadHref={`/api/files/${modal.file.id}/download`}
          getUrl={async () => (await api<{ url: string }>(`/api/files/${modal.file.id}/url`)).url} />
      )}
    </div>
  );
}

export default function Browser({ mode }: { mode: Mode }) {
  return (
    <Suspense fallback={<p className="text-stone-500">Yükleniyor…</p>}>
      <BrowserInner mode={mode} />
    </Suspense>
  );
}
