import { route, ok, fail, forbidden, notFound } from "@/lib/http";
import { admin, bucket, SIGNED_URL_SECONDS, MAX_FILE_BYTES, QUOTA_BYTES } from "@/lib/supabase";
import { can, checkPermission } from "@/lib/permissions";
import {
  activeFileNames, detectType, forceExt, sanitizeFileName, storageSafeName, uniqueName, TR_FORMATS,
} from "@/lib/files";
import { ownerUsage } from "@/lib/tree";

export const dynamic = "force-dynamic";

const mb = (n: number) => (n / 1024 / 1024).toFixed(1).replace(".", ",");

export const POST = route(async (req, _ctx, user) => {
  const form = await req.formData();
  const file = form.get("file");
  const folderId = (form.get("folderId") as string) || null;
  if (!(file instanceof File)) return fail("Yüklenecek dosya seçilmedi.");

  let ownerId = user.id;
  if (folderId) {
    const p = await checkPermission(user.id, "folder", folderId);
    if (!p.item) throw notFound("Klasör bulunamadı.");
    if (!can(p.role, "edit") || p.item.is_deleted) throw forbidden();
    ownerId = p.ownerId!; // kota ve sahiplik klasör sahibine göre tutulur
  }

  if (file.size === 0) return fail("Dosya boş olamaz.");
  if (file.size > MAX_FILE_BYTES) return fail("Dosya boyutu en fazla 3 MB olabilir.", 413);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const det = detectType(bytes);
  if (!det) return fail(`Geçersiz dosya içeriği. Yalnızca gerçek ${TR_FORMATS} dosyaları yüklenebilir.`, 415);

  const used = await ownerUsage(ownerId);
  if (used + file.size > QUOTA_BYTES) {
    const who = ownerId === user.id ? "Depolama kotanız" : "Klasör sahibinin depolama kotası";
    return fail(`${who} yetersiz (${mb(used)} MB / 20 MB kullanılıyor). Dosya yüklenemedi.`, 413);
  }

  let name = forceExt(sanitizeFileName(file.name), det);
  name = uniqueName(name, await activeFileNames(ownerId, folderId));
  const path = `${ownerId}/${crypto.randomUUID()}-${storageSafeName(name)}`;

  const up = await admin().storage.from(bucket()).upload(path, bytes, { contentType: det.mime, upsert: false });
  if (up.error) throw new Error("Depoya yazılamadı: " + up.error.message);

  const { data, error } = await admin().from("files").insert({
    name, storage_path: path, mime_type: det.mime, size_bytes: file.size, owner_id: ownerId, folder_id: folderId,
  }).select("*").single();
  if (error) {
    await admin().storage.from(bucket()).remove([path]); // yetim dosya bırakma
    throw error;
  }
  void SIGNED_URL_SECONDS;
  return ok({ file: data }, 201);
});
