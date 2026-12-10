import { useMemo, useState } from 'react';
import { DatePicker, Form, Input, SelectPicker } from 'rsuite';
import moment from 'moment';
import { postApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useEmployees } from '../../../utils/selectOption';
import { useT } from '../../../context/LanguageContext';
import { useCompany } from '../../account/companyStore';
import { FormStep, SettingModal } from '../../account/setting/settingKit';
import { employeeLabel } from '../hrKit';
import { usePostData, type LeaveBalance } from './attendanceApi';
import { LeaveTypePicker, isOver, type LeaveRequest } from './requestKit';
import { HalfDayTiles, LeaveFilesField, PayTiles, leaveBody } from './leaveFormKit';

type Balance = { year: string; data: LeaveBalance[]; workdays: number | null; overlap: string | null };

const toDay = (date: Date) => moment(date).format('YYYY-MM-DD');

/**
 * HR ບັນທຶກລາພັກແທນພະນັກງານທີ່ບໍ່ໄດ້ໃຊ້ app (ຂຽນໃບລາ ແລ້ວພະນັກງານເຊັນ) — ອະນຸມັດທັນທີ (POST /leave/create):
 * 1 ພະນັກງານ + ປະເພດ (ມື້ທີ່ເຫຼືອຂອງຄົນນັ້ນ), 2 ວັນທີ (ມື້ເຮັດວຽກແທ້ຈາກ API — ກະ / ວັນພັກ; ລາ 1 ມື້ ເລືອກເຄິ່ງມື້ໄດ້),
 * 3 ເຫດຜົນ + ຮູບໃບລາທີ່ເຊັນແລ້ວ (ບໍ່ບັງຄັບ), 4 ໄດ້ / ຕັດເງິນເດືອນ (ຄ່າເລີ່ມ = ຕາມປະເພດ, ເກີນສິດ = ຕັດ) + ໝາຍເຫດ.
 * ບັນທຶກແລ້ວ → onSaved(ໃບລາ, ແນບໃບທີ່ເຊັນແລ້ວບໍ) — ໜ້າລາພັກເປີດໃບລາໃຫ້ພິມເຊັນ ເມື່ອຍັງບໍ່ໄດ້ແນບ
 */
