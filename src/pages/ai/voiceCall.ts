import type { LangCode } from '../../context/LanguageContext';

/**
 * ຄຳເອີ້ນຜູ້ຊ່ວຍ AI ດ້ວຍສຽງ — ກວດຂໍ້ຄວາມທີ່ browser ຟັງໄດ້ ວ່າແມ່ນການເອີ້ນບໍ.
 * ນັບເປັນການເອີ້ນ: ເວົ້າ "AI" ຂຶ້ນຕົ້ນ ("AI", "AI ມື້ນີ້…") ຫຼື ຄຳເອີ້ນ + AI ("ສະບາຍດີ AI", "ຜູ້ຊ່ວຍ AI").
 * ມີ "AI" ຢູ່ກາງປະໂຫຍກທີ່ລົມກັນທຳມະດາ ("ມື້ນີ້ຂ້ອຍໃຊ້ AI") = ບໍ່ນັບ
 */

/** ພາສາທີ່ໃຫ້ browser ຟັງ — ຕາມພາສາຂອງໜ້າເວັບ */
export const SPEECH_LANG: Record<LangCode, string> = { la: 'lo-LA', en: 'en-US', cn: 'zh-CN' };

/** ວັນນະຍຸດລາວ / ໄທ — ການຟັງໃສ່ຜິດໃສ່ຖືກ ຈຶ່ງຕັດອອກກ່ອນທຽບ */
const TONES = /[່-໌็-์]/g;

/**
 * "AI" ທີ່ Chrome ຂຽນອອກມາຕອນຟັງພາສາລາວ (ລອງແທ້ 2026-12): AI, a i, ເອໄອ, ເອ້ອາຍ, ເອອາຍ, ເອໄາຍ — ບາງເທື່ອເປັນອັກສອນໄທ.
 * ໂຕລາຕິນຕ້ອງຢູ່ດ່ຽວ ("thai", "email" ບໍ່ນັບ)
 */
const NAME = /(?<![\p{Script=Latin}\d])a[\s.]*i(?![\p{Script=Latin}\d])|ເອ\s*(?:[ໄໃ]\s*[ອາ]ຍ?|ອາຍ)|เอ\s*(?:[ไใ]\s*อย?|อาย)/gu;

const CALLS = [
  'ສະບາຍດີ', 'ສະວັດດີ', 'ຜູຊວຍ', 'ໂອເຄ', 'ເຮ', 'ເຮີຍ', 'ຮາຍ', 'ເຮວໂລ', 'ຮັນໂລ',
  'สบายดี', 'สะบายดี', 'สวัสดี', 'ผูชวย', 'โอเค', 'เฮ', 'เฮย', 'ฮาย', 'ฮัลโหล',
  'hello', 'hi', 'hey', 'ok', 'okay', 'assistant',
  '你好', '您好', '喂', '嗨', '嘿', '助手',
];

/** ໝາຍແທນຊື່ — ຕົວໜັງສືທີ່ບໍ່ມີໃນຂໍ້ຄວາມແທ້ */
const MARK = '\u0001';

export const isVoiceCall = (heard: string): boolean => {
  const text = heard
    .normalize('NFC')
    .toLowerCase()
    .replace(TONES, '')
    .replace(NAME, MARK)
    .replace(/[\s.,!?،。，！？:;"'“”‘’-]+/g, '');
  if (text.startsWith(MARK)) return true;
  return CALLS.some((call) => text.includes(call + MARK));
};
