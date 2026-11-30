import { route, ok, forbidden, notFound, body, HttpError } from "@/lib/http";
import { admin } from "@/lib/supabase";
import { can, checkPermission } from "@/lib/permissions";
import { activeFileNames, forceExt, sanitizeFileName, splitExt, uniqueName, detectType } from "@/lib/files";

export const dynamic = "force-dynamic";

// Yeniden adlandırma, taşıma, yıldızlama
export const PATCH = route(async (req, ctx, user) => {
  const b = await body<{ name?: string; folderId?: string | null; starred?: boolean }>(req);
  const p = await checkPermission(user.id, "file", ctx.params.id);
  if (!p.item) throw notFound("Dosya bulunamadı.");
  const file = p.item;
  const update: Record<string, unknown> = {};

  if (b.starred !== undefined) {
    if (p.role !== "owner") throw forbidden();
    update.is_starred = !!b.starred;
  }

  if (b.name !== undefined || b.folderId !== undefined) {
    if (!can(p.role, "edit") || file.is_deleted) throw forbidden();
    let name = file.name;
    let target: string | null = file.folder_id;

    if (b.name !== undefined) {
      const clean = sanitizeFileName(String(b.name));
      const oldExt = splitExt(file.name).ext;
      const newExt = splitExt(clean).ext;
      name = newExt.toLowerCase() === oldExt.toLowerCase() ? clean : clean + oldExt; // uzantı korunur
      if (name.length > 160) throw new HttpError("Dosya adı çok uzun.");
      void forceExt; void detectType;
    }
    if (b.folderId !== undefined) {
      target = b.folderId || null;
      if (target) {
        const t = await checkPermission(user.id, "folder", target);
        if (!t.item || t.item.is_deleted) throw notFound("Hedef klasör bulunamadı.");
        if (!can(t.role, "edit") || t.ownerId !== file.owner_id) throw forbidden();
      } else if (p.role !== "owner") throw forbidden();
      update.folder_id = target;
    }
    const existing = await activeFileNames(file.owner_id, target, file.id);
    if (b.name !== undefined && existing.has(name.toLowerCase()))
      throw new HttpError("Bu klasörde aynı adlı bir dosya zaten var.", 409);
    update.name = b.name !== undefined ? name : uniqueName(name, existing);
  }

  if (!Object.keys(update).length) throw new HttpError("Değiştirilecek bir şey yok.");
  const { error } = await admin().from("files").update(update).eq("id", file.id);
  if (error) throw error;
  return ok({ ok: true });
});

export const DELETE = route(async (_req, ctx, user) => {
  const p = await checkPermission(user.id, "file", ctx.params.id);
  if (!p.item) throw notFound("Dosya bulunamadı.");
  if (!can(p.role, "delete")) throw forbidden();
  await admin().from("files").update({ is_deleted: true, deleted_at: new Date().toISOString() }).eq("id", p.item.id);
  return ok({ ok: true });
});
