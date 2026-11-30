import { publicRoute, ok, downloadResponse } from "@/lib/http";
import { admin, bucket, SIGNED_URL_SECONDS } from "@/lib/supabase";
import { fileInLink, loadLink } from "@/lib/publiclink";

export const dynamic = "force-dynamic";

// ?mode=url (önizleme için 60 sn Signed URL) | ?mode=download (özgün adla indirme)
export const GET = publicRoute(async (req, ctx) => {
  const link = await loadLink(ctx.params.token);
  const file = await fileInLink(link, ctx.params.fileId);
  const mode = new URL(req.url).searchParams.get("mode");
  if (mode === "download") {
    const { data, error } = await admin().storage.from(bucket()).download(file.storage_path);
    if (error || !data) throw new Error("Dosya depodan okunamadı.");
    return downloadResponse(await data.arrayBuffer(), file.name, file.mime_type);
  }
  const { data, error } = await admin().storage.from(bucket()).createSignedUrl(file.storage_path, SIGNED_URL_SECONDS);
  if (error || !data) throw new Error("Bağlantı üretilemedi.");
  return ok({ url: data.signedUrl, name: file.name, mime: file.mime_type });
});
