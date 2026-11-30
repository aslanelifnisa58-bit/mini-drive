import { route, ok, forbidden, notFound } from "@/lib/http";
import { admin } from "@/lib/supabase";
import { can, checkPermission, FileRow } from "@/lib/permissions";
import { escapeLike, withThumbs } from "@/lib/thumbs";

export const dynamic = "force-dynamic";

const FOLDER_COLS = "id, name, parent_id, owner_id, created_at";

export const GET = route(async (req, _ctx, user) => {
  const sp = new URL(req.url).searchParams;
  const view = sp.get("view") || "my";
  const folderId = sp.get("folder") || null;

  if (view === "starred") {
    const { data } = await admin().from("files").select("*")
      .eq("owner_id", user.id).eq("is_deleted", false).eq("is_starred", true).order("name");
    return ok({ folders: [], files: await withThumbs((data as FileRow[]) ?? []), breadcrumb: [], role: "owner" });
  }

  if (view === "search") {
    const q = (sp.get("q") || "").trim().slice(0, 100);
    if (!q) return ok({ folders: [], files: [], breadcrumb: [], role: "owner" });
    const pat = `%${escapeLike(q)}%`;
    const [f, fl] = await Promise.all([
      admin().from("folders").select(FOLDER_COLS).eq("owner_id", user.id).eq("is_deleted", false).ilike("name", pat).order("name"),
      admin().from("files").select("*").eq("owner_id", user.id).eq("is_deleted", false).ilike("name", pat).order("name"),
    ]);
    return ok({ folders: f.data ?? [], files: await withThumbs((fl.data as FileRow[]) ?? []), breadcrumb: [], role: "owner" });
  }

  // view === "my": Ana Klasör veya belirli bir klasör
  if (!folderId) {
    const [f, fl] = await Promise.all([
      admin().from("folders").select(FOLDER_COLS).eq("owner_id", user.id).eq("is_deleted", false).is("parent_id", null).order("name"),
      admin().from("files").select("*").eq("owner_id", user.id).eq("is_deleted", false).is("folder_id", null).order("name"),
    ]);
    return ok({ folders: f.data ?? [], files: await withThumbs((fl.data as FileRow[]) ?? []), breadcrumb: [], role: "owner", folderId: null });
  }

  const p = await checkPermission(user.id, "folder", folderId);
  if (!p.item) throw notFound("Klasör bulunamadı.");
  if (!can(p.role, "view") || p.item.is_deleted) throw forbidden();

  const [f, fl] = await Promise.all([
    admin().from("folders").select(FOLDER_COLS).eq("parent_id", folderId).eq("is_deleted", false).order("name"),
    admin().from("files").select("*").eq("folder_id", folderId).eq("is_deleted", false).order("name"),
  ]);

  // Breadcrumb: kökten klasöre. Sahip değilse yalnızca erişimi olduğu en üst klasörden başlar.
  let path = [...p.chain].reverse();
  if (p.role !== "owner") {
    const { data: sh } = await admin().from("shares").select("item_id")
      .eq("shared_with_user_id", user.id).in("item_id", path.map((x) => x.id));
    const shared = new Set((sh ?? []).map((s) => s.item_id));
    const idx = path.findIndex((x) => shared.has(x.id));
    if (idx > 0) path = path.slice(idx);
  }
  return ok({
    folders: f.data ?? [],
    files: await withThumbs((fl.data as FileRow[]) ?? []),
    breadcrumb: path.map((x) => ({ id: x.id, name: x.name })),
    role: p.role,
    folderId,
    ownerId: p.ownerId,
  });
});
