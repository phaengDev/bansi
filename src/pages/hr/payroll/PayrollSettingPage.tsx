import { useEffect, useState } from 'react';
import { Button, Form, Loader, NumberInput, SelectPicker, Toggle } from 'rsuite';
import { useHrPays } from '../../account/accountMenus';
import moment from 'moment';
import { getApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { useCurrency, useFinanceCategories } from '../../../utils/selectOption';
import { ChoiceTiles, FormStep } from '../../account/setting/settingKit';
import { runSave, useSettingList } from '../../account/setting/settingApi';
import { CurrencyPicker } from '../../../components/Elements/CurrencyPicker';
import { KIP, LATE_LEAVE, LATE_MONEY, cycleOfPeriod, cycleText, payAmount, payFormatter, refreshPayrollCycle, type PayrollSettings, type TaxBracket } from './payrollApi';
import { OT_KINDS, periodLabel, type LeaveType } from '../attendance/attendanceApi';

/** ຖັນອັດຕາ OT ໃນຕັ້ງຄ່າ ↔ ປະເພດ OT (tbl_overtime.kind) */
const OT_RATE_FIELDS = [
  ['ot_rate_normal', 1], ['ot_rate_night', 2], ['ot_rate_dayoff', 3], ['ot_rate_dayoff_night', 4],
] as const;

type Bracket = TaxBracket & { key: number };
let seq = 0;
const withKeys = (brackets: TaxBracket[]): Bracket[] => brackets.map((b) => ({ ...b, key: ++seq }));

const Field = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
  <div className="rs-form-group">
    <label className="form-label">{label}</label>
    {children}
    {hint && <small className="pay-field-hint">{hint}</small>}
  </div>
);

