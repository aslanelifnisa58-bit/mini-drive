import { admin } from "./supabase";
import { HttpError } from "./http";

export interface Detected {
  mime: string;
  exts: string[];
}

/** Magic bytes ile gerçek içerik türü tespiti. */
export function detectType(b: Uint8Array): Detected | null {
  const eq = (off: number, sig: number[]) => sig.every((v, i) => b[off + i] === v);
  if (b.length >= 3 && eq(0, [0xff, 0xd8, 0xff])) return { mime: "image/jpeg", exts: ["jpg", "jpeg"] };
  if (b.length >= 8 && eq(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return { mime: "image/png", exts: ["png"] };
  if (b.length >= 12 && eq(0, [0x52, 0x49, 0x46, 0x46]) && eq(8, [0x57, 0x45, 0x42, 0x50]))
    return { mime: "image/webp", exts: ["webp"] };
  if (b.length >= 4 && eq(0, [0x25, 0x50, 0x44, 0x46])) return { mime: "application/pdf", exts: ["pdf"] };
  return null;
}

export function splitExt(name: string): { base: string; ext: string } {
  const i = name.lastIndexOf(".");
  if (i <= 0) return { base: name, ext: "" };
  return { base: name.slice(0, i), ext: name.slice(i) };
}

/** Yol karakterlerini, null byte ve kontrol karakterlerini temizler. */
export function sanitizeFileName(raw: string): string {
  let n = String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .split(/[\\/]/)
    .pop() as string;
  n = n.replace(/[<>:"|?*]/g, "").replace(/\.{2,}/g, ".").trim().replace(/^\.+/, "");
  if (n.length > 150) {
    const { base, ext } = splitExt(n);
    n = base.slice(0, 150 - ext.length) + ext;
  }
  return n || "dosya";
}

export function forceExt(name: string, det: Detected): string {
  const { base, ext } = splitExt(name);
  if (ext && det.exts.includes(ext.slice(1).toLowerCase())) return name;
  return `${base || "dosya"}.${det.exts[0]}`;
}

/** Storage anahtarı için yalnızca ASCII güvenli ad. */
export function storageSafeName(name: string): string {
  const map: Record<string, string> = { ç: "c", Ç: "C", ğ: "g", Ğ: "G", ı: "i", İ: "I", ö: "o", Ö: "O", ş: "s", Ş: "S", ü: "u", Ü: "U" };
  return name
    .replace(/[çÇğĞıİöÖşŞüÜ]/g, (c) => map[c])
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 100);
}

export function uniqueName(name: string, existingLower: Set<string>): string {
  if (!existingLower.has(name.toLowerCase())) return name;
  const { base, ext } = splitExt(name);
  for (let i = 1; i < 10000; i++) {
    const c = `${base} (${i})${ext}`;
    if (!existingLower.has(c.toLowerCase())) return c;
  }
  return `${base} (${Date.now()})${ext}`;
}

export async function activeFileNames(ownerId: string, folderId: string | null, excludeId?: string) {
  let q = admin().from("files").select("id, name").eq("owner_id", ownerId).eq("is_deleted", false);
  q = folderId ? q.eq("folder_id", folderId) : q.is("folder_id", null);
  const { data } = await q;
  return new Set((data ?? []).filter((r) => r.id !== excludeId).map((r) => String(r.name).toLowerCase()));
}

export async function folderNameTaken(ownerId: string, parentId: string | null, name: string, excludeId?: string) {
  let q = admin().from("folders").select("id, name").eq("owner_id", ownerId).eq("is_deleted", false);
  q = parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null);
  const { data } = await q;
  return (data ?? []).some((r) => r.id !== excludeId && String(r.name).toLowerCase() === name.toLowerCase());
}

export function validateFolderName(raw: unknown): string {
  const name = typeof raw === "string" ? raw.trim() : "";
  if (!name) throw new HttpError("Klasör adı boş olamaz.");
  if (name.length > 100) throw new HttpError("Klasör adı en fazla 100 karakter olabilir.");
  if (/[\u0000-\u001f\u007f/\\]/.test(name)) throw new HttpError("Klasör adı geçersiz karakterler içeriyor.");
  return name;
}

export const TR_FORMATS = "JPG, PNG, WEBP ve PDF";
