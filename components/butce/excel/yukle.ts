import { upload } from "@vercel/blob/client";

const guvenliAd = (ad: string) =>
  ad
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "dosya.xlsx";

/** Blob varsa önce Blob'a yükleyip yolunu, yoksa (yerel geliştirme) dosyayı multipart gönderir. */
export async function dosyaYukle<T>(url: string, file: File, tur: string, blob: boolean, durum: (m: string) => void): Promise<T> {
  let res: Response;
  if (blob) {
    const b = await upload(`butce-uploads/${tur}/${Date.now()}-${guvenliAd(file.name)}`, file, {
      access: "private",
      handleUploadUrl: "/api/butce/upload/blob",
      clientPayload: JSON.stringify({ kind: tur, originalName: file.name }),
      multipart: file.size > 20 * 1024 * 1024,
      onUploadProgress: ({ percentage }) => durum(`Dosya yükleniyor… %${Math.round(percentage)}`),
    });
    durum("Dosya yüklendi, sunucuda işleniyor…");
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pathname: b.pathname, ad: file.name }) });
  } else {
    const fd = new FormData();
    fd.append("file", file);
    durum("Sunucuda işleniyor…");
    res = await fetch(url, { method: "POST", body: fd });
  }
  const raw = await res.text();
  let j: T & { error?: string } = {} as T & { error?: string };
  try {
    j = raw ? JSON.parse(raw) : j;
  } catch {
    /* zaman aşımı vb. HTML gövde */
  }
  if (!res.ok) {
    const e = new Error(`${j.error ?? "İşlem başarısız"} (HTTP ${res.status})`);
    (e as Error & { detay?: unknown }).detay = j;
    throw e;
  }
  return j;
}
