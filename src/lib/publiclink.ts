import { admin } from "./supabase";
import { FileRow, FolderRow, getFolderChain } from "./permissions";
import { HttpError } from "./http";

export async function loadLink(token: string) {
  const { data } = await admin().from("public_links").select("*").eq("token", token).eq("is_active", true).maybeSingle();
  if (!data) throw new HttpError("Bu bağlantı geçersiz veya kapatılmış.", 404);
  return data as { item_type: "file" | "folder"; item_id: string; owner_id: string };
}

/** Dosya, bağlantının kapsamında mı? Kapsamdaysa dosyayı döner. */
export async function fileInLink(link: Awaited<ReturnType<typeof loadLink>>, fileId: string): Promise<FileRow> {
  const { data } = await admin().from("files").select("*").eq("id", fileId).maybeSingle();
  const file = data as FileRow | null;
  if (!file || file.is_deleted) throw new HttpError("Dosya bulunamadı.", 404);
  if (link.item_type === "file") {
    if (file.id !== link.item_id) throw new HttpError("Bu dosyaya erişim yetkiniz yok.", 403);
    return file;
  }
  const chain = await getFolderChain(file.folder_id);
  if (!chain.some((f) => f.id === link.item_id) || chain.some((f) => f.is_deleted))
    throw new HttpError("Bu dosyaya erişim yetkiniz yok.", 403);
  return file;
}

export async function folderInLink(link: Awaited<ReturnType<typeof loadLink>>, folderId: string): Promise<FolderRow[]> {
  const chain = await getFolderChain(folderId);
  if (!chain.length || !chain.some((f) => f.id === link.item_id) || chain.some((f) => f.is_deleted))
    throw new HttpError("Bu klasöre erişim yetkiniz yok.", 403);
  return chain;
}
