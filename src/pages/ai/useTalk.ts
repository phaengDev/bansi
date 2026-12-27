import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { openEars, type Ears } from './ears';
import { canSay, playTone, say, unlockSound, type Speech } from './mouth';

/** ວິນາທີ → 02:35 */
export const talkTime = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * ລົມກັບ AI ດ້ວຍສຽງ: ຟັງ → (ຜູ້ໃຊ້ມິດ ~1.4 ວິນາທີ) ຖາມ AI → AI ຕອບເປັນສຽງ → ຟັງຕໍ່ … ຈົນກວ່າຈະກົດຈົບ.
 * ບໍ່ຂຶ້ນຕົວໜັງສືຂອງສິ່ງທີ່ລົມກັນ — ຮອບຂອງໃຜ ເຫັນຈາກວົງກົມ (AiOrb), ຄື້ນສຽງ (AiWave) ແລະ ຄຳບອກສັ້ນໆ. ໄມປິດຕອນ AI ເວົ້າ (ບໍ່ໃຫ້ມັນໄດ້ຍິນໂຕເອງ) — ກົດວົງກົມເພື່ອຂັດ.
 * ສຽງຂອງ AI ໃຊ້ບໍ່ໄດ້ (ໂຄຕາໝົດ) = ຈົບການລົມ ບອກເຫດຜົນ ແລະ ຄຳຕອບທີ່ເວົ້າບໍ່ໄດ້ນັ້ນໄປຢູ່ໃນແຊັດ (onVoiceless)
 */
export type TalkPhase = 'off' | 'listening' | 'thinking' | 'speaking' | 'paused';

const PAUSE_MS = 1400;
const IDLE_MS = 60_000;
/** ຫຼັງ AI ເວົ້າຈົບ ລໍໜ້ອຍໜຶ່ງກ່ອນເປີດໄມ (ສຽງຄ້າງຢູ່ລຳໂພງ) */
const AFTER_SPEECH_MS = 250;
/** AI ຄິດດົນ = ສຽງເບົາໆເປັນໄລຍະ */
const WAIT_TONE_MS = 2400;

type Options = {
  listen: boolean;
  speak: boolean;
  /** ຖາມ AI — ຄືນຄຳຕອບ, null = ຜິດພາດ (ບອກຜູ້ໃຊ້ແລ້ວ) / ຖືກຢຸດ */
  ask: (text: string) => Promise<string | null>;
  /** ຢຸດຄຳຕອບທີ່ AI ກຳລັງຄິດ */
  stopAsking: () => void;
  onProblem: (problem: string) => void;
  /** ຈົບແລ້ວ — ລົມກັນຈັກວິນາທີ */
  onEnd: (seconds: number) => void;
  /** ເວົ້າຄຳຕອບຫຼ້າສຸດບໍ່ໄດ້ (ຫຼັງ onEnd) */
  onVoiceless: () => void;
};

