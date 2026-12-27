import type { LangCode } from '../../context/LanguageContext';

/**
 * ການຟັງສຽງຂອງ browser (Chrome / Edge / Safari; Firefox ບໍ່ມີ) — ໃຊ້ຮ່ວມກັນ: ເອີ້ນ AI (useVoiceCall) ແລະ ສັ່ງ / ລົມດ້ວຍສຽງ (ears.ts).
 * TypeScript ຍັງບໍ່ມີ type ຂອງ SpeechRecognition — ເອົາແຕ່ສ່ວນທີ່ໃຊ້
 */
export type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onaudiostart: (() => void) | null;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

export const recognitionClass = () => {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** ພາສາທີ່ໃຫ້ browser ຟັງ — ຕາມພາສາຂອງໜ້າເວັບ */
export const SPEECH_LANG: Record<LangCode, string> = { la: 'lo-LA', en: 'en-US', cn: 'zh-CN' };
