import React, { useEffect, useMemo, useState } from 'react';
import { useT } from '../../context/LanguageContext';
import { noteTime } from './voiceNoteTime';

/**
 * ຂໍ້ຄວາມສຽງໃນແຊັດ: [▶] ຄື້ນສຽງ 0:12 ແລະ ປຸ່ມ "ເບິ່ງຂໍ້ຄວາມ" (children = ສິ່ງທີ່ເວົ້າເປັນຕົວໜັງສື).
 * ກຳລັງຫຼິ້ນ = ຄື້ນເຄື່ອນໄຫວ ແລະ ສີໄຫຼຕາມເວລາ; ກຳລັງກຽມສຽງ = ຈຸດສາມຈຸດ — ໃຫ້ຮູ້ວ່າ AI ກຳລັງກຽມ ຫຼື ກຳລັງເວົ້າ
 */

const BARS = 30;

type Props = {
  id: string;
  /** 0 = ຍັງບໍ່ຮູ້ */
  seconds: number;
  state: 'idle' | 'loading' | 'playing';
  onPlay: () => void;
  onStop: () => void;
  children: React.ReactNode;
};

/** ຄື້ນຂອງແຕ່ລະຂໍ້ຄວາມຕ່າງກັນ ແຕ່ຄືເກົ່າທຸກເທື່ອທີ່ແຕ້ມ */
const shapeOf = (id: string) => {
  let seed = [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);
  return Array.from({ length: BARS }, () => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return 28 + ((seed >>> 16) % 72);
  });
};

const AiVoiceNote = ({ id, seconds, state, onPlay, onStop, children }: Props) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const shape = useMemo(() => shapeOf(id), [id]);
  const playing = state === 'playing';

  useEffect(() => {
    if (!playing) return;
    const from = Date.now();
    const timer = window.setInterval(() => setElapsed((Date.now() - from) / 1000), 100);
    return () => {
      window.clearInterval(timer);
      setElapsed(0);
    };
  }, [playing]);

  const done = seconds ? elapsed / seconds : 0;
  const label = t(state === 'idle' ? 'aiNotePlay' : 'aiStop');
  return (
    <div className={`ai-note is-${state}`}>
      <div className="ai-note-row">
        <button type="button" className="ai-note-play" onClick={state === 'idle' ? onPlay : onStop} title={label} aria-label={label}>
          <i className={`fa-solid ${state === 'idle' ? 'fa-play' : 'fa-stop'}`} aria-hidden="true" />
        </button>
        {state === 'loading' ? (
          <span className="ai-note-wait" role="status"><span className="ai-dots" aria-hidden="true"><i /><i /><i /></span> {t('aiNotePreparing')}</span>
        ) : (
          <>
            <span className="ai-note-wave" aria-hidden="true">
              {shape.map((height, i) => (
                <i key={i} className={playing && i / BARS < done ? 'is-past' : undefined} style={{ height: `${height}%`, animationDelay: `${(i % 7) * -0.13}s` }} />
              ))}
            </span>
            {(playing || seconds > 0) && <b>{noteTime(playing ? elapsed : seconds)}</b>}
          </>
        )}
      </div>
      <button type="button" className="ai-note-more" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        {t(open ? 'aiNoteHide' : 'aiNoteShow')}
      </button>
      {open && <div className="ai-note-text">{children}</div>}
    </div>
  );
};

export default AiVoiceNote;
