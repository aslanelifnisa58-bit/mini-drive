import { admin, bucket } from "./supabase";
import { FileRow, FolderRow } from "./permissions";

const IN_CHUNK = 100;

function chunks<T>(arr: T[], n = IN_CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

/** Klasör + tüm alt klasörlerinin id'leri ve içindeki dosyalar (silinmiş olanlar dahil). */
export async function getSubtree(rootId: string) {
  const folderIds = [rootId];
  let frontier = [rootId];
  while (frontier.length) {
    const next: string[] = [];
    for (const part of chunks(frontier)) {
      const { data } = await admin().from("folders").select("id").in("parent_id", part);
      for (const r of data ?? []) {
        if (!folderIds.includes(r.id)) {
          folderIds.push(r.id);
          next.push(r.id);
        }
      }
    }
    frontier = next;
  }
  const files: FileRow[] = [];
  for (const part of chunks(folderIds)) {
    const { data } = await admin().from("files").select("*").in("folder_id", part);
    files.push(...((data as FileRow[]) ?? []));
  }
  return { folderIds, files };
}

export async function softDeleteFolder(rootId: string) {
  const { folderIds } = await getSubtree(rootId);
  const now = new Date().toISOString();
  for (const part of chunks(folderIds)) {
    await admin().from("folders").update({ is_deleted: true, deleted_at: now })
      .in("id", part).eq("is_deleted", false);
    await admin().from("files").update({ is_deleted: true, deleted_at: now })
      .in("folder_id", part).eq("is_deleted", false);
  }
}

export async function restoreFolder(rootId: string) {
  const { folderIds } = await getSubtree(rootId);
  for (const part of chunks(folderIds)) {
    await admin().from("folders").update({ is_deleted: false, deleted_at: null }).in("id", part);
    await admin().from("files").update({ is_deleted: false, deleted_at: null }).in("folder_id", part);
  }
}

/** Storage'dan siler; hata olursa DB'ye dokunulmaz (yetim kayıt oluşmasın). */
export async function removeFromStorage(paths: string[]) {
  for (const part of chunks(paths, 50)) {
    if (!part.length) continue;
    const { error } = await admin().storage.from(bucket()).remove(part);
    if (error) throw new Error("Depodan silme başarısız: " + error.message);
  }
}

export async function purgeFiles(files: FileRow[]) {
  await removeFromStorage(files.map((f) => f.storage_path));
  for (const part of chunks(files.map((f) => f.id))) {
    await admin().from("files").delete().in("id", part);
    await admin().from("shares").delete().eq("item_type", "file").in("item_id", part);
    await admin().from("public_links").delete().eq("item_type", "file").in("item_id", part);
  }
}

export async function purgeFolder(rootId: string) {
  const { folderIds, files } = await getSubtree(rootId);
  await purgeFiles(files);
  for (const part of chunks(folderIds)) {
    await admin().from("shares").delete().eq("item_type", "folder").in("item_id", part);
    await admin().from("public_links").delete().eq("item_type", "folder").in("item_id", part);
  }
  await admin().from("folders").delete().eq("id", rootId); // alt klasörler CASCADE ile silinir
}

export async function ownerUsage(ownerId: string): Promise<number> {
  const { data } = await admin().from("files").select("size_bytes").eq("owner_id", ownerId);
  return (data ?? []).reduce((s, r) => s + Number(r.size_bytes), 0);
}

export type { FolderRow, FileRow };
