import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { get, put } from "@vercel/blob";
import { localPrivateDir, useBlobStorage as blobAktif } from "../paths";
import type { GiderVeri, ModelMeta, Senaryo } from "./types";

const BLOB_PREFIX = "butce-private/excel-model/";

export const DOSYA = {
  model: (versiyon: string) => `model-${versiyon}.bin`,
  meta: "aktif-meta.json",
  gider: (versiyon: string) => `gider-${versiyon}.json`,
  senaryolar: "senaryolar.json",
  giderImport: (id: string) => `gider-import-${id}.json`,
} as const;

async function streamToBuffer(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function yaz(ad: string, icerik: Buffer | string): Promise<void> {
  if (blobAktif()) {
    await put(BLOB_PREFIX + ad, icerik, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: ad.endsWith(".json") ? "application/json" : "application/octet-stream",
    });
    return;
  }
  const p = join(localPrivateDir(), "excel-model", ad);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, icerik);
}

export async function oku(ad: string): Promise<Buffer | null> {
  if (blobAktif()) {
    try {
      const r = await get(BLOB_PREFIX + ad, { access: "private" });
      if (!r || r.statusCode === 304 || !r.stream) return null;
      return await streamToBuffer(r.stream);
    } catch {
      return null;
    }
  }
  const p = join(localPrivateDir(), "excel-model", ad);
  return existsSync(p) ? readFileSync(p) : null;
}

async function okuJson<T>(ad: string): Promise<T | null> {
  const b = await oku(ad);
  return b ? (JSON.parse(b.toString("utf8")) as T) : null;
}

const yazJson = (ad: string, v: unknown) => yaz(ad, JSON.stringify(v));

/* Sıcak lambda'da model baytlarını yeniden indirmemek için süreç içi önbellek. */
let onbellek: { versiyon: string; bytes: Buffer; meta: ModelMeta } | null = null;

export async function aktifMeta(): Promise<ModelMeta | null> {
  return okuJson<ModelMeta>(DOSYA.meta);
}

export async function aktifModel(): Promise<{ bytes: Buffer; meta: ModelMeta } | null> {
  const meta = await aktifMeta();
  if (!meta) return null;
  if (onbellek?.versiyon === meta.versiyon) return { bytes: onbellek.bytes, meta };
  const bytes = await oku(DOSYA.model(meta.versiyon));
  if (!bytes) return null;
  onbellek = { versiyon: meta.versiyon, bytes, meta };
  return { bytes, meta };
}

export async function modelKaydet(bytes: Buffer, meta: ModelMeta, gider: GiderVeri): Promise<void> {
  await yaz(DOSYA.model(meta.versiyon), bytes);
  await yazJson(DOSYA.gider(meta.versiyon), gider);
  await yazJson(DOSYA.meta, meta);
  onbellek = { versiyon: meta.versiyon, bytes, meta };
}

export async function bazGider(versiyon: string): Promise<GiderVeri | null> {
  return okuJson<GiderVeri>(DOSYA.gider(versiyon));
}

export async function giderImportKaydet(id: string, veri: GiderVeri): Promise<void> {
  await yazJson(DOSYA.giderImport(id), veri);
}

export async function giderImportOku(id: string): Promise<GiderVeri | null> {
  if (!/^[a-z0-9-]+$/i.test(id)) return null;
  return okuJson<GiderVeri>(DOSYA.giderImport(id));
}

export async function senaryolar(): Promise<Senaryo[]> {
  return (await okuJson<Senaryo[]>(DOSYA.senaryolar)) ?? [];
}

export async function senaryolarKaydet(liste: Senaryo[]): Promise<void> {
  await yazJson(DOSYA.senaryolar, liste);
}
