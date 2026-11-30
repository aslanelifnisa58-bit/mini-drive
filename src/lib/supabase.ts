import { createClient, SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** Yalnızca sunucu tarafında kullanılır (service role). */
export function admin(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Supabase ortam değişkenleri eksik.");
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

export function bucket(): string {
  return process.env.SUPABASE_STORAGE_BUCKET || "mini-drive-files";
}

export const SIGNED_URL_SECONDS = 60;
export const MAX_FILE_BYTES = 3 * 1024 * 1024;
export const QUOTA_BYTES = 20 * 1024 * 1024;
