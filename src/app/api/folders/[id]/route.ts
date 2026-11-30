import { route, ok, forbidden, notFound, body, HttpError } from "@/lib/http";
import { admin } from "@/lib/supabase";
import { can, checkPermission, getFolderChain } from "@/lib/permissions";
import { folderNameTaken, validateFolderName } from "@/lib/files";
import { softDeleteFolder } from "@/lib/tree";

export const dynamic = "force-dynamic";

// Yeniden adlandırma ve/veya taşıma
export const PATCH = route(async (req, ctx, user) => {
  const id = ctx.params.id;
  const b = await body<{ name?: string; parentId?: string | null }>(req);
  const p = await checkPermission(user.id, "folder", id);
  if (!p.item) throw notFound("Klasör bulunamadı.");
  if (!can(p.role, "edit") || p.item.is_deleted) throw forbidden();
  const folder = p.item;
  const update: Record<string, unknown> = {};
  let targetParent: string | null = folder.parent_id;
  let name = folder.name;

  if (b.name !== undefined) {
    name = validateFolderName(b.name);
    update.name = name;
  }

  if (b.parentId !== undefined) {
    targetParent = b.parentId || null;
    if (targetParent === folder.id) throw new HttpError("Klasör kendi içine taşınamaz.");
    if (targetParent) {
      const t = await checkPermission(user.id, "folder", targetParent);
      if (!t.item || t.item.is_deleted) throw notFound("Hedef klasör bulunamadı.");
      if (!can(t.role, "edit")) throw forbidden();
      if (t.ownerId !== folder.owner_id) throw forbidden();
      // Döngüsel taşıma denetimi: hedefin ata zincirinde bu klasör var mı?
      const chain = await getFolderChain(targetParent);
      if (chain.some((f) => f.id === folder.id))
        throw new HttpError("Bir klasör kendi alt klasörlerinden birine taşınamaz.");
    } else if (p.role !== "owner") {
      throw forbidden(); // düzenleyici Ana Klasöre taşıyamaz
    }
    update.parent_id = targetParent;
  }

  if (Object.keys(update).length === 0) throw new HttpError("Değiştirilecek bir şey yok.");
  if (await folderNameTaken(folder.owner_id, targetParent, name, folder.id))
    throw new HttpError("Hedef klasörde aynı adlı bir klasör zaten var.", 409);

  const { error } = await admin().from("folders").update(update).eq("id", id);
  if (error) throw error;
  return ok({ ok: true });
});

// Çöp kutusuna taşı (özyinelemeli soft delete) — yalnızca sahip
export const DELETE = route(async (_req, ctx, user) => {
  const p = await checkPermission(user.id, "folder", ctx.params.id);
  if (!p.item) throw notFound("Klasör bulunamadı.");
  if (!can(p.role, "delete")) throw forbidden();
  await softDeleteFolder(p.item.id);
  return ok({ ok: true });
});
