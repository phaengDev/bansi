import React, { useEffect, useState } from 'react';
import { useT } from '../../context/LanguageContext';
import { noteTime } from './voiceNoteTime';

/** ແຖວອັດສຽງ (ແທນຊ່ອງພິມ): [✕ ຍົກເລີກ] ● 0:07 ຄື້ນຕາມສຽງເວົ້າ [↑ ສົ່ງ] */

const BARS = 44;
const TICK_MS = 90;

type Props = {
  level: React.RefObject<number>;
  /** ສົ່ງແລ້ວ ກຳລັງແປງ */
  working: boolean;
  onSend: () => void;
  onCancel: () => void;
};

const AiRecorder = ({ level, working, onSend, onCancel }: Props) => {
  const t = useT();
  const [seconds, setSeconds] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array(BARS).fill(0));

  useEffect(() => {
    if (working) return;
    const from = Date.now();
    const timer = window.setInterval(() => {
      const loud = level.current;
      setSeconds(Math.floor((Date.now() - from) / 1000));
      setBars((list) => [...list.slice(1), loud]);
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [working, level]);

  return (
    <div className="ai-compose-row ai-recorder">
      <button type="button" className="is-plain" onClick={onCancel} title={t('aiNoteCancel')} aria-label={t('aiNoteCancel')}>
        <i className="fa-solid fa-xmark" aria-hidden="true" />
      </button>
      {working ? (
        <span className="ai-recorder-state" role="status">{t('aiNoteSending')}</span>
      ) : (
        <>
          <span className="ai-recorder-time" role="status" aria-label={t('aiListening')}><i aria-hidden="true" /> {noteTime(seconds)}</span>
          <span className="ai-recorder-wave" aria-hidden="true">
            {bars.map((loud, i) => <i key={i} style={{ height: `${10 + loud * 90}%` }} />)}
          </span>
        </>
      )}
      <button type="button" autoFocus onClick={onSend} disabled={working} title={t('aiSend')} aria-label={t('aiSend')}>
        <i className={`fa-solid ${working ? 'fa-spinner fa-spin' : 'fa-arrow-up'}`} aria-hidden="true" />
      </button>
    </div>
  );
};

export default AiRecorder;
