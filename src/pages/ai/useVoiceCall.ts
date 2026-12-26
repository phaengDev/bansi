import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { SPEECH_LANG, isVoiceCall } from './voiceCall';

/**
 * ເອີ້ນຜູ້ຊ່ວຍ AI ດ້ວຍສຽງ — ໃຊ້ການຟັງສຽງຂອງ browser (Chrome / Edge / Safari; Firefox ບໍ່ມີ).
 * ຟັງສະເພາະຕອນໜ້າເວັບນີ້ສະແດງຢູ່. browser ຢຸດຟັງເອງເມື່ອມິດດົນ (~8 ວິນາທີ) — ເລີ່ມຟັງໃໝ່ໃຫ້.
 * ສຽງຖືກສົ່ງໄປໃຫ້ຜູ້ເຮັດ browser ແປງເປັນຂໍ້ຄວາມ (Chrome = Google) — ຈຶ່ງປິດໄວ້ກ່ອນ ໃຫ້ຜູ້ໃຊ້ເປີດເອງ
 */

/** TypeScript ຍັງບໍ່ມີ type ຂອງ SpeechRecognition — ເອົາແຕ່ສ່ວນທີ່ໃຊ້ */
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onaudiostart: (() => void) | null;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};

const recognitionClass = () => {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const voiceCallSupported = () => !!recognitionClass();

/** ຟັງບໍ່ໄດ້ → ຄຳອະທິບາຍ (lao-dict) */
export type VoiceProblem = 'aiVoiceBlocked' | 'aiVoiceNoMic' | 'aiVoiceNoLang' | 'aiVoiceFailed';

/** ລອງໃໝ່ກໍ່ບໍ່ຫາຍ — ຢຸດ ແລະ ບອກຜູ້ໃຊ້ */
const FATAL: Record<string, VoiceProblem> = {
  'not-allowed': 'aiVoiceBlocked',
  'service-not-allowed': 'aiVoiceBlocked',
  'audio-capture': 'aiVoiceNoMic',
  'language-not-supported': 'aiVoiceNoLang',
};
const RESTART_MS = 250;
/** ຈົບໄວກວ່ານີ້ = ບໍ່ໄດ້ຟັງແທ້ (ບໍ່ໃຫ້ເລີ່ມໃໝ່ຮົວໆ) */
const SHORT_MS = 1000;
const MAX_FAILS = 4;

type Options = {
  /** ເປີດໃຊ້ ແລະ ຕ້ອງການຟັງຕອນນີ້ */
  active: boolean;
  onCall: () => void;
  onProblem: (problem: VoiceProblem) => void;
};

/** ຄືນ true ຕອນໄມກຳລັງຟັງຢູ່ */
export const useVoiceCall = ({ active, onCall, onProblem }: Options): boolean => {
  const { lang } = useLanguage();
  const [listening, setListening] = useState(false);
  const handlers = useRef({ onCall, onProblem });
  useEffect(() => {
    handlers.current = { onCall, onProblem };
  });

  useEffect(() => {
    const Recognizer = recognitionClass();
    if (!active || !Recognizer) return;
    let current: Recognition | null = null;
    let timer = 0;
    let fails = 0;
    let done = false;

    const halt = () => {
      window.clearTimeout(timer);
      const running = current;
      current = null;
      running?.abort();
      setListening(false);
    };
    const finish = () => {
      done = true;
      halt();
    };

    const start = () => {
      window.clearTimeout(timer);
      if (done || current || document.hidden || !navigator.onLine) return;
      const session = new Recognizer();
      const startedAt = Date.now();
      let fault = '';
      current = session;
      session.lang = SPEECH_LANG[lang];
      session.continuous = true;
      session.interimResults = true;
      session.maxAlternatives = 5;
      session.onaudiostart = () => {
        if (current === session) setListening(true);
      };
      session.onresult = (event) => {
        if (current !== session) return;
        fails = 0;
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (!Array.from(event.results[i]).some((guess) => isVoiceCall(guess.transcript))) continue;
          finish();
          handlers.current.onCall();
          return;
        }
      };
      session.onerror = (event) => {
        fault = event.error;
      };
      session.onend = () => {
        // ຢຸດໂດຍພວກເຮົາເອງ (halt) = ບໍ່ເລີ່ມໃໝ່
        if (current !== session) return;
        current = null;
        const problem = FATAL[fault];
        const failed = (!!fault && fault !== 'no-speech') || Date.now() - startedAt < SHORT_MS;
        fails = failed ? fails + 1 : 0;
        if (problem || (fails >= MAX_FAILS && navigator.onLine)) {
          finish();
          handlers.current.onProblem(problem ?? 'aiVoiceFailed');
          return;
        }
        if (failed) setListening(false);
        timer = window.setTimeout(start, fails ? 1000 * 2 ** fails : RESTART_MS);
      };
      try {
        session.start();
      } catch {
        session.onend?.();
      }
    };

    // ສະຫຼັບໄປແທັບອື່ນ / ຫຍໍ້ໜ້າຕ່າງ = ໄມຢຸດຟັງ; ກັບມາ (ຫຼື ອິນເຕີເນັດກັບມາ) = ຟັງຕໍ່
    const onVisibility = () => (document.hidden ? halt() : start());
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', start);
    start();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', start);
      finish();
    };
  }, [active, lang]);

  return listening;
};
