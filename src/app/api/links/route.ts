import { randomBytes } from "crypto";
import { route, ok, forbidden, notFound, body, HttpError } from "@/lib/http";
import { admin } from "@/lib/supabase";
import { can, checkPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

async function ownerOnly(userId: string, itemType: string, itemId: string) {
  if (itemType !== "file" && itemType !== "folder") throw new HttpError("Geçersiz öğe türü.");
  const p = itemType === "file" ? await checkPermission(userId, "file", itemId) : await checkPermission(userId, "folder", itemId);
  if (!p.item) throw notFound();
  if (!can(p.role, "share") || p.item.is_deleted) throw forbidden();
}

export const GET = route(async (req, _ctx, user) => {
  const sp = new URL(req.url).searchParams;
  const itemType = sp.get("itemType") || "";
  const itemId = sp.get("itemId") || "";
  await ownerOnly(user.id, itemType, itemId);
  const { data } = await admin().from("public_links").select("token, is_active")
    .eq("item_type", itemType).eq("item_id", itemId).eq("is_active", true).maybeSingle();
  return ok({ token: data?.token ?? null });
});

// Genel bağlantı oluştur
export const POST = route(async (req, _ctx, user) => {
  const b = await body<{ itemType?: string; itemId?: string }>(req);
  await ownerOnly(user.id, b.itemType || "", b.itemId || "");
  const { data: ex } = await admin().from("public_links").select("token")
    .eq("item_type", b.itemType!).eq("item_id", b.itemId!).eq("is_active", true).maybeSingle();
  if (ex) return ok({ token: ex.token });
  const token = randomBytes(24).toString("base64url");
  const { error } = await admin().from("public_links").insert({
    token, item_type: b.itemType, item_id: b.itemId, owner_id: user.id,
  });
  if (error) throw error;
  return ok({ token }, 201);
});

// Bağlantıyı kapat
export const DELETE = route(async (req, _ctx, user) => {
  const sp = new URL(req.url).searchParams;
  const itemType = sp.get("itemType") || "";
  const itemId = sp.get("itemId") || "";
  await ownerOnly(user.id, itemType, itemId);
  await admin().from("public_links").delete().eq("item_type", itemType).eq("item_id", itemId);
  return ok({ ok: true });
});
