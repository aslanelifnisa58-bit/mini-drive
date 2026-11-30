import { admin, bucket, SIGNED_URL_SECONDS } from "./supabase";
import { FileRow } from "./permissions";

/** Görsel dosyalar için kısa süreli küçük resim bağlantıları ekler. */
export async function withThumbs(files: FileRow[]) {
  const imgs = files.filter((f) => f.mime_type.startsWith("image/"));
  const map = new Map<string, string>();
  if (imgs.length) {
    const { data } = await admin().storage.from(bucket())
      .createSignedUrls(imgs.map((f) => f.storage_path), SIGNED_URL_SECONDS);
    (data ?? []).forEach((d) => {
      if (d.signedUrl && d.path) map.set(d.path, d.signedUrl);
    });
  }
  return files.map((f) => ({
    id: f.id, name: f.name, mime_type: f.mime_type, size_bytes: Number(f.size_bytes),
    created_at: f.created_at, is_starred: f.is_starred, folder_id: f.folder_id, owner_id: f.owner_id,
    thumbUrl: map.get(f.storage_path) ?? null,
  }));
}

export function escapeLike(s: string) {
  return s.replace(/[\\%_]/g, (c) => "\\" + c);
}
