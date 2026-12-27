import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { openEars, type Ears } from './ears';
import { playSound, say, soundContext, unlockSound, type Speech } from './mouth';

/**
 * ຂໍ້ຄວາມສຽງໃນແຊັດ: ກົດໄມ → ອັດ → ສົ່ງ → AI ຕອບເປັນຂໍ້ຄວາມສຽງ (ຫຼື ເປັນຕົວໜັງສື ຖ້າຂໍໃນສຽງ — ຕັດສິນຢູ່ server).
 * ອັດສຽງ ແລ້ວໃຫ້ server ແປງ; server ແປງບໍ່ໄດ້ = ໃຊ້ການຟັງຂອງ browser (ໄດ້ຂໍ້ຄວາມ ແຕ່ບໍ່ມີສຽງໃຫ້ຟັງຄືນ).
 * ຕົວສຽງຢູ່ໃນໜ່ວຍຄວາມຈຳເທົ່ານັ້ນ — ໂຫຼດໜ້າໃໝ່ = ສຽງຂອງຜູ້ໃຊ້ເຫຼືອແຕ່ຂໍ້ຄວາມ, ສຽງຂອງ AI ອ່ານໃໝ່ໄດ້
 */

/** working = ສົ່ງແລ້ວ ກຳລັງແປງ */
export type RecordingState = 'off' | 'on' | 'working';
/** loading = AI ກຳລັງກຽມສຽງ */
export type PlayingNote = { id: string; state: 'loading' | 'playing' } | null;
export type VoiceNote = { id: string; seconds: number };

/** ບໍ່ໄດ້ຍິນຫຍັງເທົ່ານີ້ = ເລີກອັດ */
const IDLE_MS = 15_000;

type Options = {
  listen: boolean;
  speak: boolean;
  /** ອັດ ແລະ ແປງແລ້ວ — id = ຂໍ້ຄວາມຂອງຜູ້ໃຊ້ */
  onRecorded: (text: string, note: VoiceNote) => void;
  onProblem: (problem: string) => void;
  /** ຮູ້ແລ້ວວ່າສຽງນີ້ຍາວເທົ່າໃດ */
  onLength: (id: string, seconds: number) => void;
  /** ອ່ານອອກສຽງບໍ່ໄດ້ — ສະແດງເປັນຂໍ້ຄວາມແທນ */
  onVoiceless: (id: string, problem: string) => void;
};

export const useVoiceNotes = ({ listen, speak, onRecorded, onProblem, onLength, onVoiceless }: Options) => {
  const { lang } = useLanguage();
  const [recording, setRecording] = useState<RecordingState>('off');
  const [playing, setPlaying] = useState<PlayingNote>(null);
  const ears = useRef<Ears | null>(null);
  const speech = useRef<Speech | null>(null);
  /** ຄວາມດັງຕອນນີ້ (AiRecorder ອ່ານໄປແຕ້ມຄື້ນ) */
  const level = useRef(0);
  const sounds = useRef(new Map<string, AudioBuffer>());
  /** ເລກເທື່ອທີ່ຫຼິ້ນ — ສຽງເກົ່າທີ່ຫາກໍ່ຈົບ ບໍ່ໃຫ້ມາປິດສຽງໃໝ່ */
  const turn = useRef(0);
  const now = useRef({ onRecorded, onProblem, onLength, onVoiceless });
  useEffect(() => {
    now.current = { onRecorded, onProblem, onLength, onVoiceless };
  });

  const cancel = useCallback(() => {
    ears.current?.cancel();
    ears.current = null;
    setRecording('off');
  }, []);
  const hush = useCallback(() => {
    turn.current += 1;
    speech.current?.stop();
    speech.current = null;
    setPlaying(null);
  }, []);
  useEffect(() => () => {
    cancel();
    hush();
  }, [cancel, hush]);

  const record = () => {
    unlockSound();
    hush();
    level.current = 0;
    setRecording('on');
    const id = `v${Date.now().toString(36)}`;
    const startedAt = Date.now();
    let endedAt = 0;
    let clip: Blob | null = null;
    ears.current = openEars({
      lang,
      server: listen,
      pause: 0,
      idle: IDLE_MS,
      onLevel: (value) => {
        level.current = value;
      },
      onWorking: () => {
        endedAt = Date.now();
        setRecording('working');
      },
      onClip: (wav) => {
        clip = wav;
      },
      onDone: async (text, problem) => {
        ears.current = null;
        const seconds = Math.max(1, Math.round(((endedAt || Date.now()) - startedAt) / 1000));
        const sound = clip && text ? await soundContext().decodeAudioData(await clip.arrayBuffer()).catch(() => null) : null;
        setRecording('off');
        if (problem || !text) return now.current.onProblem(problem ?? 'aiNoteUnheard');
        if (sound) sounds.current.set(id, sound);
        now.current.onRecorded(text, { id, seconds });
      },
    });
  };

  const play = async (id: string, text: string) => {
    hush();
    const mine = turn.current;
    const kept = sounds.current.get(id);
    let from = 0;
    const begin = () => {
      if (mine !== turn.current) return;
      from = Date.now();
      setPlaying({ id, state: 'playing' });
    };
    setPlaying({ id, state: 'loading' });
    try {
      if (kept) {
        await soundContext().resume();
        if (mine !== turn.current) return;
        speech.current = playSound(kept);
        begin();
      } else {
        speech.current = say(text, lang, speak, begin, (sound) => {
          sounds.current.set(id, sound);
          now.current.onLength(id, Math.max(1, Math.round(sound.duration)));
        });
      }
      if (!speech.current) throw new Error('aiSpeakFailed');
      await speech.current.done;
    } catch (error) {
      if (mine !== turn.current) return;
      hush();
      now.current.onVoiceless(id, (error as Error).message);
      return;
    }
    if (mine !== turn.current) return;
    // ສຽງຂອງ browser ບໍ່ບອກຄວາມຍາວ — ຈັບເວລາເອົາ
    if (from && !sounds.current.has(id)) now.current.onLength(id, Math.max(1, Math.round((Date.now() - from) / 1000)));
    speech.current = null;
    setPlaying(null);
  };

  return {
    recording,
    level,
    record,
    /** ເວົ້າແລ້ວ — ສົ່ງ */
    finish: () => ears.current?.stop(),
    cancel,
    playing,
    play,
    hush,
    /** ມີສຽງໃຫ້ຟັງຄືນບໍ */
    has: (id: string) => sounds.current.has(id),
    /** ບົດສົນທະນາໃໝ່ = ສຽງເກົ່າອອກຈາກໜ່ວຍຄວາມຈຳ */
    forget: () => sounds.current.clear(),
  };
};
