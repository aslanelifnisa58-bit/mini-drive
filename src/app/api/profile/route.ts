import { route, ok, fail, body } from "@/lib/http";
import { admin } from "@/lib/supabase";
import { QUOTA_BYTES } from "@/lib/supabase";
import { ownerUsage, purgeFiles } from "@/lib/tree";
import { endSession } from "@/lib/session";
import { FileRow } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export const GET = route(async (_req, _ctx, user) => {
  const used = await ownerUsage(user.id);
  return ok({ user: { id: user.id, fullName: user.full_name, email: user.email }, used, quota: QUOTA_BYTES });
});

export const PATCH = route(async (req, _ctx, user) => {
  const { fullName } = await body<{ fullName?: string }>(req);
  const name = typeof fullName === "string" ? fullName.trim() : "";
  if (!name) return fail("Ad soyad boş olamaz.");
  if (name.length > 80) return fail("Ad soyad en fazla 80 karakter olabilir.");
  await admin().from("users").update({ full_name: name }).eq("id", user.id);
  return ok({ ok: true, fullName: name });
});

export const DELETE = route(async (req, _ctx, user) => {
  const { confirm } = await body<{ confirm?: boolean }>(req);
  if (confirm !== true) return fail("Hesap silme işlemi onaylanmadı.");
  // 1) Storage'daki tüm dosyalar
  const { data } = await admin().from("files").select("*").eq("owner_id", user.id);
  await purgeFiles((data as FileRow[]) ?? []);
  // 2) Veri tabanı: paylaşımlar, bağlantılar, klasörler, kullanıcı
  await admin().from("shares").delete().eq("owner_id", user.id);
  await admin().from("shares").delete().eq("shared_with_user_id", user.id);
  await admin().from("public_links").delete().eq("owner_id", user.id);
  await admin().from("folders").delete().eq("owner_id", user.id);
  await admin().from("users").delete().eq("id", user.id);
  endSession();
  return ok({ ok: true });
});
