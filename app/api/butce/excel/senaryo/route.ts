import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { aktifModel, senaryolar, senaryolarKaydet } from "@/lib/butce/excelModel/depo";
import type { Degisiklikler, Senaryo } from "@/lib/butce/excelModel/types";
import { hataMesaji, kullanici, modelleHesapla } from "../_ortak";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ senaryolar: await senaryolar() });
}

/** Yeni senaryo ya da id verilirse güncelleme; özet metrikler aktif modelle hesaplanır. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { id?: string; ad?: string; aciklama?: string; degisiklikler?: Degisiklikler };
    const ad = String(body.ad ?? "").trim();
    if (!ad) return NextResponse.json({ error: "Senaryo adı gerekli." }, { status: 400 });
    const m = await aktifModel();
    if (!m) return NextResponse.json({ error: "Henüz bütçe Excel'i yüklenmedi." }, { status: 404 });
    const degisiklikler = body.degisiklikler ?? {};
    const { sonuc, uyarilar } = await modelleHesapla(m.bytes, m.meta, degisiklikler);

    const liste = await senaryolar();
    const simdi = new Date().toISOString();
    const eski = body.id ? liste.find((s) => s.id === body.id) : undefined;
    const s: Senaryo = {
      id: eski?.id ?? randomUUID(),
      ad,
      aciklama: String(body.aciklama ?? eski?.aciklama ?? ""),
      olusturan: eski?.olusturan ?? (await kullanici()),
      olusturmaIso: eski?.olusturmaIso ?? simdi,
      guncellemeIso: simdi,
      modelVersiyon: m.meta.versiyon,
      degisiklikler,
      ozet: sonuc.ozet,
    };
    const yeni = eski ? liste.map((x) => (x.id === s.id ? s : x)) : [...liste, s];
    await senaryolarKaydet(yeni);
    return NextResponse.json({ senaryo: s, senaryolar: yeni, uyarilar });
  } catch (e) {
    return NextResponse.json({ error: hataMesaji(e) }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const liste = await senaryolar();
  const yeni = liste.filter((s) => s.id !== id);
  if (yeni.length === liste.length) return NextResponse.json({ error: "Senaryo bulunamadı." }, { status: 404 });
  await senaryolarKaydet(yeni);
  return NextResponse.json({ senaryolar: yeni });
}
