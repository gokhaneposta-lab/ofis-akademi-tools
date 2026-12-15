import { NextResponse } from "next/server";
import { aktifMeta } from "@/lib/butce/excelModel/depo";
import { useBlobStorage as blobAktif } from "@/lib/butce/paths";
import { vercelBlobGerekliMesaji } from "@/lib/butce/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const meta = await aktifMeta();
  return NextResponse.json({ meta, blob: blobAktif(), blobUyari: vercelBlobGerekliMesaji() });
}
