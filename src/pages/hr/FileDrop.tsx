import { useState, type DragEvent } from 'react';
import moment from 'moment';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { MAX_FILE, docIcon, fileSizeText } from './hrApi';

/**
 * ເອກະສານຄັດຕິດຫຼາຍໄຟລ໌ (ລາກມາວາງ ຫຼື ກົດເລືອກ) — ໃຊ້ຮ່ວມ: ວຽກທີ່ມອບໝາຍ, ການປະຊຸມ.
 * ຮັບ ຮູບ, PDF, Word, Excel, PowerPoint ໄຟລ໌ລະ ≤ 5MB (ກົງກັບ multer ຂອງ api-bansi; CRM ໃຊ້ maxSize ຂອງຕົນເອງ)
 */
export const OFFICE_FILE_TYPES = /\.(jpe?g|png|webp|pdf|docx?|xlsx?|pptx?)$/i;
export const OFFICE_FILE_ACCEPT = '.jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx';

export type SavedFile = { _uuid: number; original_name: string; mime_type?: string | null; file_size: number; createdAt?: string };

/**
 * ກວດປະເພດ / ຂະໜາດ / ຈຳນວນ ແລ້ວສົ່ງໄຟລ໌ໃໝ່ໃຫ້ onAdd. dropProps ໃສ່ກ່ອງທີ່ໃຫ້ວາງໄດ້ — ກວມທັງຟອມ ດີກວ່າ:
 * ວາງພາດນອກກ່ອງ browser ຈະເປີດໄຟລ໌ນັ້ນແທນໜ້ານີ້ ແລ້ວຂໍ້ມູນທີ່ປ້ອນຫາຍ
 */
export const useFileDrop = ({ saved, pending, max, maxWarning, maxSize = MAX_FILE, sizeWarning = 'incomeFileSize', disabled, onAdd }: {
  /** ຈຳນວນໄຟລ໌ທີ່ບັນທຶກແລ້ວ */
  saved: number;
  /** ໄຟລ໌ທີ່ລໍອັບໂຫຼດ — ເລືອກອັນເກົ່າຊ້ຳ = ຂ້າມ */
  pending: File[];
  max: number;
  /** key ຂອງຄຳເຕືອນເມື່ອເກີນ max */
  maxWarning: string;
  maxSize?: number;
  /** key ຂອງຄຳເຕືອນເມື່ອໄຟລ໌ໃຫຍ່ເກີນ maxSize */
  sizeWarning?: string;
  disabled?: boolean;
  onAdd: (files: File[]) => void;
}) => {
  const [dragging, setDragging] = useState(false);
  const add = (picked: File[]) => {
    if (disabled || !picked.length) return;
    if (picked.some((f) => !OFFICE_FILE_TYPES.test(f.name))) return Notific.warning('taskFileType');
    if (picked.some((f) => f.size > maxSize)) return Notific.warning(sizeWarning);
    const added = picked.filter((f) => !pending.some((p) => p.name === f.name && p.size === f.size));
    if (saved + pending.length + added.length > max) return Notific.warning(maxWarning);
    if (added.length) onAdd(added);
  };
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files');
  const dropProps = {
    onDragOver: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(true);
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
    },
    onDrop: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(false);
      add(Array.from(e.dataTransfer.files));
    },
  };
  return { dragging, dropProps, add };
};

/** ລາຍການໄຟລ໌ (ທີ່ບັນທຶກແລ້ວ + ທີ່ລໍອັບໂຫຼດ) ແລະ ກ່ອງວາງໄຟລ໌. ບໍ່ສົ່ງ onPick = ເບິ່ງ / ດາວໂຫຼດຢ່າງດຽວ */
const FileDropField = ({ files, pending = [], dragging, disabled, note, busy, onPick, onDownload, onRemove, onRemovePending }: {
  files: SavedFile[];
  pending?: File[];
  dragging?: boolean;
  disabled?: boolean;
  note?: string;
  /** ກຳລັງອັບໂຫຼດ */
  busy?: boolean;
  onPick?: (files: File[]) => void;
  onDownload: (file: SavedFile) => void;
  /** ບໍ່ສົ່ງ = ລຶບບໍ່ໄດ້ */
  onRemove?: (file: SavedFile) => void;
  onRemovePending?: (file: File) => void;
}) => {
  const t = useT();
  return (
    <div className="task-files">
      {!!(files.length || pending.length) && (
        <ul className="hr-docs">
          {files.map((file) => (
            <li key={file._uuid}>
              <i className={`fa-solid ${docIcon(file)}`} />
              <span>
                <b>{file.original_name}</b>
                <small>{[fileSizeText(file.file_size), file.createdAt && moment(file.createdAt).format('DD/MM/YYYY')].filter(Boolean).join(' · ')}</small>
              </span>
              <button type="button" className="acc-gl-act" title={t('hrDownload')} aria-label={t('hrDownload')} onClick={() => onDownload(file)}>
                <i className="fa-solid fa-download" />
              </button>
              {onRemove && (
                <button type="button" className="acc-gl-act is-danger" title={t('delete')} aria-label={t('delete')} disabled={disabled} onClick={() => onRemove(file)}>
                  <i className="fa-solid fa-trash" />
                </button>
              )}
            </li>
          ))}
          {pending.map((file) => (
            <li key={`${file.name}-${file.size}`}>
              <i className={`fa-solid ${docIcon({ mime_type: file.type, original_name: file.name })}`} />
              <span>
                <b>{file.name}</b>
                <small>{fileSizeText(file.size)} · <span className="task-file-new">{t('taskFileNew')}</span></small>
              </span>
              <button type="button" className="acc-gl-act is-danger" title={t('delete')} aria-label={t('delete')} onClick={() => onRemovePending?.(file)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {onPick && (
        <>
          <label className={`task-drop${dragging ? ' is-over' : ''}${disabled || busy ? ' is-disabled' : ''}`}>
            <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`} />
            <span>{t('taskFileDrop')} <b>{t('taskFilePick')}</b></span>
            <input type="file" multiple hidden disabled={disabled || busy} accept={OFFICE_FILE_ACCEPT}
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                e.target.value = '';
                onPick(picked);
              }}
            />
          </label>
          {note && <small className="hr-docs-note">{note}</small>}
        </>
      )}
    </div>
  );
};

export default FileDropField;
