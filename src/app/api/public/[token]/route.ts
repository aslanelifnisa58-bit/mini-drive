import { publicRoute, ok, HttpError } from "@/lib/http";
import { admin } from "@/lib/supabase";
import { FileRow } from "@/lib/permissions";
import { fileInLink, folderInLink, loadLink } from "@/lib/publiclink";
import { withThumbs } from "@/lib/thumbs";

export const dynamic = "force-dynamic";

// Herkese açık (giriş gerektirmeyen) salt-okunur listeleme
export const GET = publicRoute(async (req, ctx) => {
  const link = await loadLink(ctx.params.token);
  const current = new URL(req.url).searchParams.get("folder");

  if (link.item_type === "file") {
    const file = await fileInLink(link, link.item_id);
    return ok({ type: "file", folders: [], files: await withThumbs([file]), breadcrumb: [] });
  }

  const folderId = current || link.item_id;
  const chain = await folderInLink(link, folderId);
  const idx = chain.findIndex((f) => f.id === link.item_id);
  const path = chain.slice(0, idx + 1).reverse().map((f) => ({ id: f.id, name: f.name }));
  const [f, fl] = await Promise.all([
    admin().from("folders").select("id, name, created_at").eq("parent_id", folderId).eq("is_deleted", false).order("name"),
    admin().from("files").select("*").eq("folder_id", folderId).eq("is_deleted", false).order("name"),
  ]);
  if (!path.length) throw new HttpError("Klasör bulunamadı.", 404);
  return ok({ type: "folder", folders: f.data ?? [], files: await withThumbs((fl.data as FileRow[]) ?? []), breadcrumb: path });
});
