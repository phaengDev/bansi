import { useRef } from 'react';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { ChoiceTiles } from '../../account/setting/settingKit';
import { MAX_FILE, fileSizeText } from '../hrApi';
import { AFTERNOON_OFF, MORNING_OFF, leaveTone } from './attendanceApi';

/**
 * ສ່ວນຂອງຟອມລາພັກ ທີ່ໃຊ້ຮ່ວມກັນ — ພະນັກງານຂໍເອງ (ພື້ນທີ່ຂອງຂ້ອຍ), HR ບັນທຶກແທນ ແລະ HR ອະນຸມັດ
 */

export const LEAVE_MAX_FILES = 5;
const LEAVE_FILE = /\.(jpe?g|png|webp|pdf)$/i;

/** ລາ 1 ມື້: ທັງມື້ / ເຄິ່ງເຊົ້າ / ເຄິ່ງບ່າຍ (0 | 1 | 2) — ເວລາພັກທ່ຽງຂອງບໍລິສັດ = ບອກວ່າເຄິ່ງໃດເລີ່ມ / ເລີກຈັກໂມງ */
export const HalfDayTiles = ({ value, onChange, breakStart, breakEnd }: {
  value: number;
  onChange: (value: number) => void;
  breakStart?: string | null;
  breakEnd?: string | null;
}) => {
  const t = useT();
  return (
    <ChoiceTiles label={t('myLeaveHalfLabel')} value={value} onChange={onChange} className="is-wide"
      options={[
        { value: 0, label: t('halfWholeDay'), icon: 'fa-sun', hint: t('halfWholeDayHint') },
        { value: MORNING_OFF, label: t('halfMorningOff'), icon: 'fa-circle-half-stroke', hint: breakEnd ? t('halfMorningAt').replace('{t}', breakEnd) : t('halfMorningHint') },
        { value: AFTERNOON_OFF, label: t('halfAfternoonOff'), icon: 'fa-circle-half-stroke fa-flip-horizontal', hint: breakStart ? t('halfAfternoonAt').replace('{t}', breakStart) : t('halfAfternoonHint') },
      ]}
    />
  );
};

/** ແນບໃບລາ (ຮູບ / PDF, ≤ 5 ໄຟລ໌, ໄຟລ໌ລະ ≤ MAX_FILE) — ລາຍການໄຟລ໌ + ປຸ່ມແນບ; label / hint ປ່ຽນໄດ້ (HR = ໃບລາທີ່ເຊັນແລ້ວ) */
export const LeaveFilesField = ({ files, onChange, label, hint }: {
  files: File[];
  onChange: (files: File[]) => void;
  label?: string;
  hint?: string;
}) => {
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const addFiles = (list: FileList | null) => {
    const picked = Array.from(list ?? []);
    if (picked.some((f) => !LEAVE_FILE.test(f.name) || f.size > MAX_FILE)) Notific.warning('myFileWrongType');
    const next = [...files, ...picked.filter((f) => LEAVE_FILE.test(f.name) && f.size <= MAX_FILE)];
    if (next.length > LEAVE_MAX_FILES) Notific.warning('myFileTooMany');
    onChange(next.slice(0, LEAVE_MAX_FILES));
  };
  return (
    <div className="rs-form-group is-wide">
      <label className="form-label">{label ?? t('lvFiles')} <small className="acc-gl-ref">({files.length}/{LEAVE_MAX_FILES})</small></label>
      <div className="my-files">
        {files.map((file, i) => (
          <span key={`${file.name}-${i}`} className="my-file">
            <i className={`fa-solid ${/\.pdf$/i.test(file.name) ? 'fa-file-pdf' : 'fa-file-image'}`} />
            <b>{file.name}</b>
            <small>{fileSizeText(file.size)}</small>
            <button type="button" aria-label={t('delete')} onClick={() => onChange(files.filter((_, j) => j !== i))}><i className="fa-solid fa-xmark" /></button>
          </span>
        ))}
        {files.length < LEAVE_MAX_FILES && (
          <button type="button" className="my-file-add" onClick={() => fileRef.current?.click()}>
            <i className="fa-solid fa-paperclip" /> {t('myAttach')}
          </button>
        )}
      </div>
      <input ref={fileRef} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }}
      />
      <small className="pay-field-hint">{hint ?? t('myAttachHint')}</small>
    </div>
  );
};

/** ຟອມທີ່ມີໄຟລ໌ = multipart (field "files"), ບໍ່ມີ = JSON ຄືເກົ່າ */
export const leaveBody = (fields: Record<string, string>, files: File[]) => {
  if (!files.length) return fields;
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  files.forEach((file) => form.append('files', file));
  return form;
};

/** HR ເລືອກ ໄດ້ເງິນເດືອນ / ຕັດເງິນເດືອນ ຂອງມື້ລາ (ອະນຸມັດ / ບັນທຶກແທນ) */
export const PayTiles = ({ value, onChange }: { value: boolean; onChange: (paid: boolean) => void }) => {
  const t = useT();
  return (
    <div className="lv-review-types" role="radiogroup">
      {[true, false].map((paid) => {
        const meta = leaveTone(paid);
        const on = value === paid;
        return (
          <button key={String(paid)} type="button" role="radio" aria-checked={on} className={`lv-type ${meta.tone}${on ? ' is-on' : ''}`} onClick={() => onChange(paid)}>
            <span className="lv-type-icon"><i className={`fa-solid ${paid ? 'fa-sack-dollar' : meta.icon}`} /></span>
            <span>
              <b>{t(paid ? 'leavePaid' : 'lvPayCut')}</b>
              <small>{t(meta.hint)}</small>
            </span>
            <i className={`lv-type-check fa-${on ? 'solid fa-circle-check' : 'regular fa-circle'}`} />
          </button>
        );
      })}
    </div>
  );
};