const LeaveRecordForm = ({ onClose, onSaved }: { onClose: () => void; onSaved: (row: LeaveRequest | null, signed: boolean) => void }) => {
  const t = useT();
  const company = useCompany();
  const employees = useEmployees();
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [typePick, setTypeId] = useState<number | null>(null);
  const [start, setStart] = useState<Date | null>(null);
  const [end, setEnd] = useState<Date | null>(null);
  /** 0 ທັງມື້, 1 ເຄິ່ງເຊົ້າ, 2 ເຄິ່ງບ່າຍ — ສະເພາະລາ 1 ມື້ເຮັດວຽກ */
  const [half, setHalf] = useState(0);
  const [reason, setReason] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  /** null = ຕາມປະເພດ (ເກີນສິດ = ຕັດເງິນ) ຈົນກວ່າ HR ຈະເລືອກເອງ */
  const [paidPick, setPaidPick] = useState<boolean | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const from = start ? toDay(start) : null;
  const to = end && start && end >= start ? toDay(end) : from;
  const { data: balance } = usePostData<Balance>('/leave/balance', employeeId ? { employee_id: employeeId, start_date: from, end_date: to } : null);
  const balances = useMemo(() => (employeeId ? balance?.data ?? [] : []), [balance, employeeId]);
  // ປະເພດທີ່ຄົນນີ້ລາບໍ່ໄດ້ (ເພດ — ປ່ຽນພະນັກງານ) = ບໍ່ເລືອກ; ມີປະເພດດຽວ = ເລືອກໃຫ້
  const typeId = typePick && balances.some((b) => b._uuid === typePick) ? typePick : balances.length === 1 ? balances[0]._uuid : null;
  const workdays = from && balance ? balance.workdays ?? 0 : 0;
  const oneDay = !!from && from === to && workdays === 1;
  const halfDay = oneDay ? half : 0;
  const days = halfDay ? 0.5 : workdays;
  /** ບໍລິສັດຍັງບໍ່ໄດ້ຕັ້ງປະເພດການລາ — ສົ່ງ ໄດ້ / ບໍ່ໄດ້ເງິນເດືອນ (leave_type 2 | 3) ແທນປະເພດ */
  const typeless = !!employeeId && !!balance && !balance.data.length;
  const selected = balances.find((b) => b._uuid === typeId);
  const over = isOver(selected, days);
  const paid = paidPick ?? (selected ? Number(selected.paid) === 1 && !over : true);
  const options = useMemo(() => employees.map((e) => ({ value: e._uuid, label: e.label, employee: e })), [employees]);

  const submit = async () => {
    if (!employeeId) return Notific.warning('advPickEmployee');
    if (!typeId && !typeless) return Notific.warning('myPickType');
    if (!from || !to) return Notific.warning('myPickDates');
    if (!reason.trim()) return Notific.warning('myReasonRequired');
    const fields = {
      employee_id: String(employeeId),
      ...(typeless ? { leave_type: paid ? '2' : '3' } : { leave_type_id: String(typeId) }),
      start_date: from,
      end_date: to,
      half_day: String(halfDay),
      reason: reason.trim(),
      paid: paid ? '1' : '0',
      note: note.trim(),
    };
    try {
      setSaving(true);
      const res = await postApi('/leave/create', leaveBody(fields, files));
      Notific.success(res.data?.message ?? 'saveSuccessDone');
      onSaved(res.data?.data ?? null, files.length > 0);
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingModal title={t('lvRecordTitle')} hint={t('lvRecordHint')} icon="fa-file-signature" saving={saving} onClose={onClose} onSubmit={submit}
      wide keyboard={false} className="is-steps"
      submit={{ label: t('lvRecordSubmit'), icon: 'fa-check' }}
    >
      <Form fluid>
        <FormStep no={1} done={!!employeeId && (!!typeId || typeless)} title={t('lvRecordStepWho')} hint={t('lvRecordStepWhoHint')}>
          <div className="rs-form-group is-wide">
            <label className="form-label">{t('hrEmployee')}<span className="text-danger">*</span></label>
            <SelectPicker block data={options} value={employeeId} onChange={setEmployeeId} placeholder={t('select')}
              renderOption={employeeLabel} renderValue={(_, item) => employeeLabel(_, item)}
              popupClassName="acc-book-menu" locale={{ searchPlaceholder: t('search') }}
            />
          </div>
          <div className="rs-form-group is-wide">
            <label className="form-label">{t('leaveType')}<span className="text-danger">*</span></label>
            {!employeeId
              ? <p className="acc-arap-empty">{t('lvRecordPickFirst')}</p>
              : balances.length
                ? <LeaveTypePicker balances={balances} days={days} value={typeId} onChange={setTypeId} />
                : <p className="acc-arap-empty">{t(balance ? 'lvRecordNoTypes' : 'loadingDots')}</p>}
          </div>
        </FormStep>

        <FormStep no={2} done={!!from && workdays > 0 && !balance?.overlap} title={t('myLeaveStepDates')} hint={t('lvRecordStepDatesHint')}
          note={from && balance?.workdays !== null && balance?.workdays !== undefined
            ? <><i className="fa-regular fa-calendar-check" /> {t('lvRecordWorkdays').replace('{n}', String(days))}</>
            : undefined}
        >
          <div className="rs-form-group">
            <label className="form-label">{t('myDateFrom')}<span className="text-danger">*</span></label>
            <DatePicker value={start} onChange={(d) => { setStart(d); if (d && end && end < d) setEnd(null); }} format="dd/MM/yyyy" oneTap block />
          </div>
          <div className="rs-form-group">
            <label className="form-label">{t('myDateTo')}</label>
            <DatePicker value={end} onChange={setEnd} format="dd/MM/yyyy" oneTap block placeholder={start ? moment(start).format('DD/MM/YYYY') : undefined}
              shouldDisableDate={(d) => !!start && moment(d).isBefore(start, 'day')}
            />
          </div>
          {oneDay && <HalfDayTiles value={half} onChange={setHalf} breakStart={company?.break_start} breakEnd={company?.break_end} />}
          {!!halfDay && <p className="is-wide my-form-note"><i className="fa-solid fa-fingerprint" /> {t('myLeaveHalfNote')}</p>}
          {!!employeeId && !!from && balance?.workdays === 0 && (
            <p className="is-wide my-form-warn"><i className="fa-solid fa-calendar-xmark" /> {t('lvRecordNoWorkdays')}</p>
          )}
          {balance?.overlap && <p className="is-wide my-form-warn"><i className="fa-solid fa-triangle-exclamation" /> {balance.overlap}</p>}
        </FormStep>

        <FormStep no={3} done={!!reason.trim()} title={t('lvRecordStepPaper')} hint={t('lvRecordStepPaperHint')}>
          <div className="rs-form-group is-wide">
            <label className="form-label">{t('leaveReason')}<span className="text-danger">*</span></label>
            <Input as="textarea" rows={2} value={reason} onChange={setReason} maxLength={255} />
          </div>
          <LeaveFilesField files={files} onChange={setFiles} label={t('lvRecordSigned')} hint={t('lvRecordSignedHint')} />
        </FormStep>

        <FormStep no={4} done title={t('lvRecordStepPay')} hint={t('lvRecordStepPayHint')}>
          <div className="rs-form-group is-wide">
            <PayTiles value={paid} onChange={setPaidPick} />
            {over && <p className="lv-type-over"><i className="fa-solid fa-triangle-exclamation" /> {t('lvRecordOverQuota')}</p>}
          </div>
          <div className="rs-form-group is-wide">
            <label className="form-label">{t('leaveReviewNote')}</label>
            <Input as="textarea" rows={2} value={note} onChange={setNote} maxLength={255} placeholder={t('leaveReviewNotePlaceholder')} />
          </div>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default LeaveRecordForm;
