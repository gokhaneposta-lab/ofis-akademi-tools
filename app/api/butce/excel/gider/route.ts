import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { aktifMeta, bazGider, giderImportKaydet, giderImportOku } from "@/lib/butce/excelModel/depo";
import { giderExcelOku, giderToplamTl } from "@/lib/butce/excelModel/giderImport";
import { hataMesaji, yuklenenDosya } from "../_ortak";

export const runtime = "nodejs";
export const maxDuration = 120;
export const dynamic = "force-dynamic";

/** ?import=<id> verilirse o import, yoksa modeldeki baz gider listesi */
export async function GET(request: Request) {
  const meta = await aktifMeta();
  if (!meta) return NextResponse.json({ error: "Henüz bütçe Excel'i yüklenmedi." }, { status: 404 });
  const id = new URL(request.url).searchParams.get("import");
  const veri = id ? await giderImportOku(id) : await bazGider(meta.versiyon);
  if (!veri) return NextResponse.json({ error: "Gider listesi bulunamadı." }, { status: 404 });
  return NextResponse.json({ veri, toplamTl: giderToplamTl(veri) });
}

export async function POST(request: Request) {
  try {
    const meta = await aktifMeta();
    if (!meta) return NextResponse.json({ error: "Önce bütçe Excel'ini yükleyin." }, { status: 404 });
    const { buf, ad } = await yuklenenDosya(request);
    const { veri, sayfa, eslesmeyenBaslik } = giderExcelOku(buf, meta.girdiler.gider.basliklar, meta.girdiler.gider.kapasite);
    const id = randomUUID();
    await giderImportKaydet(id, veri);
    return NextResponse.json({ id, ad, sayfa, satirSayisi: veri.satirlar.length, toplamTl: giderToplamTl(veri), eslesmeyenBaslik });
  } catch (e) {
    return NextResponse.json({ error: hataMesaji(e) }, { status: 400 });
  }
}
