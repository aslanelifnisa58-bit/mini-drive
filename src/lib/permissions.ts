import { admin } from "./supabase";

export type Role = "owner" | "editor" | "viewer";
export type Action = "view" | "edit" | "delete" | "share";
export type ItemType = "folder" | "file";

export interface FolderRow {
  id: string;
  name: string;
  owner_id: string;
  parent_id: string | null;
  is_deleted: boolean;
  deleted_at: string | null;
  created_at: string;
}
export interface FileRow {
  id: string;
  name: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  owner_id: string;
  folder_id: string | null;
  is_deleted: boolean;
  deleted_at: string | null;
  is_starred: boolean;
  created_at: string;
}

/** Klasörden köke doğru ata zinciri (kendisi dahil, ilk eleman = klasörün kendisi). */
export async function getFolderChain(folderId: string | null): Promise<FolderRow[]> {
  const chain: FolderRow[] = [];
  const seen = new Set<string>();
  let current = folderId;
  while (current && !seen.has(current) && chain.length < 200) {
    seen.add(current);
    const { data } = await admin().from("folders").select("*").eq("id", current).maybeSingle();
    if (!data) break;
    chain.push(data as FolderRow);
    current = (data as FolderRow).parent_id;
  }
  return chain;
}

export function can(role: Role | null, action: Action): boolean {
  if (!role) return false;
  if (action === "view") return true;
  if (action === "edit") return role === "owner" || role === "editor";
  return role === "owner"; // delete, share
}

export interface PermResult<T> {
  role: Role | null;
  ownerId: string | null;
  item: T | null;
  chain: FolderRow[];
}

/**
 * Merkezi yetki kontrolü.
 * - Sahip: tam yetki
 * - Doğrudan veya üst klasörden miras alınan paylaşım: editor / viewer
 * - Çöpteki öğelere yalnızca sahibi erişebilir
 */
export async function checkPermission(
  userId: string,
  itemType: "folder",
  itemId: string
): Promise<PermResult<FolderRow>>;
export async function checkPermission(
  userId: string,
  itemType: "file",
  itemId: string
): Promise<PermResult<FileRow>>;
export async function checkPermission(
  userId: string,
  itemType: ItemType,
  itemId: string
): Promise<PermResult<FolderRow | FileRow>> {
  let item: FolderRow | FileRow | null = null;
  let chain: FolderRow[] = [];

  if (itemType === "file") {
    const { data } = await admin().from("files").select("*").eq("id", itemId).maybeSingle();
    item = (data as FileRow) ?? null;
    if (item) chain = await getFolderChain((item as FileRow).folder_id);
  } else {
    const { data } = await admin().from("folders").select("*").eq("id", itemId).maybeSingle();
    item = (data as FolderRow) ?? null;
    if (item) chain = await getFolderChain(item.id);
  }
  if (!item) return { role: null, ownerId: null, item: null, chain };

  const ownerId = item.owner_id;
  if (ownerId === userId) return { role: "owner", ownerId, item, chain };

  if (item.is_deleted || chain.some((f) => f.is_deleted)) {
    return { role: null, ownerId, item, chain };
  }

  const ids = chain.map((f) => f.id);
  if (itemType === "file") ids.push(itemId);
  if (ids.length === 0) return { role: null, ownerId, item, chain };

  const { data: shares } = await admin()
    .from("shares")
    .select("permission")
    .eq("shared_with_user_id", userId)
    .in("item_id", ids);
  let role: Role | null = null;
  for (const s of shares ?? []) {
    if (s.permission === "editor") role = "editor";
    else if (!role) role = "viewer";
  }
  return { role, ownerId, item, chain };
}
