import { NextResponse } from "next/server";
import { modelKaydet } from "@/lib/butce/excelModel/depo";
import { hazirlaModel } from "@/lib/butce/excelModel/hazirla";
import { hataMesaji, kullanici, yuklenenDosya } from "../_ortak";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const zorla = new URL(request.url).searchParams.get("zorla") === "1";
  try {
    const { buf, ad } = await yuklenenDosya(request);
    const { bytes, meta, gider, log } = hazirlaModel(buf, { dosyaAdi: ad, yukleyen: await kullanici(), zorla });
    await modelKaydet(bytes, meta, gider);
    return NextResponse.json({ ok: true, versiyon: meta.versiyon, dogrulama: meta.dogrulama, dondurma: meta.dondurma, log });
  } catch (e) {
    const dogrulama = (e as { dogrulama?: unknown }).dogrulama ?? null;
    return NextResponse.json({ error: hataMesaji(e), dogrulama }, { status: dogrulama ? 422 : 500 });
  }
}
