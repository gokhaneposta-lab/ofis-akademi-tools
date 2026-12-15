import { get } from "@vercel/blob";
import { cookies } from "next/headers";
import { getButceLoggedInUser } from "@/lib/butce/auth";
import { giderImportOku } from "@/lib/butce/excelModel/depo";
import { hesapla } from "@/lib/butce/excelModel/hesapla";
import type { Degisiklikler, HesapSonucu, ModelMeta } from "@/lib/butce/excelModel/types";

export async function kullanici(): Promise<string | null> {
  return getButceLoggedInUser(await cookies()) ?? null;
}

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

/** İstemci dosyayı ya Blob'a yükleyip yolunu (JSON) ya da doğrudan multipart olarak gönderir. */
export async function yuklenenDosya(request: Request): Promise<{ buf: Buffer; ad: string }> {
  const tip = request.headers.get("content-type") ?? "";
  if (tip.includes("multipart/form-data")) {
    const form = await request.formData();
    const f = form.get("file");
    if (!(f instanceof File)) throw new Error("Dosya bulunamadı");
    return { buf: Buffer.from(await f.arrayBuffer()), ad: f.name };
  }
  const body = (await request.json()) as { pathname?: string; ad?: string };
  const pathname = String(body.pathname ?? "");
  if (!pathname.startsWith("butce-uploads/")) throw new Error("Geçersiz blob yolu");
  const blob = await get(pathname, { access: "private" });
  if (!blob?.stream) throw new Error("Yüklenen dosya okunamadı");
  return { buf: await streamToBuffer(blob.stream), ad: body.ad || pathname.split("/").pop() || "dosya.xlsx" };
}

export async function modelleHesapla(bytes: Buffer, meta: ModelMeta, d: Degisiklikler): Promise<{ sonuc: HesapSonucu; uyarilar: string[] }> {
  const anahtar = d.gider?.importAnahtari;
  let giderImport = null;
  if (anahtar) {
    giderImport = await giderImportOku(anahtar);
    if (!giderImport) throw new Error("Seçili gider import dosyası bulunamadı; gider listesini yeniden yükleyin.");
  }
  return hesapla(bytes, meta, d, giderImport);
}

export const hataMesaji = (e: unknown) => (e instanceof Error ? e.message : String(e));
