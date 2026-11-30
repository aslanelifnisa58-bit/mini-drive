import { route, ok, forbidden, notFound } from "@/lib/http";
import { admin } from "@/lib/supabase";
import { can, checkPermission, FolderRow } from "@/lib/permissions";
import { getSubtree } from "@/lib/tree";

export const dynamic = "force-dynamic";

// Taşıma penceresi için klasör listesi. root verilirse yalnızca o klasörün alt ağacı.
export const GET = route(async (req, _ctx, user) => {
  const root = new URL(req.url).searchParams.get("root");
  if (root) {
    const p = await checkPermission(user.id, "folder", root);
    if (!p.item) throw notFound();
    if (!can(p.role, "view")) throw forbidden();
    const { folderIds } = await getSubtree(root);
    const { data } = await admin().from("folders").select("id, name, parent_id")
      .in("id", folderIds).eq("is_deleted", false);
    return ok({ folders: data ?? [], rootId: root });
  }
  const { data } = await admin().from("folders").select("id, name, parent_id")
    .eq("owner_id", user.id).eq("is_deleted", false).order("name");
  return ok({ folders: (data as Partial<FolderRow>[]) ?? [], rootId: null });
});
