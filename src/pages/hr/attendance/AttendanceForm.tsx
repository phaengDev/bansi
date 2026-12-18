import { useState } from 'react';
import { Form, Input, TimePicker } from 'rsuite';
import moment from 'moment';
import { postApi } from '../../../utils/configApi';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { ChoiceTiles, FormSection, SettingModal } from '../../account/setting/settingKit';
import { runSave } from '../../account/setting/settingApi';
import { fullName, workTimeText } from '../hrApi';
import { HrAvatar } from '../hrKit';
import {
  AFTERNOON_OFF, MORNING_OFF, PAID_LEAVE, PRESENT, UNPAID_LEAVE, dayLabel, partName, weekdayKey,
  type AttendanceEmployee, type AttendanceRecord, type DayBlock,
} from './attendanceApi';
import { HalfTag } from './attendanceKit';

const toTime = (value: string | null | undefined) => (value ? moment(value, 'HH:mm').toDate() : null);
const toHHmm = (value: Date | null) => (value ? moment(value).format('HH:mm') : '');

/** 1 ແຖວຂອງຟອມຫຼາຍຊ່ວງ — ຊ່ວງຂອງແຜນ + ເວລາທີ່ບັນທຶກໄວ້ (ຊ່ວງເກົ່າທີ່ສະແກນແລ້ວແຕ່ບໍ່ຢູ່ໃນແຜນ ຕໍ່ທ້າຍ) */
type PartRow = DayBlock & { checkIn: Date | null; checkOut: Date | null };
const partRowsOf = (blocks: DayBlock[], record: AttendanceRecord | null): PartRow[] => {
  const stored = record?.parts ?? [];
  const same = (a: Pick<DayBlock, 's' | 'e' | 'extra'>, b: Pick<DayBlock, 's' | 'e' | 'extra'>) => a.s === b.s && a.e === b.e && a.extra === b.extra;
  const rows: PartRow[] = blocks.map((b) => {
    const p = stored.find((x) => same(x, b));
    return { ...b, checkIn: toTime(p?.check_in_time), checkOut: toTime(p?.check_out_time) };
  });
  for (const p of stored) {
    if ((p.check_in_time || p.check_out_time) && !rows.some((r) => same(r, p))) rows.push({ ...p, checkIn: toTime(p.check_in_time), checkOut: toTime(p.check_out_time) });
  }
  // ລຽງຕາມເວລາ ແລ້ວກຳນົດ index ໃໝ່ (ຊື່ "ຊ່ວງ N" ນັບຕາມລຳດັບ)
  return rows.sort((a, b) => a.s - b.s).map((r, index) => ({ ...r, index }));
};

/**
 * HR ບັນທຶກ / ແກ້ໄຂ ການເຂົ້າວຽກຂອງ 1 ຄົນ 1 ມື້ (POST /attendance/save) — ລືມສະແກນ, ສະແກນບໍ່ໄດ້, ລາພັກ.
 * ເວລາທີ່ບໍ່ປ່ຽນ backend ຮັກສາເວລາສະແກນຈິງ ແລະ ພິກັດໄວ້
 */
