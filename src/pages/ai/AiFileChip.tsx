import { useT } from '../../context/LanguageContext';
import { fileBlob, filePreview, type AiFile } from './aiFiles';

/** ໄຟລ໌ທີ່ແນບ — ໃນຊ່ອງພິມ (ມີປຸ່ມເອົາອອກ) ແລະ ໃນຂໍ້ຄວາມຂອງຜູ້ໃຊ້ */

const ICON: Record<AiFile['kind'], string> = { image: 'fa-image', pdf: 'fa-file-pdf', sheet: 'fa-file-excel', text: 'fa-file-lines' };

const AiFileChip = ({ file, onRemove }: { file: AiFile; onRemove?: () => void }) => {
  const t = useT();
  const picture = filePreview(file.id);
  const gone = !onRemove && !fileBlob(file.id);
  const note = gone ? t('aiFileGone') : file.cut ? t('aiFileCut').replace('{a}', String(file.cut[0])).replace('{b}', String(file.cut[1])) : '';
  return (
    <span className={`ai-file is-${file.kind}${gone ? ' is-gone' : ''}${file.cut ? ' is-cut' : ''}`} title={note ? `${file.name} — ${note}` : file.name}>
      {picture ? <img src={picture} alt="" /> : <i className={`fa-solid ${ICON[file.kind]}`} aria-hidden="true" />}
      <span className="ai-file-name">
        <span>{file.name}</span>
        {note && <small>{note}</small>}
      </span>
      {onRemove && (
        <button type="button" onClick={onRemove} title={t('aiFileRemove')} aria-label={`${t('aiFileRemove')}: ${file.name}`}>
          <i className="fa-solid fa-xmark" aria-hidden="true" />
        </button>
      )}
    </span>
  );
};

export default AiFileChip;
