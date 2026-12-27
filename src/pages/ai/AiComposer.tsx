import React, { useLayoutEffect, useRef } from 'react';
import { useT } from '../../context/LanguageContext';
import AiFileChip from './AiFileChip';
import { ACCEPT, type AiFile } from './aiFiles';
import type { DictationState } from './useDictation';

/**
 * ຊ່ອງພິມຂອງຜູ້ຊ່ວຍ AI: [+ ແນບໄຟລ໌] ຂໍ້ຄວາມ [ໄມ = ພິມດ້ວຍສຽງ] [ຄື້ນສຽງ = ລົມກັນ].
 * ມີຂໍ້ຄວາມ ຫຼື ໄຟລ໌ = ປຸ່ມຂວາສຸດປ່ຽນເປັນ ສົ່ງ; ກຳລັງຕອບ = ຢຸດ. ວາງ (Ctrl+V) ຮູບ / ໄຟລ໌ ໄດ້.
 * ລະຫວ່າງລົມກັນດ້ວຍສຽງ (talk): ແນບໄຟລ໌ ແລະ ພິມໄດ້ຄືເກົ່າ, ຂ້າງນອກຊ່ອງມີ ປິດໄມ ແລະ ຈົບ
 */

type Props = {
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  files: AiFile[];
  /** ກຳລັງອ່ານໄຟລ໌ທີ່ເລືອກ */
  reading: boolean;
  onFiles: (files: File[]) => void;
  onRemoveFile: (id: string) => void;
  onSend: () => void;
  onStop: () => void;
  busy: boolean;
  /** ຄຳຖາມມື້ນີ້ໝົດແລ້ວ */
  full: boolean;
  /** null = ເຄື່ອງນີ້ຟັງສຽງບໍ່ໄດ້ */
  dictation: DictationState | null;
  onDictate: () => void;
  onTalk: () => void;
  /** ກຳລັງລົມກັນດ້ວຍສຽງ */
  talk: { micOff: boolean; onMic: () => void; onEnd: () => void } | null;
};

const AiComposer = (props: Props) => {
  const { inputRef, value, onChange, files, reading, onFiles, onRemoveFile, onSend, onStop, busy, full, dictation, onDictate, onTalk, talk } = props;
  const t = useT();
  const picker = useRef<HTMLInputElement>(null);
  const ready = !!value.trim() || files.length > 0;
  const listening = dictation === 'on';

  // ຊ່ອງພິມສູງຕາມຂໍ້ຄວາມ (ສູງສຸດ ~6 ແຖວ)
  useLayoutEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight, 140)}px`;
    // ກຳລັງເວົ້າ = ເຫັນຄຳສຸດທ້າຍ
    if (listening) box.scrollTop = box.scrollHeight;
  }, [value, inputRef, listening]);

  const form = (
    <form
      className={`ai-compose${listening ? ' is-listening' : ''}`}
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      {(files.length > 0 || reading) && (
        <div className="ai-compose-files">
          {files.map((file) => <AiFileChip key={file.id} file={file} onRemove={() => onRemoveFile(file.id)} />)}
          {reading && <span className="ai-file is-reading"><i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /> {t('aiFileReading')}</span>}
        </div>
      )}
      <div className="ai-compose-row">
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          accept={ACCEPT}
          onChange={(event) => {
            const chosen = Array.from(event.target.files ?? []);
            // ເລືອກໄຟລ໌ເກົ່າຄືນໄດ້
            event.target.value = '';
            if (chosen.length) onFiles(chosen);
          }}
        />
        <button type="button" className="is-plain" onClick={() => picker.current?.click()} title={t('aiAttachTip')} aria-label={t('aiAttach')}>
          <i className="fa-solid fa-plus" aria-hidden="true" />
        </button>
        <textarea
          ref={inputRef}
          rows={1}
          value={value}
          maxLength={4000}
          placeholder={t(listening ? 'aiListening' : dictation === 'working' ? 'aiHearing' : 'aiPlaceholder')}
          onChange={(event) => onChange(event.target.value)}
          onPaste={(event) => {
            const pasted = Array.from(event.clipboardData.files);
            if (!pasted.length) return;
            event.preventDefault();
            onFiles(pasted);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSend();
            }
          }}
        />
        {dictation && !talk && (
          <button
            type="button"
            className={`is-plain is-mic${listening ? ' is-on' : ''}`}
            onClick={onDictate}
            disabled={dictation === 'working' || full}
            title={t(listening ? 'aiDictateStop' : 'aiDictate')}
            aria-label={t(listening ? 'aiDictateStop' : 'aiDictate')}
            aria-pressed={listening}
          >
            <i className={`fa-solid ${dictation === 'working' ? 'fa-spinner fa-spin' : listening ? 'fa-stop' : 'fa-microphone'}`} aria-hidden="true" />
          </button>
        )}
        {talk ? (
          ready && (
            <button type="submit" disabled={busy || reading || full} title={t('aiSend')} aria-label={t('aiSend')}>
              <i className="fa-solid fa-arrow-up" aria-hidden="true" />
            </button>
          )
        ) : busy ? (
          <button type="button" className="is-stop" onClick={onStop} title={t('aiStop')} aria-label={t('aiStop')}>
            <i className="fa-solid fa-stop" aria-hidden="true" />
          </button>
        ) : ready || !dictation ? (
          <button type="submit" disabled={!ready || reading || full} title={t('aiSend')} aria-label={t('aiSend')}>
            <i className="fa-solid fa-arrow-up" aria-hidden="true" />
          </button>
        ) : (
          <button type="button" className="is-talk" onClick={onTalk} disabled={full || dictation !== 'off'} title={t('aiTalkTip')} aria-label={t('aiTalk')}>
            <span className="ai-wave" aria-hidden="true"><i /><i /><i /><i /></span>
          </button>
        )}
      </div>
    </form>
  );
  if (!talk) return form;
  const micTip = t(talk.micOff ? 'aiTalkMicOn' : 'aiTalkMicOff');
  return (
    <div className="ai-talk-row">
      {form}
      <button type="button" className={`ai-talk-key is-mic-key${talk.micOff ? ' is-off' : ''}`} onClick={talk.onMic} aria-pressed={talk.micOff} title={micTip} aria-label={micTip}>
        <i className={`fa-solid ${talk.micOff ? 'fa-microphone-slash' : 'fa-microphone'}`} aria-hidden="true" />
      </button>
      <button type="button" className="ai-talk-key is-end" onClick={talk.onEnd} title={t('aiTalkEnd')} aria-label={t('aiTalkEnd')}>
        <i className="fa-solid fa-xmark" aria-hidden="true" />
      </button>
    </div>
  );
};

export default AiComposer;