const AttendanceForm = ({ employee, date, record, workStart, workEnd, breakStart, breakEnd, overnight = false, shiftName, blocks, onClose, onSaved }: {
  employee: AttendanceEmployee;
  date: string;
  record: AttendanceRecord | null;
  workStart: string;
  workEnd: string;
  /** ພັກທ່ຽງ (null = ບໍ່ມີ) — ສະແດງໃນຫົວຟອມ */
  breakStart?: string | null;
  breakEnd?: string | null;
  /** ກະຂ້າມທ່ຽງຄືນ — ເວລາອອກກ່ອນເວລາເຂົ້າ = ມື້ຖັດໄປ */
  overnight?: boolean;
  /** ຊື່ກະຂອງມື້ນັ້ນ (ສະແດງໃນຫົວຟອມ) */
  shiftName?: string | null;
  /** ມື້ຫຼາຍຊ່ວງ (ກະແບ່ງ 2 ຊ່ວງ / ກະເພີ່ມ) — ປ້ອນເວລາແຍກແຕ່ລະຊ່ວງ; null = 1 ຊ່ວງ */
  blocks?: DayBlock[] | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const [saving, setSaving] = useState(false);
  // ມື້ລາເຄິ່ງມື້: HR ບັນທຶກເວລາຂອງເຄິ່ງທີ່ມາວຽກ (ຄ່າເລີ່ມ = ເວລາຂອງເຄິ່ງນັ້ນ); ເລືອກລາພັກ = ປ່ຽນເປັນລາທັງມື້
  const half = record?.half_leave ?? 0;
  const halfStart = half === MORNING_OFF ? breakEnd ?? workStart : workStart;
  const halfEnd = half === AFTERNOON_OFF ? breakStart ?? workEnd : workEnd;
  const [status, setStatus] = useState<number>(half ? PRESENT : record?.status ?? PRESENT);
  const [checkIn, setCheckIn] = useState<Date | null>(toTime(record?.check_in_time ?? (record && !half ? null : halfStart)));
  const [checkOut, setCheckOut] = useState<Date | null>(toTime(record?.check_out_time ?? (record && !half ? null : halfEnd)));
  const [note, setNote] = useState(record?.note ?? '');
  // ມື້ລາເຄິ່ງມື້ ໃຊ້ແບບ 1 ຊ່ວງ (ເຄິ່ງທີ່ມາວຽກ) ຄືເກົ່າ
  const multi = !!blocks && blocks.length > 1 && !half;
  const [parts, setParts] = useState<PartRow[]>(() => (multi ? partRowsOf(blocks!, record) : []));
  const setPart = (index: number, side: 'checkIn' | 'checkOut', value: Date | null) =>
    setParts((list) => list.map((p) => (p.index === index ? { ...p, [side]: value } : p)));

  const submitParts = async () => {
    if (!parts.some((p) => p.checkIn)) return Notific.warning('attNeedCheckIn');
    const ok = await runSave(() => postApi('/attendance/save', {
      employee_id: employee._uuid,
      work_date: date,
      status,
      parts: parts.map((p) => ({ s: p.s, e: p.e, extra: p.extra, check_in: toHHmm(p.checkIn), check_out: toHHmm(p.checkOut) })),
      note,
    }), setSaving);
    if (ok) {
      onSaved();
      onClose();
    }
  };

  const submit = async () => {
    if (multi && status === PRESENT) return submitParts();
    const inText = toHHmm(checkIn);
    const outText = toHHmm(checkOut);
    if (status === PRESENT) {
      if (!inText) return Notific.warning('attNeedCheckIn');
      if (outText && outText <= inText && !overnight) return Notific.warning('hrCompanyTimeOrder');
    }
    const ok = await runSave(() => postApi('/attendance/save', {
      employee_id: employee._uuid,
      work_date: date,
      status,
      check_in: status === PRESENT ? inText : '',
      check_out: status === PRESENT ? outText : '',
      note,
    }), setSaving);
    if (ok) {
      onSaved();
      onClose();
    }
  };

  const picker = (value: Date | null, onChange: (v: Date | null) => void, cleanable: boolean) => (
    <TimePicker value={value} onChange={onChange} format="HH:mm" block cleanable={cleanable} placement="autoVerticalStart"
      hideMinutes={(minute: number) => minute % 5 !== 0 && minute !== value?.getMinutes()}
    />
  );

  return (
    <SettingModal title={t(record ? 'attEdit' : 'attAdd')} hint={`${t(weekdayKey(date))} ${dayLabel(date)} · ${shiftName ? `${shiftName} ` : t('hrQrWorkHours')} ${workTimeText(workStart, workEnd, breakStart, breakEnd, t(overnight || shiftName ? 'shBreak' : 'hrLunchBreak'))}${overnight ? ' (+1)' : ''}`}
      icon="fa-user-clock" saving={saving} onClose={onClose} onSubmit={submit}
    >
      <Form fluid>
        <div className="att-form-person">
          <HrAvatar url={employee.profile_url} name={employee.first_name} />
          <span>
            <b>{fullName(employee)}</b>
            <small>{employee.emp_code}{employee.department ? ` · ${employee.department.depart_name}` : ''}</small>
          </span>
        </div>
        <FormSection title={t('status')} note={half ? <><HalfTag half={half} /> {t('attHalfFormNote')}</> : undefined}>
          <ChoiceTiles className="is-wide" label={t('attDayStatus')} value={status} onChange={setStatus}
            options={[
              { value: PRESENT, label: t('attStatePresent'), icon: 'fa-circle-check', hint: t('attPresentHint') },
              { value: PAID_LEAVE, label: t('attStateLeave'), icon: 'fa-umbrella-beach', hint: t('attLeaveHint') },
              { value: UNPAID_LEAVE, label: t('attStateUnpaid'), icon: 'fa-money-bill-1-wave', hint: t('attUnpaidHint') },
            ]}
          />
        </FormSection>
        {status === PRESENT && multi && (
          <FormSection title={t('attPartTimes')} note={<><i className="fa-solid fa-circle-info" /> {t('attPartTimesNote')}</>}>
            <div className="is-wide att-part-rows">
              {parts.map((p) => (
                <div key={`${p.s}-${p.e}-${p.extra}`} className={`att-part-row${p.extra ? ' is-extra' : ''}`}>
                  <span className="att-part-name">
                    <b>{partName(parts, p.index, t)}</b>
                    <small>{p.start}–{p.end}{p.end_next_day ? ' (+1)' : ''}</small>
                  </span>
                  <div className="rs-form-group">
                    <label className="form-label">{t('attCheckIn')}</label>
                    {picker(p.checkIn, (v) => setPart(p.index, 'checkIn', v), true)}
                  </div>
                  <div className="rs-form-group">
                    <label className="form-label">{t('attCheckOut')}</label>
                    {picker(p.checkOut, (v) => setPart(p.index, 'checkOut', v), true)}
                  </div>
                </div>
              ))}
            </div>
          </FormSection>
        )}
        {status === PRESENT && !multi && (
          <FormSection title={t('attTimes')} note={<><i className="fa-solid fa-circle-info" /> {t('attTimesNote')}</>}>
            <div className="rs-form-group">
              <label className="form-label">{t('attCheckIn')}<span className="text-danger">*</span></label>
              {picker(checkIn, setCheckIn, false)}
            </div>
            <div className="rs-form-group">
              <label className="form-label">{t('attCheckOut')}</label>
              {picker(checkOut, setCheckOut, true)}
            </div>
          </FormSection>
        )}
        <FormSection title={t('attNote')}>
          <div className="is-wide rs-form-group">
            <Input as="textarea" rows={2} value={note} onChange={setNote} placeholder={t('attNotePlaceholder')} maxLength={255} />
          </div>
        </FormSection>
      </Form>
    </SettingModal>
  );
};

export default AttendanceForm;
