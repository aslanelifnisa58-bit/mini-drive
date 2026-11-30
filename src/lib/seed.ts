import bcrypt from "bcryptjs";
import { deflateSync } from "zlib";
import { admin, bucket } from "./supabase";
import { purgeFiles } from "./tree";
import { FileRow } from "./permissions";

export const DEMO = [
  { id: "00000000-0000-4000-8000-00000000000a", name: "Demo Kullanıcı A", email: "a@demo.com" },
  { id: "00000000-0000-4000-8000-00000000000b", name: "Demo Kullanıcı B", email: "b@demo.com" },
];
const DEMO_PASSWORD = "Demo1234";

// ---- Örnek dosya üreticileri (yerel dosya sistemi kullanılmaz, bellekte üretilir) ----
function crc32(buf: Buffer) {
  let c, crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = (crc ^ buf[i]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function makePng(r: number, g: number, b: number): Buffer {
  const w = 96, h = 96;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = Math.min(255, r + x); raw[o + 1] = Math.min(255, g + y); raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}
function makePdf(text: string): Buffer {
  const safe = text.replace(/[^\x20-\x7e]/g, "?").replace(/[()\\]/g, "");
  const stream = `BT /F1 22 Tf 72 720 Td (${safe}) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => (out += String(o).padStart(10, "0") + " 00000 n \n"));
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, "latin1");
}

async function ensureBucket() {
  const { data } = await admin().storage.getBucket(bucket());
  if (!data) await admin().storage.createBucket(bucket(), { public: false });
}

async function wipeUser(id: string) {
  const { data } = await admin().from("files").select("*").eq("owner_id", id);
  await purgeFiles((data as FileRow[]) ?? []);
  await admin().from("shares").delete().eq("owner_id", id);
  await admin().from("shares").delete().eq("shared_with_user_id", id);
  await admin().from("public_links").delete().eq("owner_id", id);
  await admin().from("folders").delete().eq("owner_id", id);
}

async function mkFolder(owner: string, name: string, parent: string | null) {
  const { data, error } = await admin().from("folders")
    .insert({ name, owner_id: owner, parent_id: parent }).select("id").single();
  if (error) throw new Error(error.message);
  return data.id as string;
}
async function mkFile(owner: string, folder: string | null, name: string, mime: string, buf: Buffer, starred = false) {
  const path = `${owner}/${crypto.randomUUID()}-${name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const up = await admin().storage.from(bucket()).upload(path, buf, { contentType: mime });
  if (up.error) throw new Error(up.error.message);
  await admin().from("files").insert({
    name, storage_path: path, mime_type: mime, size_bytes: buf.length,
    owner_id: owner, folder_id: folder, is_starred: starred,
  });
}

/** Demo hesapları ve örnek verileri hazırlar. reset=true ise sıfırlar. */
export async function ensureSeed(reset = false) {
  await ensureBucket();
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const ids: string[] = [];
  for (const d of DEMO) {
    const { data: ex } = await admin().from("users").select("id").eq("email", d.email).maybeSingle();
    if (!ex) {
      const { error } = await admin().from("users").insert({
        id: d.id, full_name: d.name, email: d.email, password_hash: hash,
      });
      if (error) throw new Error(error.message);
      ids.push(d.id);
    } else {
      ids.push(ex.id);
      if (reset) await admin().from("users").update({ full_name: d.name, password_hash: hash }).eq("id", ex.id);
    }
  }
  const [a, b] = ids;
  if (reset) { await wipeUser(a); await wipeUser(b); }

  const { data: has } = await admin().from("folders").select("id").eq("owner_id", a).eq("name", "Dersler").limit(1);
  if (has && has.length) return { created: false };

  const dersler = await mkFolder(a, "Dersler", null);
  const bto = await mkFolder(a, "BTÖ-303", dersler);
  const odev = await mkFolder(a, "Ödevler", bto);
  const foto = await mkFolder(a, "Fotoğraflar", null);
  const ortak = await mkFolder(a, "Ortak Çalışma", null);

  await mkFile(a, dersler, "ders-programi.pdf", "application/pdf", makePdf("Ders Programi - Mini Drive"), true);
  await mkFile(a, bto, "proje-sunumu.pdf", "application/pdf", makePdf("BTO-303 Proje Sunumu"));
  await mkFile(a, odev, "odev-1.pdf", "application/pdf", makePdf("Odev 1 - Bulut Depolama"));
  await mkFile(a, odev, "ekran-goruntusu.png", "image/png", makePng(40, 90, 200));
  await mkFile(a, foto, "gun-batimi.png", "image/png", makePng(230, 90, 40), true);
  await mkFile(a, ortak, "ortak-not.pdf", "application/pdf", makePdf("Ortak Calisma Notu"));
  await mkFile(a, null, "kapak.png", "image/png", makePng(20, 160, 120));

  const bDocs = await mkFolder(b, "B'nin Belgeleri", null);
  await mkFile(b, bDocs, "b-belgesi.pdf", "application/pdf", makePdf("B Kullanicisi Belgesi"));

  await admin().from("shares").insert([
    { item_type: "folder", item_id: dersler, owner_id: a, shared_with_user_id: b, permission: "viewer" },
    { item_type: "folder", item_id: ortak, owner_id: a, shared_with_user_id: b, permission: "editor" },
  ]);
  return { created: true };
}
