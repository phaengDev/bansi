import moment from 'moment';
import { useT } from '../../context/LanguageContext';
import { WORKING, type Employee } from './hrApi';

/** ພະແນກ "ລໍຈັດພະແນກ" ທີ່ການນຳເຂົ້າ Excel ສ້າງໃຫ້ (PENDING_CODE ຂອງ api-bansi) — ຢູ່ພະແນກນີ້ = ຍັງບໍ່ໄດ້ຈັດພະແນກ */
export const PENDING_DEPARTMENT_CODE = 'WAIT';

/**
 * ຂໍ້ມູນທີ່ພະນັກງານທີ່ເຮັດວຽກຢູ່ຄວນມີ (ຜູ້ໃຊ້ເລືອກ 2026-12-19) — ລຽງຕາມຂັ້ນຂອງຟອມພະນັກງານ.
 * ເງິນເດືອນກວດສະເພາະຄົນທີ່ມີສິດເບິ່ງເງິນເດືອນ (ຄົນອື່ນ api ບໍ່ສົ່ງເງິນເດືອນມາ)
 */
export type MissingKey = 'birthday' | 'department' | 'position' | 'start_date' | 'salary' | 'bank' | 'address';

const LABEL: Record<MissingKey, string> = {
  birthday: 'hrBirthday',
  department: 'hrDepartment',
  position: 'hrPosition',
  start_date: 'hrStartDate',
  salary: 'hrBasicSalary',
  bank: 'hrSalaryAccount',
  address: 'hrAddress',
};

/** ຄ່າທີ່ໃຊ້ກວດ — ມາຈາກແຖວພະນັກງານ ຫຼື ຈາກຄ່າໃນຟອມທີ່ກຳລັງແກ້ (ວັນທີເປັນ string ຫຼື Date ກໍ່ໄດ້) */
export type MissingInput = {
  birthday?: unknown;
  department_id?: number | null;
  /** ລະຫັດພະແນກທີ່ເລືອກ — WAIT = ລໍຈັດພະແນກ */
  department_code?: string | null;
  position_id?: number | null;
  start_date?: unknown;
  basic_salary?: number | string | null;
  bank_id?: number | null;
  bank_account_no?: string | null;
  district_id?: number | null;
};

const filled = (value: unknown) => value !== null && value !== undefined && String(value).trim() !== '';

/** ລາຍການທີ່ຍັງຂາດ (ຫວ່າງ = ຄົບແລ້ວ) */
export const missingFields = (input: MissingInput, withSalary: boolean): MissingKey[] => {
  const missing: MissingKey[] = [];
  if (!filled(input.birthday)) missing.push('birthday');
  if (!input.department_id || input.department_code === PENDING_DEPARTMENT_CODE) missing.push('department');
  if (!input.position_id) missing.push('position');
  if (!filled(input.start_date)) missing.push('start_date');
  if (withSalary && !(Number(input.basic_salary) > 0)) missing.push('salary');
  if (!input.bank_id || !filled(input.bank_account_no)) missing.push('bank');
  if (!input.district_id) missing.push('address');
  return missing;
};

/** ສິ່ງທີ່ພະນັກງານຄົນນີ້ຍັງຂາດ — ຄົນທີ່ລາອອກແລ້ວບໍ່ກວດ (ຄືນ []) */
export const employeeMissing = (row: Employee, withSalary: boolean): MissingKey[] =>
  Number(row.work_status) !== WORKING ? [] : missingFields({ ...row, department_code: row.department?.depart_code }, withSalary);

/** "ພະແນກ · ຕຳແໜ່ງ · ທີ່ຢູ່" */
export const useMissingText = () => {
  const t = useT();
  return (missing: MissingKey[]) => missing.map((key) => t(LABEL[key])).join(' · ');
};

/**
 * ປ້າຍ "ຍັງຂາດ: …" ໃຕ້ຊື່ໃນລາຍການພະນັກງານ — ມີ onClick (ມີສິດແກ້ໄຂ) = ເປັນປຸ່ມເປີດຟອມແກ້ໄຂ
 */
export const MissingChip = ({ missing, onClick }: { missing: MissingKey[]; onClick?: () => void }) => {
  const t = useT();
  const text = useMissingText();
  if (!missing.length) return null;
  const body = <><i className="fa-solid fa-triangle-exclamation" /> {t('hrMissing')}: {text(missing)}</>;
  return onClick ? (
    <button type="button" className="hr-missing-chip" title={t('hrMissingEdit')}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      {body} <i className="fa-solid fa-pen" />
    </button>
  ) : <span className="hr-missing-chip">{body}</span>;
};

/** ປ້າຍ "Excel" ຂອງຄົນທີ່ນຳເຂົ້າຈາກໄຟລ໌ — ຊີ້ = ວັນທີນຳເຂົ້າ */
export const ImportedTag = ({ at }: { at?: string | null }) => {
  const t = useT();
  if (!at) return null;
  const date = moment(at).format('DD/MM/YYYY');
  return (
    <span className="hr-imported-tag" title={`${t('hrImportedFromExcel')} ${date}`}>
      <i className="fa-solid fa-file-excel" /> Excel {date}
    </span>
  );
};

/**
 * ກ່ອງບອກວ່າຍັງຂາດຫຍັງ (ລາຍລະອຽດ / ຟອມແກ້ໄຂ) — ຄົບແລ້ວ = ກ່ອງສີຂຽວ (ສະເພາະ showDone)
 */
export const MissingNote = ({ missing, onEdit, showDone, className = '' }: {
  missing: MissingKey[];
  onEdit?: () => void;
  showDone?: boolean;
  className?: string;
}) => {
  const t = useT();
  if (!missing.length) {
    return showDone
      ? <p className={`hr-missing-note is-done ${className}`}><i className="fa-solid fa-circle-check" /> {t('hrMissingNone')}</p>
      : null;
  }
  return (
    <div className={`hr-missing-note ${className}`}>
      <i className="fa-solid fa-triangle-exclamation" />
      <span>
        <b>{t('hrMissingTitle').replace('{n}', String(missing.length))}</b>
        <span className="hr-missing-items">
          {missing.map((key) => <em key={key}>{t(LABEL[key])}</em>)}
        </span>
      </span>
      {onEdit && (
        <button type="button" className="acc-rp-btn is-primary" onClick={onEdit}>
          <i className="fa-solid fa-pen" /> {t('hrMissingEditBtn')}
        </button>
      )}
    </div>
  );
};
