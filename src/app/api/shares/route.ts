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

// Paylaşım listesi (yalnızca sahip)
export const GET = route(async (req, _ctx, user) => {
  const sp = new URL(req.url).searchParams;
  const itemType = sp.get("itemType") || "";
  const itemId = sp.get("itemId") || "";
  await ownerOnly(user.id, itemType, itemId);
  const { data } = await admin().from("shares").select("id, permission, shared_with_user_id")
    .eq("item_type", itemType).eq("item_id", itemId);
  const ids = (data ?? []).map((s) => s.shared_with_user_id);
  const users = ids.length ? (await admin().from("users").select("id, email, full_name").in("id", ids)).data ?? [] : [];
  const um = new Map(users.map((u) => [u.id, u]));
  return ok({
    shares: (data ?? []).map((s) => ({
      id: s.id, permission: s.permission,
      email: um.get(s.shared_with_user_id)?.email, fullName: um.get(s.shared_with_user_id)?.full_name,
    })),
  });
});

export const POST = route(async (req, _ctx, user) => {
  const b = await body<{ itemType?: string; itemId?: string; email?: string; permission?: string }>(req);
  await ownerOnly(user.id, b.itemType || "", b.itemId || "");
  if (b.permission !== "viewer" && b.permission !== "editor") throw new HttpError("Geçersiz izin türü.");
  const email = (b.email || "").trim().toLowerCase();
  if (!email) throw new HttpError("E-posta adresi girin.");
  if (email === user.email.toLowerCase()) throw new HttpError("Kendinizle paylaşım yapamazsınız.");
  const { data: target } = await admin().from("users").select("id").eq("email", email).maybeSingle();
  if (!target) throw new HttpError("Bu e-posta adresiyle kayıtlı bir kullanıcı bulunamadı.", 404);

  const { data: ex } = await admin().from("shares").select("id").eq("item_type", b.itemType!)
    .eq("item_id", b.itemId!).eq("shared_with_user_id", target.id).maybeSingle();
  if (ex) {
    await admin().from("shares").update({ permission: b.permission }).eq("id", ex.id);
  } else {
    const { error } = await admin().from("shares").insert({
      item_type: b.itemType, item_id: b.itemId, owner_id: user.id,
      shared_with_user_id: target.id, permission: b.permission,
    });
    if (error) throw error;
  }
  return ok({ ok: true });
});

async function ownShare(userId: string, shareId: string) {
  const { data } = await admin().from("shares").select("*").eq("id", shareId).maybeSingle();
  if (!data) throw notFound("Paylaşım bulunamadı.");
  if (data.owner_id !== userId) throw forbidden();
  return data;
}

// İzin güncelle
export const PATCH = route(async (req, _ctx, user) => {
  const b = await body<{ shareId?: string; permission?: string }>(req);
  if (b.permission !== "viewer" && b.permission !== "editor") throw new HttpError("Geçersiz izin türü.");
  const s = await ownShare(user.id, b.shareId || "");
  await admin().from("shares").update({ permission: b.permission }).eq("id", s.id);
  return ok({ ok: true });
});

// Paylaşımı kaldır
export const DELETE = route(async (req, _ctx, user) => {
  const shareId = new URL(req.url).searchParams.get("shareId") || "";
  const s = await ownShare(user.id, shareId);
  await admin().from("shares").delete().eq("id", s.id);
  return ok({ ok: true });
});
