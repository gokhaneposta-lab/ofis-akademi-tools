/** Bütçe Excel'inin (Bereket Grup 2027 Bütçe Modülü) yapısına dair sabitler. 1 tabanlı satır/sütun. */

export const SAYFA = {
  parametreler: "Parametreler",
  primHedef: "Prim_Hedef",
  makro: "Ek-1 Makro",
  gider: "Gider_Bütçe",
  sGt: "S_GT",
  eGt: "E_GT",
  sBilanco: "S_Bilanço",
  eBilanco: "E_Bilanço",
  konsolideGt: "Konsolide GT",
  konsolideBilanco: "Konsolide Bilanço",
  nakitOzet: "Nakit Akış Özet",
} as const;

/**
 * Kullanıcının değiştirebileceği hücre bölgeleri (sayfa → 1 tabanlı sütun aralığı).
 * Bu bölgelerdeki formül olmayan (boş dahil) hücreler girdi sayılır; bunlara bağlı formüller
 * dondurulmaz. Bölge eklemek güvenlidir (yalnızca hesap süresini artırır).
 */
export const GIRDI_BOLGELERI: Record<string, [number, number]> = {
  Parametreler: [1, 10],
  Prim_Hedef: [5, 40],
  "Ek-1 Makro": [1, 60],
  Gider_Bütçe: [1, 19],
  Genel_Gider_Girdi: [1, 60],
  NA_Varsayım: [1, 60],
  Bilanço_Manuel: [1, 60],
  Bilanço_Yöntem: [1, 60],
  Bilanço_Oranları: [1, 60],
  Yatırım_Plan: [1, 60],
  Tarife_Dağıtım: [1, 60],
  Havuz_Dağıtım: [1, 60],
  "Konsolide GT": [2, 2],
};

/** Web'in gösterdiği sayfalar; bunların öncülleri dışındaki formüller hesaplamadan çıkarılır. */
export const HEDEF_SAYFALAR = [
  "S_GT",
  "S_Bilanço",
  "E_GT",
  "E_Bilanço",
  "Konsolide GT",
  "Konsolide Bilanço",
  "Nakit Akış Özet",
  "S_Nakit_Akış",
  "E_Nakit_Akış",
  "S_Motor",
  "E_Motor",
  "Prim_Hedef",
  "Parametreler",
];

export const PRIM = { ilkSatir: 6, sirket: 1, kanal1: 2, kanal2: 3, tarife: 4, ys2026: 5, oncekiSurum: 6, hesaplanan: 7, kullanilan: 8, hedef2026: 20, artis: 22, elle: 23 };

export const PARAMETRE = { ilkSatir: 4, etiket: 1, deger: 2, aciklama: 4 };

export const MAKRO = { baslikSatir: 3, ilkSatir: 4, sonSatir: 15, ilkSutun: 3, sonSutun: 13 };

export const GIDER = { baslikSatir: 2, ilkSatir: 3, sonSatir: 4167, sutunSayisi: 19 };

/** GT sayfaları: A=hesap, B=kalem, C..AB = 2024, 2025, 01.2026 … 12.2027 B (kümülatif) */
export const GT = { baslikSatir: 4, ilkSatir: 6, ilkSutun: 3, sonSutun: 28, sonSatir: { S_GT: 49, E_GT: 73 } as Record<string, number> };

/** Bilanço sayfaları: C..S = 31.12.2024 … 31.12.2027 B */
export const BILANCO = { baslikSatir: 4, ilkSatir: 5, ilkSutun: 3, sonSutun: 19, sonSatir: { "S_Bilanço": 83, "E_Bilanço": 73 } as Record<string, number> };

export const KONSOLIDE_GT = { secimAy: [2, 2], secimGosterim: [3, 2], secimYil: [4, 2], baslikSatir: 7, ilkSatir: 8, sonSatir: 63, ilkSutun: 4, sonSutun: 24 } as const;

export const KONSOLIDE_BILANCO = { ilkSatir: 6, sonSatir: 92 };

/** Nakit Akış Özet: şirket blokları (ay 1..12 + toplam satırı), sütun D..AE kalemler */
export const NAKIT = {
  baslikSatir: 4,
  ilkSutun: 4,
  sonSutun: 31,
  bloklar: { BS: 5, BE: 19, "KONSOLİDE": 33 } as Record<string, number>,
};
