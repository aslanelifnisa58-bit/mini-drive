import { route, ok, forbidden, notFound, body, HttpError } from "@/lib/http";
import { admin } from "@/lib/supabase";
import { can, checkPermission } from "@/lib/permissions";
import { folderNameTaken, validateFolderName } from "@/lib/files";

export const dynamic = "force-dynamic";

export const POST = route(async (req, _ctx, user) => {
  const b = await body<{ name?: string; parentId?: string | null }>(req);
  const name = validateFolderName(b.name);
  const parentId = b.parentId || null;
  let ownerId = user.id;
  if (parentId) {
    const p = await checkPermission(user.id, "folder", parentId);
    if (!p.item) throw notFound("Üst klasör bulunamadı.");
    if (!can(p.role, "edit") || p.item.is_deleted) throw forbidden();
    ownerId = p.ownerId!;
  }
  if (await folderNameTaken(ownerId, parentId, name))
    throw new HttpError("Bu klasörde aynı adlı bir klasör zaten var.", 409);
  const { data, error } = await admin().from("folders")
    .insert({ name, owner_id: ownerId, parent_id: parentId }).select("*").single();
  if (error) throw error;
  return ok({ folder: data }, 201);
});