/** ສະວິດນະໂຍບາຍ ຫັກ / ບໍ່ຫັກ ທີ່ຫົວຂອງແຕ່ລະຂັ້ນ */
const PolicySwitch = ({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) => {
  const t = useT();
  return (
    <label className={`pay-policy-switch${on ? ' is-on' : ''}`}>
      <Toggle checked={on} onChange={onChange} disabled={!canEdit} />
      <span>{t(on ? 'payPolicyOn' : 'payPolicyOff')}</span>
    </label>
  );
};

/**
 * ແຖວນະໂຍບາຍ (ສະວິດ + ຫົວຂໍ້ + ຄຳອະທິບາຍ) — ໃຊ້ໃນຂັ້ນຫັກຕາມການເຂົ້າວຽກ ທີ່ມີ 2 ຢ່າງແຍກກັນ.
 * labels = ຄຳຂອງສະຖານະ [ເປີດ, ປິດ] (ຄ່າຕັ້ງຕົ້ນ ຫັກ / ບໍ່ຫັກ)
 */
const PolicyRow = ({ on, onChange, title, hint, labels = ['payPolicyOn', 'payPolicyOff'] }: {
  on: boolean;
  onChange: (on: boolean) => void;
  title: string;
  hint: string;
  labels?: [string, string];
}) => {
  const t = useT();
  return (
    <label className={`is-wide pay-policy-row${on ? ' is-on' : ''}`}>
      <Toggle checked={on} onChange={onChange} disabled={!canEdit} />
      <span>
        <b>{title}</b>
        <small>{hint}</small>
      </span>
      <em>{t(on ? labels[0] : labels[1])}</em>
    </label>
  );
};

/**
 * ຕັ້ງຄ່າເງິນເດືອນ — ນະໂຍບາຍເປີດ/ປິດ ການຫັກ (ປກສ, ອາກອນ, ຂາດວຽກ, ມາຊ້າ), ອັດຕາປະກັນສັງຄົມ, ຂັ້ນອາກອນລາຍໄດ້,
 * ຄ່າລ່ວງເວລາທີ່ບໍ່ເສຍອາກອນ, ນາທີຜ່ອນຜັນມາຊ້າ ແລະ ອັດຕາຄ່າລ່ວງເວລາ (OT) ຕາມປະເພດ. ປິດ = ລະບົບຄິດເປັນ 0 (ແຕ່ລະຄົນຍັງກຳນົດເອງໄດ້ໃນໃບເງິນເດືອນ).
 * ໃຊ້ກັບໃບເງິນເດືອນທີ່ສ້າງ / ຄິດໄລ່ໃໝ່ ຫຼັງບັນທຶກ (ໃບທີ່ຈ່າຍແລ້ວບໍ່ປ່ຽນ)
 */
const PayrollSettingPage = () => {
  const t = useT();
  const [values, setValues] = useState<PayrollSettings | null>(null);
  const [defaults, setDefaults] = useState<PayrollSettings | null>(null);
  /** ບໍລິສັດໃຊ້ບັນຊີແບບທຳມະດາ — ບໍ່ຫັກອາກອນລາຍໄດ້ (backend ບັງຄັບ); ຄ່າທີ່ຕັ້ງໄວ້ຍັງເກັບຢູ່ */
  const [taxLocked, setTaxLocked] = useState(false);
  const [brackets, setBrackets] = useState<Bracket[]>([]);
  const [saving, setSaving] = useState(false);
  const expenseCategories = useFinanceCategories(2);
  const hrPays = useHrPays();
  const currencies = useCurrency();
  const { rows: leaveTypes } = useSettingList<LeaveType>('/leave-type/fetch');
  /** ສະກຸນທີ່ບັນທຶກໄວ້ — ປ່ຽນ = ຖາມຢືນຢັນກ່ອນບັນທຶກ (ຕົວເລກເງິນເດືອນບໍ່ຖືກແປງ) */
  const [savedCurrency, setSavedCurrency] = useState<number | null>(null);

  const load = (data: PayrollSettings) => {
    setValues(data);
    setBrackets(withKeys(data.tax_brackets));
    setSavedCurrency(data.currency_id ?? null);
  };

  useEffect(() => {
    getApi('/payroll/setting')
      .then((res) => {
        load(res.data.data);
        setDefaults(res.data.defaults);
        setTaxLocked(!!res.data.tax_locked);
      })
      .catch((error) => Notific.error(getErrorMessage(error)));
  }, []);

  if (!values) return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;

  const set = <K extends keyof PayrollSettings>(key: K, value: PayrollSettings[K]) => setValues({ ...values, [key]: value });
  const num = (v: unknown) => Number(v) || 0;
  /** ຕົວຢ່າງຮອບ: ເດືອນໜ້າ (ຮອບເຕັມຕາມວັນຕັດຮອບທີ່ເລືອກ) */
  const examplePeriod = moment().add(1, 'month').format('YYYY-MM');
  const updateBracket = (key: number, patch: Partial<TaxBracket>) =>
    setBrackets((list) => list.map((b) => (b.key === key ? { ...b, ...patch } : b)));
  const addBracket = () => setBrackets((list) => {
    const last = list[list.length - 1];
    const prev = list[list.length - 2]?.upto ?? 0;
    // ແຊກຂັ້ນໃໝ່ກ່ອນຂັ້ນສຸດທ້າຍ ("ເກີນ…") — ຂັ້ນສຸດທ້າຍບໍ່ມີເພດານສະເໝີ
    return [...list.slice(0, -1), { key: ++seq, upto: prev * 2 || 1000000, rate: last?.rate ?? 0 }, ...(last ? [last] : [])];
  });

  // ກີບ = null ໃນ API; ຊ່ອງເລືອກສະແດງ LAK
  const kipId = currencies.find((c) => String(c.label).toUpperCase() === KIP.code)?.value ?? null;
  const currencyCode = (id: number | null) => (id ? currencies.find((c) => c.value === id)?.label : null) ?? KIP.code;
  const foreign = !!values.currency_id;
  const activeLeaveTypes = leaveTypes.filter((lt) => Number(lt.status) === 1 || lt._uuid === values.late_leave_type_id);

  const save = async () => {
    const list = brackets.map((b, i) => ({ upto: i === brackets.length - 1 ? null : num(b.upto), rate: num(b.rate) }));
    const ok = await runSave(async () => {
      const res = await putApi('/payroll/setting', { ...values, tax_brackets: list });
      load(res.data.data);
      // ວັນຕັດຮອບອາດປ່ຽນ — "ເດືອນນີ້" ຂອງໜ້າການເຂົ້າວຽກ / OT
      refreshPayrollCycle();
    }, setSaving);
    return ok;
  };

  const submit = () => {
    const list = brackets.map((b) => num(b.upto));
    for (let i = 1; i < list.length - 1; i++) {
      if (list[i] <= list[i - 1]) return Notific.warning('payBracketOrder');
    }
    if (values.late_method === LATE_LEAVE && !values.late_leave_type_id) return Notific.warning('payLateLeavePick');
    // ປ່ຽນສະກຸນ: ຕົວເລກເງິນເດືອນ / ເງິນອຸດໜູນ / OT ທີ່ມີຢູ່ ບໍ່ຖືກແປງ — ໃຫ້ HR ຢືນຢັນ
    if ((values.currency_id ?? null) !== savedCurrency) {
      return Notific.confirm(`${t('payCurrencyConfirm')} ${currencyCode(values.currency_id)}? ${t('payCurrencyForeignNote')}`, () => void save());
    }
    void save();
  };

  // ເພດານ ປກສ / ເງິນເດືອນທີ່ OT ບໍ່ເສຍອາກອນ / ຂັ້ນອາກອນ ເປັນກີບສະເໝີ (ກົດໝາຍ) — ເງິນເດືອນສະກຸນອື່ນແປງເປັນກີບກ່ອນທຽບ
  const kipFormat = payFormatter(KIP);
  const money = (key: 'sso_salary_cap' | 'ot_tax_free_salary', off: boolean) => (
    <NumberInput value={values[key]} onChange={(v) => set(key, num(v))} formatter={kipFormat} controls={false} prefix={KIP.symbol} min={0} disabled={!canEdit || off} />
  );
  const rate = (key: 'sso_employee_rate' | 'sso_employer_rate') => (
    <NumberInput value={values[key]} onChange={(v) => set(key, num(v))} postfix="%" min={0} max={100} step={0.5} disabled={!canEdit || !values.sso_enabled} />
  );
  /** ຂັ້ນອາກອນໃຊ້ຢູ່ແທ້ — ເປີດໄວ້ ແລະ ບໍ່ຖືກລັອກໂດຍບັນຊີແບບທຳມະດາ */
  const taxActive = values.tax_enabled && !taxLocked;
  const offNote = (text: string) => <p className="is-wide pay-policy-off"><i className="fa-solid fa-ban" /> {text}</p>;

  return (
    <div className="acs-page hr-company pay-settings">
      <Form fluid className="acc-book-main">
        {/* ຈໍກວ້າງ 2 ຖັນ: ຊ້າຍ ປກສ + ຫັກຕາມການເຂົ້າວຽກ, ຂວາ ຂັ້ນອາກອນ (ຍາວສຸດ) */}
        <div className="pay-settings-grid">
          <div className="pay-settings-col">
            <FormStep no={1} done title={t('payCycleTitle')} hint={t('payCycleHint')}>
              <div className="is-wide">
                <Field label={t('payCutoffDay')} hint={t('payCutoffDayHint')}>
                  <SelectPicker block cleanable={false} searchable={false} disabled={!canEdit} popupClassName="acc-book-menu"
                    data={[{ value: 0, label: t('payCutoffMonthEnd') }, ...Array.from({ length: 30 }, (_, i) => ({ value: i + 1, label: `${t('payCutoffDayN')} ${i + 1}` }))]}
                    value={values.cutoff_day ?? 0} onChange={(v) => set('cutoff_day', Number(v) || 0)}
                  />
                </Field>
              </div>
              <p className="is-wide pay-cycle-example">
                <i className="fa-regular fa-calendar" />
                <span>
                  {t('payCycleExample')} <b>{periodLabel(examplePeriod)}</b> = <b>{cycleText(cycleOfPeriod(examplePeriod, values.cutoff_day ?? 0))}</b>
                  <small>{t('payCycleNextMonth')}</small>
                </span>
              </p>
              <div className="is-wide">
                <Field label={t('payCurrency')} hint={t('payCurrencyHint')}>
                  <CurrencyPicker value={values.currency_id ?? kipId} cleanable={false} disabled={!canEdit}
                    onChange={(id) => set('currency_id', id && id !== kipId ? id : null)}
                  />
                </Field>
              </div>
              {foreign && (
                <p className="is-wide acc-bg-note is-warn pay-currency-note">
                  <i className="fa-solid fa-triangle-exclamation" /> {t('payCurrencyForeignNote')}
                </p>
              )}
            </FormStep>

            <FormStep no={2} done={values.sso_enabled} title={t('paySso')} hint={t('paySsoSettingHint')}
              note={<PolicySwitch on={values.sso_enabled} onChange={(on) => set('sso_enabled', on)} />}
            >
              {!values.sso_enabled && offNote(t('paySsoOffNote'))}
              <Field label={t('paySsoEmployeeRate')}>{rate('sso_employee_rate')}</Field>
              <Field label={t('paySsoEmployerRate')}>{rate('sso_employer_rate')}</Field>
              <Field label={t('paySsoCap')} hint={t('paySsoCapHint')}>{money('sso_salary_cap', !values.sso_enabled)}</Field>
            </FormStep>

            <FormStep no={3} done={values.deduct_absent || values.deduct_late} title={t('payAttendanceDeduction')} hint={t('payAttendanceSettingHint')}>
              <PolicyRow on={values.deduct_absent} onChange={(on) => set('deduct_absent', on)} title={t('payDeductAbsent')} hint={t('payDeductAbsentHint')} />
              <PolicyRow on={values.deduct_late} onChange={(on) => set('deduct_late', on)} title={t('payDeductLate')} hint={t('payDeductLateHint')} />
              {values.deduct_late && (
                <>
                  <ChoiceTiles<number> className="is-wide" label={t('payLateMethod')} value={values.late_method ?? LATE_MONEY} disabled={!canEdit}
                    onChange={(method) => set('late_method', method)}
                    options={[
                      { value: LATE_MONEY, label: t('payLateMoney'), icon: 'fa-coins', hint: t('payLateMoneyHint') },
                      { value: LATE_LEAVE, label: t('payLateLeave'), icon: 'fa-umbrella-beach', hint: t('payLateLeaveHint') },
                    ]}
                  />
                  {values.late_method === LATE_LEAVE && (
                    <div className="is-wide">
                      <Field label={`${t('payLateLeaveType')} *`} hint={t('payLateLeaveTypeHint')}>
                        <SelectPicker block cleanable={false} searchable={activeLeaveTypes.length > 8} disabled={!canEdit} popupClassName="acc-book-menu"
                          data={activeLeaveTypes.map((lt) => ({ value: lt._uuid, label: lt.max_per_year ? `${lt.name} · ${lt.max_per_year} ${t('leaveDayUnit')}` : lt.name }))}
                          value={values.late_leave_type_id} onChange={(v) => set('late_leave_type_id', v ?? null)} placeholder={t('lvPickType')}
                        />
                      </Field>
                    </div>
                  )}
                </>
              )}
              <Field label={t('payGrace')} hint={t('payGraceHint')}>
                <NumberInput value={values.late_grace_minutes} onChange={(v) => set('late_grace_minutes', Math.max(0, Math.round(num(v))))}
                  postfix={t('attMin')} min={0} max={120} disabled={!canEdit}
                />
              </Field>
            </FormStep>

            <FormStep no={4} done title={t('payOtSetting')} hint={t('payOtSettingHint')}>
              <Field label={t('payOtHoursPerDay')} hint={t('payOtHoursPerDayHint')}>
                <NumberInput value={values.ot_hours_per_day} onChange={(v) => set('ot_hours_per_day', num(v))}
                  postfix={t('attHour')} min={1} max={24} step={0.5} disabled={!canEdit}
                />
              </Field>
              <div className="is-wide pay-ot-rates">
                {OT_RATE_FIELDS.map(([key, kind]) => (
                  <label key={key} className={`pay-ot-rate ${OT_KINDS[kind].tone}`}>
                    <span><i className={`fa-solid ${OT_KINDS[kind].icon}`} /> {t(OT_KINDS[kind].label)}</span>
                    <NumberInput value={values[key]} onChange={(v) => set(key, num(v))} postfix="%" min={0} max={1000} step={10} disabled={!canEdit} />
                  </label>
                ))}
              </div>
              <PolicyRow on={values.ot_request_enabled !== false} onChange={(on) => set('ot_request_enabled', on)}
                title={t('payOtRequestApp')} hint={t('payOtRequestAppHint')} labels={['auditOn', 'auditOff']}
              />
            </FormStep>
          </div>
          <div className="pay-settings-col">
            <FormStep no={5} done={values.tax_enabled && !taxLocked} title={t('payTaxBrackets')} hint={t('payTaxBracketsHint')}
              note={!taxLocked && <PolicySwitch on={values.tax_enabled} onChange={(on) => set('tax_enabled', on)} />}
            >
              {taxLocked ? offNote(t('payTaxLockedNote')) : !values.tax_enabled && offNote(t('payTaxOffNote'))}
              <div className={`is-wide pay-brackets${taxActive ? '' : ' is-off'}`}>
                <div className="pay-bracket is-head">
                  <span>{t('payBracketFrom')}</span>
                  <span>{t('payBracketTo')}</span>
                  <span>{t('payBracketRate')}</span>
                  <span />
                </div>
                {brackets.map((b, i) => {
                  const last = i === brackets.length - 1;
                  const from = i === 0 ? 0 : num(brackets[i - 1].upto);
                  return (
                    <div key={b.key} className="pay-bracket">
                      <span className="pay-bracket-from">{i === 0 ? '0' : `> ${payAmount(from, KIP)}`}</span>
                      {last ? (
                        <span className="pay-bracket-open">{t('payBracketAbove')}</span>
                      ) : (
                        <NumberInput value={b.upto ?? 0} onChange={(v) => updateBracket(b.key, { upto: num(v) })} formatter={kipFormat}
                          controls={false} prefix="≤ ₭" min={0} disabled={!canEdit || !taxActive}
                        />
                      )}
                      <NumberInput value={b.rate} onChange={(v) => updateBracket(b.key, { rate: num(v) })} postfix="%" min={0} max={100} step={1}
                        disabled={!canEdit || !taxActive}
                      />
                      <button type="button" className="acc-gl-act is-danger" title={t('delete')}
                        disabled={!canEdit || !taxActive || brackets.length <= 1 || last}
                        onClick={() => setBrackets((list) => list.filter((x) => x.key !== b.key))}
                      >
                        <i className="fa-solid fa-xmark" />
                      </button>
                    </div>
                  );
                })}
                <button type="button" className="acc-rp-btn" disabled={!canEdit || !taxActive} onClick={addBracket}><i className="fa-solid fa-plus" /> {t('payBracketAdd')}</button>
              </div>
              <Field label={t('payOtTaxFree')} hint={t('payOtTaxFreeHint')}>{money('ot_tax_free_salary', !taxActive)}</Field>
            </FormStep>

            <FormStep no={6} done={values.advance_enabled} title={t('advMenu')} hint={t('advSettingHint')}
              note={<PolicySwitch on={values.advance_enabled} onChange={(on) => set('advance_enabled', on)} />}
            >
              {!values.advance_enabled && offNote(t('advOffNote'))}
              <Field label={t('advMaxPercent')} hint={t('advMaxPercentHint')}>
                <NumberInput value={values.advance_max_percent} onChange={(v) => set('advance_max_percent', Math.min(100, Math.max(0, num(v))))}
                  postfix="%" min={0} max={100} step={5} disabled={!canEdit || !values.advance_enabled}
                />
              </Field>
              <Field label={t('advMaxInstallments')} hint={t('advMaxInstallmentsHint')}>
                <NumberInput value={values.advance_max_installments} onChange={(v) => set('advance_max_installments', Math.min(36, Math.max(1, Math.round(num(v)))))}
                  postfix={t('advMonths')} min={1} max={36} disabled={!canEdit || !values.advance_enabled}
                />
              </Field>
            </FormStep>

            {/* ງົບປະມານຢູ່ໂມດູນບັນຊີ */}
            {!hrPays && (
              <FormStep no={7} done={!!values.budget_category_id} title={t('payBudgetLink')} hint={t('payBudgetLinkHint')}>
                <div className="is-wide">
                  <Field label={t('payBudgetCategory')} hint={t('payBudgetCategoryHint')}>
                    <SelectPicker block data={expenseCategories} value={values.budget_category_id} onChange={(v) => set('budget_category_id', v ?? null)}
                      placeholder={t('payBudgetNone')} disabled={!canEdit} popupClassName="acc-book-menu"
                    />
                  </Field>
                </div>
              </FormStep>
            )}
          </div>
        </div>

        <div className="hr-company-bar">
          <span>
            {values.updatedAt
              ? <><i className="fa-regular fa-clock" /> {t('hrCompanyUpdated')} {moment(values.updatedAt).format('DD/MM/YYYY HH:mm')}</>
              : <><i className="fa-solid fa-circle-info" /> {t('paySettingDefault')}</>}
          </span>
          <span className="hr-company-actions">
            {defaults && (
              <Button appearance="default" className="hr-company-cancel" disabled={!canEdit || saving}
                onClick={() => load({ ...defaults, updatedAt: values.updatedAt })}
              >
                <i className="fa-solid fa-arrow-rotate-left" /> {t('payUseDefaults')}
              </Button>
            )}
            <Button appearance="primary" className="hr-company-save" loading={saving} disabled={!canEdit} onClick={submit}>
              <i className="fa-solid fa-check" /> {t('save')}
            </Button>
          </span>
        </div>
      </Form>
    </div>
  );
};

export default PayrollSettingPage;