export const useTalk = ({ listen, speak, ask, stopAsking, onProblem, onEnd, onVoiceless }: Options) => {
  const { lang } = useLanguage();
  const [phase, setPhase] = useState<TalkPhase>('off');
  /** ໄດ້ຍິນຜູ້ໃຊ້ເວົ້າຢູ່ */
  const [hearing, setHearing] = useState(false);
  const [micOff, setMicOff] = useState(false);
  /** ຜູ້ໃຊ້ເວົ້າດັງເທົ່າໃດ (AiWave ອ່ານໄປແຕ້ມຄື້ນ) */
  const mic = useRef(0);
  const ears = useRef<Ears | null>(null);
  const speech = useRef<Speech | null>(null);
  const timer = useRef(0);
  /** ເລກຮອບ — ຮອບເກົ່າທີ່ຍັງຄ້າງ (ລໍ AI / ລໍສຽງ) ບໍ່ໃຫ້ມາປ່ຽນຮອບໃໝ່ */
  const round = useRef(0);
  const begun = useRef(0);
  const muted = useRef(false);
  const now = useRef({ lang, listen, speak, ask, stopAsking, onProblem, onEnd, onVoiceless });
  useEffect(() => {
    now.current = { lang, listen, speak, ask, stopAsking, onProblem, onEnd, onVoiceless };
  });

  const quiet = useCallback(() => {
    round.current += 1;
    window.clearTimeout(timer.current);
    ears.current?.cancel();
    ears.current = null;
    speech.current?.stop();
    speech.current = null;
    mic.current = 0;
    setHearing(false);
  }, []);
  const end = useCallback(() => {
    if (!begun.current) return;
    const seconds = Math.max(1, Math.round((Date.now() - begun.current) / 1000));
    begun.current = 0;
    quiet();
    setPhase('off');
    now.current.stopAsking();
    now.current.onEnd(seconds);
  }, [quiet]);
  const pause = useCallback(() => {
    quiet();
    setPhase('paused');
  }, [quiet]);
  useEffect(() => quiet, [quiet]);

  const hear = () => {
    quiet();
    // ປິດໄມໄວ້ ຫຼື ໄປໜ້າອື່ນຢູ່ = ບໍ່ເປີດໄມ
    if (muted.current || document.hidden) return setPhase('paused');
    const mine = round.current;
    setPhase('listening');
    ears.current = openEars({
      lang: now.current.lang,
      server: now.current.listen,
      pause: PAUSE_MS,
      idle: IDLE_MS,
      onSpeech: () => setHearing(true),
      onLevel: (level) => {
        mic.current = level;
      },
      onWorking: () => setPhase('thinking'),
      onDone: (text, problem) => {
        if (mine !== round.current) return;
        ears.current = null;
        if (problem) {
          end();
          now.current.onProblem(problem);
        } else if (text) submit(text);
        else setPhase('paused');
      },
    });
  };

  /** ຄຳເວົ້າ (ຫຼື ຂໍ້ຄວາມທີ່ພິມ) ຂອງຜູ້ໃຊ້ → AI → ເວົ້າຄຳຕອບ → ຟັງຕໍ່ */
  const submit = async (text: string) => {
    quiet();
    const mine = round.current;
    setPhase('thinking');
    const tick = () => {
      if (mine !== round.current) return;
      playTone('wait');
      timer.current = window.setTimeout(tick, WAIT_TONE_MS);
    };
    timer.current = window.setTimeout(tick, WAIT_TONE_MS / 2);
    const reply = await now.current.ask(text);
    if (mine !== round.current) return;
    if (reply === null) return pause();
    try {
      speech.current = say(reply, now.current.lang, now.current.speak, () => {
        if (mine !== round.current) return;
        window.clearTimeout(timer.current);
        setPhase('speaking');
      });
      if (!speech.current) throw new Error('aiSpeakFailed');
      await speech.current.done;
    } catch (error) {
      if (mine !== round.current) return;
      end();
      now.current.onVoiceless();
      now.current.onProblem((error as Error).message);
      return;
    }
    if (mine !== round.current) return;
    speech.current = null;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(hear, AFTER_SPEECH_MS);
  };

  const start = () => {
    unlockSound();
    if (!canSay(lang, speak)) return onProblem('aiSpeakFailed');
    muted.current = false;
    begun.current = Date.now();
    setMicOff(false);
    playTone('ready');
    hear();
  };

  /** ກົດວົງກົມ: ກຳລັງຟັງ = ເວົ້າແລ້ວ ຕອບໄດ້ເລີຍ, AI ກຳລັງຄິດ = ຢຸດ, AI ກຳລັງເວົ້າ (ຫຼື ກຽມສຽງຢູ່) = ຂັດ, ພັກຢູ່ = ລົມຕໍ່ */
  const tap = () => {
    if (phase === 'listening') ears.current?.stop();
    else if (phase === 'thinking' && !speech.current) stopAsking();
    else {
      muted.current = false;
      setMicOff(false);
      hear();
    }
  };

  /** ປິດ / ເປີດໄມ (AI ຍັງເວົ້າຄຳຕອບທີ່ຄ້າງຢູ່ຈົນຈົບ) */
  const toggleMic = () => {
    const off = !(muted.current || phase === 'paused');
    muted.current = off;
    setMicOff(off);
    if (off && phase === 'listening') pause();
    else if (!off && phase === 'paused') hear();
  };

  // ໄປແທັບອື່ນ / ຫຍໍ້ໜ້າຕ່າງ ຂະນະຟັງ = ປິດໄມ (AI ທີ່ກຳລັງເວົ້າ ເວົ້າຕໍ່ຈົນຈົບ)
  useEffect(() => {
    if (phase !== 'listening') return;
    const onVisibility = () => document.hidden && pause();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [phase, pause]);

  return { phase, hearing, mic, micOff: micOff || phase === 'paused', start, end, tap, toggleMic, submit };
};
