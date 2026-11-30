import { route, ok } from "@/lib/http";
import { admin } from "@/lib/supabase";
import { FileRow } from "@/lib/permissions";
import { withThumbs } from "@/lib/thumbs";

export const dynamic = "force-dynamic";

// Benimle paylaşılan klasör ve dosyalar (en üst seviye paylaşımlar)
export const GET = route(async (_req, _ctx, user) => {
  const { data: shares } = await admin().from("shares").select("*").eq("shared_with_user_id", user.id);
  const fIds = (shares ?? []).filter((s) => s.item_type === "folder").map((s) => s.item_id);
  const fileIds = (shares ?? []).filter((s) => s.item_type === "file").map((s) => s.item_id);
  const perm = new Map((shares ?? []).map((s) => [s.item_id, s.permission as string]));

  const folders = fIds.length
    ? (await admin().from("folders").select("id, name, parent_id, owner_id, created_at").in("id", fIds).eq("is_deleted", false)).data ?? []
    : [];
  const files = fileIds.length
    ? (((await admin().from("files").select("*").in("id", fileIds).eq("is_deleted", false)).data as FileRow[]) ?? [])
    : [];

  const ownerIds = Array.from(new Set([...folders.map((f) => f.owner_id), ...files.map((f) => f.owner_id)]));
  const owners = ownerIds.length
    ? (await admin().from("users").select("id, full_name").in("id", ownerIds)).data ?? []
    : [];
  const oname = new Map(owners.map((o) => [o.id, o.full_name as string]));

  const thumbs = await withThumbs(files);
  return ok({
    folders: folders.map((f) => ({ ...f, role: perm.get(f.id), ownerName: oname.get(f.owner_id) })),
    files: thumbs.map((f) => ({ ...f, role: perm.get(f.id), ownerName: oname.get(f.owner_id) })),
    breadcrumb: [],
    role: "viewer",
    sharedRoot: true,
  });
});
