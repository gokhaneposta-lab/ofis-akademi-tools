import { NextResponse } from "next/server";
import { aktifModel } from "@/lib/butce/excelModel/depo";
import type { Degisiklikler } from "@/lib/butce/excelModel/types";
import { hataMesaji, modelleHesapla } from "../_ortak";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const m = await aktifModel();
    if (!m) return NextResponse.json({ error: "Henüz bütçe Excel'i yüklenmedi." }, { status: 404 });
    const body = (await request.json()) as { degisiklikler?: Degisiklikler };
    const { sonuc, uyarilar } = await modelleHesapla(m.bytes, m.meta, body.degisiklikler ?? {});
    return NextResponse.json({ versiyon: m.meta.versiyon, sonuc, uyarilar });
  } catch (e) {
    return NextResponse.json({ error: hataMesaji(e) }, { status: 500 });
  }
}
