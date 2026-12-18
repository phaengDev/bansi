import { useMemo, useState } from 'react';
import { DatePicker, Form } from 'rsuite';
import moment from 'moment';
import { putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { InputField } from '../../../utils/inputFields';
import { useBanks, useBranches, useDepartments, useEmployees, usePositions, useShifts } from '../../../utils/selectOption';
import { useT } from '../../../context/LanguageContext';
import { useHrFeatures } from '../../account/accountSettings';
import { ChoiceTiles, FormStep, PickerField, SettingModal } from '../../account/setting/settingKit';
import { WAGE_TYPES, fullName, useHrOptions, type Employee } from '../hrApi';
import { ATT_MODES, ATT_NORMAL } from '../attendance/attendanceApi';
import { useCanApproveMovement } from '../movement/movementApi';
import { BULK_FIELDS, currentValue, type BulkField, type BulkResult } from './importApi';

/** ສະແດງຊື່ຄົນທີ່ເລືອກສູງສຸດເທົ່ານີ້ (+N) */
const SHOW_PEOPLE = 40;
/** ຕົວເລືອກ "ບໍ່ມີ" ໃນ picker (ສຳນັກງານໃຫຍ່ / ບໍ່ມີກະ / ບໍ່ມີຫົວໜ້າ…) → ສົ່ງ null */
const NONE = 0;

type BulkForm = { value: number | null; date: Date | null };

/**
 * ຕັ້ງຄ່າດຽວໃຫ້ພະນັກງານທີ່ເລືອກທັງໝົດ (PUT /employee/bulk) — ພະແນກ / ຕຳແໜ່ງ / ສາຂາ ສະເພາະຜູ້ມີສິດອະນຸມັດການເຄື່ອນໄຫວ
 * (ຄືກັບແກ້ໃນຟອມ, ເກັບປະຫວັດລາຍຄົນ). ຄົນທີ່ຕັ້ງບໍ່ໄດ້ (ບໍ່ມີເລກບັນຊີ, ສາຍລາຍງານວົນ…) ລະບົບຂ້າມ ແລະ ບອກເຫດຜົນ.
 * ເງິນເດືອນ, ສະກຸນເງິນ, ເລກບັດ, ສັນຍາ… ແກ້ທີລະຄົນໃນຟອມພະນັກງານ
 */
const BulkEditModal = ({ employees, onClose, onSaved }: { employees: Employee[]; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const features = useHrFeatures();
  const canApprove = useCanApproveMovement();
  const departments = useDepartments();
  const positions = usePositions();
  const branches = useBranches(features.branches);
  const shifts = useShifts(features.shifts);
  const banks = useBanks();
  const hrOptions = useHrOptions();
  const people = useEmployees();
  const [field, setField] = useState<BulkField | null>(null);
  const [form, setForm] = useState<BulkForm>({ value: null, date: null });
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<BulkResult | null>(null);

  const fields = BULK_FIELDS.filter((f) => !f.feature || features[f.feature]);
  const meta = BULK_FIELDS.find((f) => f.key === field);
  const choose = (key: BulkField) => {
    setField(key);
    // ສະວິດ / ທາງເລືອກ ມີຄ່າເລີ່ມຕົ້ນ; picker ໃຫ້ເລືອກເອງ
    setForm({ value: key === 'scan_any_branch' ? 1 : key === 'attendance_mode' ? ATT_NORMAL : key === 'wage_type' ? 1 : null, date: null });
  };

  const none = (label: string) => ({ value: NONE, label: t(label) });
  const pickerData: Partial<Record<BulkField, Record<string, unknown>[]>> = {
    department_id: departments,
    position_id: positions,
    branch_id: [none('brHeadOffice'), ...branches.filter((b) => Number(b.status) === 1)],
    shift_id: [none('hrNoShift'), ...shifts.filter((s) => Number(s.status) === 1)],
    reports_to_id: [none('hrNoBossPick'), ...people.filter((p) => !employees.some((e) => e._uuid === p.value))],
    employee_type_id: [none('bulkNoneType'), ...hrOptions.employee_type.map((o) => ({ value: o._uuid, label: o.name }))],
    bank_id: banks,
  };
  const tiles: Partial<Record<BulkField, { value: number; label: string; icon?: string; hint?: string }[]>> = {
    scan_any_branch: [{ value: 1, label: t('bulkYes'), icon: 'fa-location-dot', hint: t('hrScanAnyBranchOn') }, { value: 0, label: t('bulkNo'), icon: 'fa-store', hint: t('hrScanAnyBranchOff') }],
    attendance_mode: Object.entries(ATT_MODES).map(([value, m]) => ({ value: Number(value), label: t(m.label), icon: m.icon, hint: t(m.hint) })),
    wage_type: WAGE_TYPES.map((w) => ({ value: w.value, label: t(w.label), icon: w.value === 2 ? 'fa-clock' : 'fa-calendar' })),
  };

  /** ຄ່າທີ່ສົ່ງ (ແລະ ທຽບກັບຄ່າເກົ່າ) — null = ບໍ່ມີ / ຍັງບໍ່ໄດ້ເລືອກ */
  const value: string | number | null = !field ? null
    : field === 'start_date' ? (form.date ? moment(form.date).format('YYYY-MM-DD') : null)
    : form.value === NONE && field in pickerData && field !== 'department_id' && field !== 'bank_id' ? null
    : form.value;
  const picked = !!field && (field === 'start_date' ? !!form.date : form.value !== null && form.value !== undefined);
  const blocked = !!meta?.locked && !canApprove;

  // ຈະປ່ຽນ / ຄືເກົ່າ / ຂ້າມ (ບໍ່ມີເລກບັນຊີ) — ຄິດຈາກຂໍ້ມູນໃນລາຍການ; server ກວດອີກຮອບ
  const preview = useMemo(() => {
    if (!field || !picked) return null;
    const target = value === null ? '' : String(value);
    let change = 0;
    let same = 0;
    let noAccount = 0;
    for (const e of employees) {
      if (field === 'bank_id' && !e.bank_account_no) noAccount++;
      else if (currentValue(e, field) === target) same++;
      else change++;
    }
    return { change, same, noAccount };
  }, [employees, field, picked, value]);

  const submit = async () => {
    if (result) {
      onClose();
      return;
    }
    if (!field || !picked || blocked) return;
    setSaving(true);
    try {
      const res = await putApi<{ data: BulkResult }>('/employee/bulk', { ids: employees.map((e) => e._uuid), field, value });
      const done = res.data.data;
      onSaved();
      if (done.skipped.length) setResult(done);
      else {
        Notific.success(t('bulkDone').replace('{n}', String(done.updated)));
        onClose();
      }
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const title = t('bulkTitle').replace('{n}', String(employees.length));
  if (result) {
    return (
      <SettingModal title={title} icon="fa-users-gear" onClose={onClose} onSubmit={onClose} className="is-steps emb-modal" resultOnly submit={{ label: t('close'), icon: 'fa-check' }}>
        <div className="emb-result">
          <p className="emi-alert is-good"><i className="fa-solid fa-circle-check" /> {t('bulkDone').replace('{n}', String(result.updated))}
            {!!result.unchanged && <> · {t('bulkUnchanged').replace('{n}', String(result.unchanged))}</>}
          </p>
          <p className="emi-alert is-bad"><i className="fa-solid fa-triangle-exclamation" /> {t('bulkSkipped').replace('{n}', String(result.skipped.length))}</p>
          <ul className="emb-skipped">
            {result.skipped.map((s) => <li key={s.id}><b>{s.name}</b><small>{s.reason}</small></li>)}
          </ul>
        </div>
      </SettingModal>
    );
  }

  return (
    <SettingModal title={title} hint={t('bulkHint')} icon="fa-users-gear" saving={saving} onClose={onClose} onSubmit={submit}
      className="is-steps emb-modal" keyboard={false} wide
      submit={{ label: t('bulkSave').replace('{n}', String(preview?.change ?? employees.length)), icon: 'fa-check', disabled: !picked || blocked || !preview?.change }}
    >
      <Form fluid formValue={form} onChange={(next) => setForm(next as BulkForm)}>
        <FormStep no={1} done={!!field} title={t('bulkStepField')} hint={t('bulkStepFieldHint')}>
          <div className="is-wide emb-fields" role="radiogroup">
            {fields.map((f) => {
              const locked = !!f.locked && !canApprove;
              return (
                <button key={f.key} type="button" role="radio" aria-checked={field === f.key} disabled={locked}
                  className={`emb-field${field === f.key ? ' is-active' : ''}${locked ? ' is-locked' : ''}`}
                  title={locked ? t('bulkLockedNote') : undefined} onClick={() => choose(f.key)}
                >
                  <i className={`fa-solid ${locked ? 'fa-lock' : f.icon}`} />
                  <span>{t(f.label)}</span>
                </button>
              );
            })}
          </div>
          {!canApprove && <small className="is-wide emi-dept-note"><i className="fa-solid fa-lock" /> {t('bulkLockedNote')}</small>}
          <small className="is-wide emi-dept-note"><i className="fa-solid fa-circle-info" /> {t('bulkPerPersonNote')}</small>
        </FormStep>

        <FormStep no={2} done={picked} title={t('bulkStepValue')} hint={meta ? t(meta.label) : t('bulkPickFieldFirst')}>
          {!field && <p className="is-wide emi-wait is-idle"><i className="fa-solid fa-arrow-up" /> {t('bulkPickFieldFirst')}</p>}
          {field && pickerData[field] && (
            <PickerField key={field} name="value" label={t(meta!.label)} data={pickerData[field]!} className="is-wide"
              cleanable={false} searchable placeholder={t('select')} />
          )}
          {field && tiles[field] && (
            <ChoiceTiles key={field} className="is-wide" label={t(meta!.label)} value={form.value ?? -1} options={tiles[field]!}
              onChange={(next) => setForm((f) => ({ ...f, value: next }))} />
          )}
          {field === 'start_date' && (
            <InputField name="date" label={t('hrStartDate')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block />
          )}
          {field === 'bank_id' && <small className="is-wide emi-dept-note"><i className="fa-solid fa-circle-info" /> {t('bulkBankNote')}</small>}
        </FormStep>

        <FormStep no={3} done={!!preview?.change} title={t('bulkStepCheck')} hint={t('bulkStepCheckHint')}>
          {preview && (
            <div className="is-wide emi-stats">
              <span className="emi-stat is-good"><b>{preview.change}</b><small>{t('bulkWillChange')}</small></span>
              <span className="emi-stat"><b>{preview.same}</b><small>{t('bulkSame')}</small></span>
              {field === 'bank_id' && <span className={`emi-stat${preview.noAccount ? ' is-bad' : ''}`}><b>{preview.noAccount}</b><small>{t('bulkNoAccount')}</small></span>}
            </div>
          )}
          {meta?.locked && canApprove && <small className="is-wide emi-dept-note"><i className="fa-solid fa-clock-rotate-left" /> {t('bulkHistoryNote')}</small>}
          <div className="is-wide emb-people">
            {employees.slice(0, SHOW_PEOPLE).map((e) => <span key={e._uuid} className="acs-chip">{e.emp_code} · {fullName(e)}</span>)}
            {employees.length > SHOW_PEOPLE && <span className="acs-chip is-more">+{employees.length - SHOW_PEOPLE}</span>}
          </div>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default BulkEditModal;
