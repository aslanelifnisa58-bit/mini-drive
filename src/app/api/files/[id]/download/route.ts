import { route, forbidden, notFound, downloadResponse } from "@/lib/http";
import { admin, bucket } from "@/lib/supabase";
import { can, checkPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

// Özgün dosya adıyla indirme (Content-Disposition: attachment)
export const GET = route(async (_req, ctx, user) => {
  const p = await checkPermission(user.id, "file", ctx.params.id);
  if (!p.item) throw notFound("Dosya bulunamadı.");
  if (!can(p.role, "view")) throw forbidden();
  const { data, error } = await admin().storage.from(bucket()).download(p.item.storage_path);
  if (error || !data) throw new Error("Dosya depodan okunamadı.");
  return downloadResponse(await data.arrayBuffer(), p.item.name, p.item.mime_type);
});
