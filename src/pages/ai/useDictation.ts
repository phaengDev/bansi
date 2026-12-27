import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { openEars, type Ears } from './ears';
import { unlockSound } from './mouth';

/**
 * ພິມດ້ວຍສຽງ: ກົດໄມ → ຂໍ້ຄວາມທີ່ເວົ້າຂຶ້ນໃນຊ່ອງພິມ → ກົດອີກ = ຢຸດ (ກວດ / ແກ້ໄດ້ກ່ອນສົ່ງ).
 * working = ອັດສຽງແລ້ວ ກຳລັງໃຫ້ server ແປງເປັນຂໍ້ຄວາມ
 */
export type DictationState = 'off' | 'on' | 'working';

/** ມິດເທົ່ານີ້ = ປິດໄມເອງ */
const IDLE_MS = 15_000;

type Options = {
  server: boolean;
  onText: (text: string) => void;
  onProblem: (problem: string) => void;
};

export const useDictation = ({ server, onText, onProblem }: Options) => {
  const { lang } = useLanguage();
  const [state, setState] = useState<DictationState>('off');
  const ears = useRef<Ears | null>(null);
  const handlers = useRef({ onText, onProblem });
  useEffect(() => {
    handlers.current = { onText, onProblem };
  });

  const cancel = useCallback(() => {
    ears.current?.cancel();
    ears.current = null;
    setState('off');
  }, []);
  useEffect(() => cancel, [cancel]);

  const start = () => {
    unlockSound();
    setState('on');
    ears.current = openEars({
      lang,
      server,
      pause: 0,
      idle: IDLE_MS,
      onLive: (text) => handlers.current.onText(text),
      onWorking: () => setState('working'),
      onDone: (text, problem) => {
        ears.current = null;
        setState('off');
        if (text) handlers.current.onText(text);
        if (problem) handlers.current.onProblem(problem);
      },
    });
  };

  return { state, start, stop: () => ears.current?.stop(), cancel };
};
