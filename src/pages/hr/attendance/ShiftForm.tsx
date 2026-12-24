import { useRef, useState } from 'react';
import { Form, NumberInput } from 'rsuite';
import type { FormInstance } from 'rsuite';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { ChoiceTiles, FormStep, PickerField, SettingModal } from '../../account/setting/settingKit';
import { runSave, saveSetting } from '../../account/setting/settingApi';
import { usePayMoney } from '../payroll/payrollApi';
import { workHours } from '../hrApi';
import { WeekDays, WorkTimeFields, toHHmm, toTime, toggleDayOff } from '../workTimeKit';
import { DEFAULT_SHIFT_COLOR, SHIFT_COLORS, ShiftChip, useFollowDaysOffLabel, type Shift } from './shiftKit';

/** ວັນພັກຂອງກະ: 0 ຕາມສາຂາ/ບໍລິສັດ, 1 ວັນພັກປະຈຳອາທິດຂອງກະເອງ, 2 ພັກໝູນ N ມື້/ອາທິດ ຕາມຕາຕະລາງກະ */
type DaysOffMode = 0 | 1 | 2;
const WEEKLY_OFF_CHOICES = [1, 2, 3, 4, 5, 6];

/**
 * ຟອມກະ (3 ຂັ້ນ) — 1 ລະຫັດ + ຊື່ + ສີ, 2 ເວລາ (ຂ້າມທ່ຽງຄືນໄດ້) + ເວລາພັກ + ວັນພັກ (ຕາມບໍລິສັດ / ປະຈຳອາທິດ / ພັກໝູນ),
 * 3 ເງິນອຸດໜູນຕໍ່ມື້
 */
