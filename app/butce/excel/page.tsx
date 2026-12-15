import type { Metadata } from "next";
import ExcelButceClient from "@/components/butce/excel/ExcelButceClient";

export const metadata: Metadata = {
  title: "Excel Bütçe — Bereket Grup 2027",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function ExcelButcePage() {
  return <ExcelButceClient />;
}
