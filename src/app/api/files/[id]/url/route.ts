import { route, ok, forbidden, notFound } from "@/lib/http";
import { admin, bucket, SIGNED_URL_SECONDS } from "@/lib/supabase";
import { can, checkPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

// Yetki kontrolünden sonra 60 sn geçerli Signed URL üretir (önizleme için).
export const GET = route(async (_req, ctx, user) => {
  const p = await checkPermission(user.id, "file", ctx.params.id);
  if (!p.item) throw notFound("Dosya bulunamadı.");
  if (!can(p.role, "view")) throw forbidden();
  const { data, error } = await admin().storage.from(bucket()).createSignedUrl(p.item.storage_path, SIGNED_URL_SECONDS);
  if (error || !data) throw new Error("Bağlantı üretilemedi.");
  return ok({ url: data.signedUrl, name: p.item.name, mime: p.item.mime_type, expiresIn: SIGNED_URL_SECONDS });
});