const ShiftForm = ({ data, count, onClose, onSaved }: {
  data: Shift | null;
  /** ຈຳນວນກະທີ່ມີ — ກະໃໝ່ຕໍ່ທ້າຍ */
  count: number;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const followLabel = useFollowDaysOffLabel();
  const fx = usePayMoney();
  const formRef = useRef<FormInstance>(null);
  const [saving, setSaving] = useState(false);
  const [color, setColor] = useState(data?.color || SHIFT_COLORS[count % SHIFT_COLORS.length] || DEFAULT_SHIFT_COLOR);
  const [rest, setRest] = useState(!!data?.break_start && !!data?.break_end);
  const [split, setSplit] = useState(!!Number(data?.split ?? 0));
  const [offMode, setOffMode] = useState<DaysOffMode>(data?.weekly_off ? 2 : data && data.days_off !== null ? 1 : 0);
  const [daysOff, setDaysOff] = useState<number[]>(data?.days_off ?? [0]);
  const [inputs, setInputs] = useState<any>({
    code: data?.code ?? '',
    name: data?.name ?? '',
    work_start: toTime(data?.work_start, '08:00'),
    work_end: toTime(data?.work_end, '17:00'),
    break_start: toTime(data?.break_start, '12:00'),
    break_end: toTime(data?.break_end, '13:00'),
    allowance: data?.allowance ?? 0,
    weekly_off: data?.weekly_off ?? 2,
  });
  const model = createModel<any>({
    code: requiredField(t('inputRequired'), 'string'),
    name: requiredField(t('inputRequired'), 'string'),
  });

  const start = toHHmm(inputs.work_start);
  const end = toHHmm(inputs.work_end);
  const breakStart = rest ? toHHmm(inputs.break_start) : '';
  const breakEnd = rest ? toHHmm(inputs.break_end) : '';
  const overnight = !!start && !!end && end <= start;
  const hours = workHours(start, end, breakStart, breakEnd, true);

  const toggleDay = (day: number) => {
    const next = toggleDayOff(daysOff, day);
    if (!next) return Notific.warning('hrCompanyNeedWorkday');
    setDaysOff(next);
  };

  const submit = async () => {
    if (!formRef.current?.check()) return;
    if (rest && hours >= workHours(start, end, null, null, true)) return Notific.warning('shBreakOrder');
    const payload = {
      code: String(inputs.code).trim().toUpperCase(),
      name: String(inputs.name).trim(),
      color,
      work_start: start,
      work_end: end,
      break_start: breakStart,
      break_end: breakEnd,
      own_days_off: offMode,
      days_off: daysOff.join(','),
      weekly_off: offMode === 2 ? Number(inputs.weekly_off) : null,
      allowance: Math.max(0, Math.round(Number(inputs.allowance) || 0)),
      split: rest && split ? 1 : 0,
      ...(data ? {} : { status: 1, sort: count + 1 }),
    };
    if (await runSave(() => saveSetting('/shift', data?._uuid, payload), setSaving)) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t(data ? 'shEdit' : 'shAdd')} hint={t('shFormHint')} icon="fa-clock-rotate-left" saving={saving}
      onClose={onClose} onSubmit={submit} className="is-steps" keyboard={false} wide
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <FormStep no={1} done={!!String(inputs.code).trim() && !!String(inputs.name).trim()} title={t('shInfo')} hint={t('shInfoHint')}
          note={String(inputs.code).trim() ? <ShiftChip shift={{ code: String(inputs.code).trim().toUpperCase(), color }} /> : undefined}
        >
          <div className="is-wide acs-code-name">
            <InputField name="code" label={t('shCode')} className="acc-book-upper" placeholder="A" />
            <InputField name="name" label={t('shName')} placeholder={t('shNamePlaceholder')} icon={<i className="fa-solid fa-signature" />} />
          </div>
          <div className="is-wide rs-form-group">
            <label className="form-label">{t('shColor')}</label>
            <div className="sh-colors" role="radiogroup" aria-label={t('shColor')}>
              {SHIFT_COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={c}
                  className={c === color ? 'is-active' : ''} style={{ background: c }} onClick={() => setColor(c)}
                >
                  {c === color && <i className="fa-solid fa-check" />}
                </button>
              ))}
            </div>
          </div>
        </FormStep>

        <FormStep no={2} done={hours > 0} title={t('shTime')} hint={t('shTimeHint')}
          note={hours > 0 ? <><i className="fa-solid fa-clock" /> {hours} {t('hrCompanyHoursPerDay')}</> : undefined}
        >
          <WorkTimeFields hasBreak={rest} onBreak={setRest} shift />
          {rest && (
            <>
              <ChoiceTiles<number>
                className="is-wide"
                label={t('shBreakKind')}
                value={split ? 1 : 0}
                onChange={(value) => setSplit(value === 1)}
                options={[
                  { value: 0, label: t('shBreakStay'), icon: 'fa-mug-saucer', hint: t('shBreakStayHint') },
                  { value: 1, label: t('shSplit'), icon: 'fa-scissors', hint: t('shSplitHint') },
                ]}
              />
              {split && (
                <p className="is-wide hr-note sh-split-note">
                  <i className="fa-solid fa-scissors" /> {t('shSplitNote')
                    .replace('{a}', `${start}–${breakStart}`)
                    .replace('{b}', `${breakEnd}–${end}`)}
                </p>
              )}
            </>
          )}
          {overnight && (
            <p className="is-wide hr-note sh-overnight-note">
              <i className="fa-solid fa-moon" /> {t('shOvernightNote').replace('{start}', start).replace('{end}', end)}
            </p>
          )}
          <ChoiceTiles<DaysOffMode>
            className="is-wide"
            label={t('hrCompanyDaysOff')}
            value={offMode}
            onChange={setOffMode}
            options={[
              { value: 0, label: followLabel, icon: 'fa-building', hint: t('shDaysOffFollowHint') },
              { value: 1, label: t('shDaysOffOwn'), icon: 'fa-calendar-week', hint: t('shDaysOffOwnHint') },
              { value: 2, label: t('shDaysOffRotating'), icon: 'fa-shuffle', hint: t('shDaysOffRotatingHint') },
            ]}
          />
          {offMode === 1 && (
            <div className="is-wide">
              <WeekDays daysOff={daysOff} onToggle={toggleDay} />
            </div>
          )}
          {offMode === 2 && (
            <>
              <PickerField name="weekly_off" label={t('shWeeklyOff')} searchable={false} cleanable={false}
                data={WEEKLY_OFF_CHOICES.map((n) => ({ label: `${n} ${t('shDaysPerWeek')}`, value: n }))}
              />
              <p className="is-wide hr-note sh-rotating-note">
                <i className="fa-solid fa-shuffle" /> {t('shRotatingNote').replace('{n}', String(inputs.weekly_off))}
              </p>
            </>
          )}
        </FormStep>

        <FormStep no={3} done={Number(inputs.allowance) > 0} title={t('shAllowance')} hint={t('shAllowanceHint')}>
          <div className="is-wide">
            <InputField name="allowance" label={t('shAllowancePerDay')} accepter={NumberInput} formatter={fx.formatter}
              controls={false} required={false} prefix={fx.symbol}
            />
          </div>
          <p className="is-wide hr-note sh-extra-note">
            <i className="fa-solid fa-calendar-plus" /> {t('shExtraNote')}
          </p>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default ShiftForm;
