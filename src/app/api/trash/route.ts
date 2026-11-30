import { route, ok, forbidden, notFound, body, HttpError } from "@/lib/http";
import { admin } from "@/lib/supabase";
import { can, checkPermission, FileRow, FolderRow } from "@/lib/permissions";
import { purgeFiles, purgeFolder, restoreFolder } from "@/lib/tree";
import { activeFileNames, folderNameTaken, uniqueName } from "@/lib/files";

export const dynamic = "force-dynamic";

// Çöp kutusu: yalnızca kullanıcının kendi öğeleri; üst klasörü de çöpteyse yalnızca üst öğe listelenir
export const GET = route(async (_req, _ctx, user) => {
  const [f, fl] = await Promise.all([
    admin().from("folders").select("*").eq("owner_id", user.id).eq("is_deleted", true).order("deleted_at", { ascending: false }),
    admin().from("files").select("*").eq("owner_id", user.id).eq("is_deleted", true).order("deleted_at", { ascending: false }),
  ]);
  const folders = (f.data as FolderRow[]) ?? [];
  const files = (fl.data as FileRow[]) ?? [];
  const deletedFolderIds = new Set(folders.map((x) => x.id));
  return ok({
    folders: folders.filter((x) => !x.parent_id || !deletedFolderIds.has(x.parent_id)),
    files: files.filter((x) => !x.folder_id || !deletedFolderIds.has(x.folder_id)).map((x) => ({
      id: x.id, name: x.name, mime_type: x.mime_type, size_bytes: Number(x.size_bytes), deleted_at: x.deleted_at,
    })),
  });
});

async function ownedDeleted(userId: string, type: string, id: string) {
  if (type !== "file" && type !== "folder") throw new HttpError("Geçersiz öğe türü.");
  const p = type === "file" ? await checkPermission(userId, "file", id) : await checkPermission(userId, "folder", id);
  if (!p.item) throw notFound();
  if (!can(p.role, "delete")) throw forbidden(); // yalnızca sahip
  return p;
}

// Geri yükle
export const POST = route(async (req, _ctx, user) => {
  const { itemType, itemId } = await body<{ itemType?: string; itemId?: string }>(req);
  if (!itemType || !itemId) throw new HttpError("Geçersiz istek.");
  const p = await ownedDeleted(user.id, itemType, itemId);

  if (itemType === "file") {
    const file = p.item as FileRow;
    let folderId = file.folder_id;
    if (folderId) {
      const chain = (await checkPermission(user.id, "folder", folderId)).chain;
      if (!chain.length || chain.some((x) => x.is_deleted)) folderId = null; // Ana Klasöre
    }
    const name = uniqueName(file.name, await activeFileNames(user.id, folderId, file.id));
    await admin().from("files").update({ is_deleted: false, deleted_at: null, folder_id: folderId, name }).eq("id", file.id);
  } else {
    const folder = p.item as FolderRow;
    let parentId = folder.parent_id;
    if (parentId) {
      const chain = (await checkPermission(user.id, "folder", parentId)).chain;
      if (!chain.length || chain.some((x) => x.is_deleted)) parentId = null;
    }
    let name = folder.name;
    if (await folderNameTaken(user.id, parentId, name, folder.id)) name = `${name} (geri yüklenen)`;
    await admin().from("folders").update({ parent_id: parentId, name }).eq("id", folder.id);
    await restoreFolder(folder.id);
  }
  return ok({ ok: true });
});

// Kalıcı sil: ?type=file|folder&id=...  veya ?all=1 (çöpü boşalt)
export const DELETE = route(async (req, _ctx, user) => {
  const sp = new URL(req.url).searchParams;
  if (sp.get("all") === "1") {
    const { data: fls } = await admin().from("folders").select("id, parent_id").eq("owner_id", user.id).eq("is_deleted", true);
    const ids = new Set((fls ?? []).map((x) => x.id));
    for (const r of (fls ?? []).filter((x) => !x.parent_id || !ids.has(x.parent_id))) await purgeFolder(r.id);
    const { data: files } = await admin().from("files").select("*").eq("owner_id", user.id).eq("is_deleted", true);
    await purgeFiles((files as FileRow[]) ?? []);
    return ok({ ok: true });
  }
  const type = sp.get("type") || "";
  const id = sp.get("id") || "";
  const p = await ownedDeleted(user.id, type, id);
  if (!p.item!.is_deleted) throw new HttpError("Öğe çöp kutusunda değil.");
  if (type === "file") await purgeFiles([p.item as FileRow]);
  else await purgeFolder(id);
  return ok({ ok: true });
});
