"use client";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ChevronRight, Cloud, Download, Eye, FileText, Folder } from "lucide-react";
import { api, fmtBytes } from "@/lib/client";
import { PreviewModal } from "@/components/Modals";

interface PFile { id: string; name: string; mime_type: string; size_bytes: number; thumbUrl: string | null }
interface PData { type: "file" | "folder"; folders: { id: string; name: string }[]; files: PFile[]; breadcrumb: { id: string; name: string }[] }

export default function PublicSharePage() {
  const { token } = useParams<{ token: string }>();
  const [folder, setFolder] = useState<string | null>(null);
  const [data, setData] = useState<PData | null>(null);
  const [err, setErr] = useState("");
  const [preview, setPreview] = useState<PFile | null>(null);

  const load = useCallback(async () => {
    try { setErr(""); setData(await api<PData>(`/api/public/${token}${folder ? `?folder=${folder}` : ""}`)); }
    catch (e) { setData(null); setErr((e as Error).message); }
  }, [token, folder]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="flex items-center gap-2 border-b border-stone-200 bg-white px-6 py-3 text-brand-600">
        <Cloud size={24} /><span className="font-bold">Mini Drive</span>
        <span className="ml-3 rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600">Herkese açık · salt okunur</span>
      </header>
      <main className="mx-auto max-w-4xl p-6">
        {err && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">{err}</div>}
        {data && (
          <>
            {data.type === "folder" && (
              <div className="mb-4 flex flex-wrap items-center gap-1 text-lg font-semibold">
                {data.breadcrumb.map((b, i) => (
                  <span key={b.id} className="flex items-center gap-1">
                    {i > 0 && <ChevronRight size={16} className="text-stone-400" />}
                    {i === data.breadcrumb.length - 1 ? <span>{b.name}</span> :
                      <button className="rounded px-1 hover:bg-stone-200" onClick={() => setFolder(i === 0 ? null : b.id)}>{b.name}</button>}
                  </span>
                ))}
              </div>
            )}
            <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
              {data.folders.map((x) => (
                <li key={x.id}>
                  <button className="flex w-full items-center gap-2 p-3 text-left hover:bg-stone-50" onClick={() => setFolder(x.id)}>
                    <Folder size={18} className="fill-amber-200 text-amber-500" /> {x.name}
                  </button>
                </li>
              ))}
              {data.files.map((x) => (
                <li key={x.id} className="flex items-center gap-3 p-3">
                  {x.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={x.thumbUrl} alt="" className="h-10 w-10 rounded object-cover" />
                  ) : <FileText size={20} className="text-red-500" />}
                  <div className="min-w-0 flex-1"><div className="truncate">{x.name}</div><div className="text-xs text-stone-500">{fmtBytes(x.size_bytes)}</div></div>
                  <button className="btn btn-ghost" onClick={() => setPreview(x)}><Eye size={14} /> Önizle</button>
                  <a className="btn btn-primary" href={`/api/public/${token}/file/${x.id}?mode=download`}><Download size={14} /> İndir</a>
                </li>
              ))}
              {!data.folders.length && !data.files.length && <li className="p-8 text-center text-stone-500">Bu klasör boş.</li>}
            </ul>
          </>
        )}
      </main>
      {preview && (
        <PreviewModal name={preview.name} mime={preview.mime_type} onClose={() => setPreview(null)}
          downloadHref={`/api/public/${token}/file/${preview.id}?mode=download`}
          getUrl={async () => (await api<{ url: string }>(`/api/public/${token}/file/${preview.id}?mode=url`)).url} />
      )}
    </div>
  );
}
