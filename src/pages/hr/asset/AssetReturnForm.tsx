import { useEffect, useMemo, useRef, useState } from 'react';
import { DatePicker, Form, NumberInput, Textarea, Toggle } from 'rsuite';
import type { FormInstance } from 'rsuite';
import moment from 'moment';
import { getApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { useT } from '../../../context/LanguageContext';
import { ChoiceTiles, FormStep, PickerField, SettingModal } from '../../account/setting/settingKit';
import { fromApiDate, toApiDate } from '../../account/setting/settingApi';
import { payFormatter, payMoney } from '../payroll/payrollApi';
import { periodLabel } from '../attendance/attendanceApi';
import { AssetPersonLine, CategoryIcon, day } from './assetKit';
import { CONDITIONS, COND_GOOD, ISSUE_RETURNED, idOf, type AssetIssue, type ReturnInfo } from './assetApi';

const MONTHS_AHEAD = 12;

/**
 * ຮັບຊັບສິນຄືນ (3 ຂັ້ນ) — 1 ວັນທີ + ສະພາບ (ດີ / ເສຍຫາຍ / ເສຍ), 2 ຫັກເງິນເດືອນ (ສະເພາະເສຍຫາຍ / ເສຍ ແລະ ຜູ້ມີສິດເບິ່ງເງິນເດືອນ:
 * ຈຳນວນ — ເລີ່ມຕົ້ນ = ລາຄາ × ຈຳນວນ, ເດືອນເງິນເດືອນທີ່ຍັງບໍ່ໄດ້ຈ່າຍ — ຄົນທີ່ກຳລັງລາອອກ = ເດືອນຂອງມື້ສຸດທ້າຍ), 3 ໝາຍເຫດ.
 * ແກ້ການຮັບຄືນໄດ້ຈົນກວ່າເດືອນທີ່ຫັກຈະສົ່ງ / ຈ່າຍ
 */
const AssetReturnForm = ({ issue, onClose, onSaved }: { issue: AssetIssue; onClose: () => void; onSaved: (saved: AssetIssue | null) => void }) => {
  const t = useT();
  const formRef = useRef<FormInstance>(null);
  const editing = issue.status === ISSUE_RETURNED;
  const [info, setInfo] = useState<ReturnInfo | null>(null);
  const [saving, setSaving] = useState(false);
  const [condition, setCondition] = useState(issue.return_condition ?? COND_GOOD);
  const [deduct, setDeduct] = useState(issue.has_deduction);
  const [inputs, setInputs] = useState<any>({
    returned_date: fromApiDate(issue.returned_date) ?? new Date(),
    deduction: issue.deduction ?? null,
    deduct_period: issue.deduct_period ?? null,
    note: issue.return_note ?? '',
  });
  const setInput = (key: string, value: unknown) => setInputs((prev: any) => ({ ...prev, [key]: value }));

  useEffect(() => {
    let alive = true;
    getApi(`/asset/issue/${idOf(issue._uuid)}/return-info`)
      .then((res) => {
        if (!alive) return;
        const data: ReturnInfo = res.data;
        setInfo(data);
        setInputs((prev: any) => ({
          ...prev,
          deduct_period: prev.deduct_period ?? data.default_period,
          // ລາຄາເປັນສະກຸນຂອງບໍລິສັດ — ໃສ່ໃຫ້ເລີຍສະເພາະຄົນທີ່ຮັບເງິນເດືອນເປັນກີບ
          deduction: prev.deduction ?? (!data.currency.currency_id && data.value ? data.value : null),
        }));
      })
      .catch((error) => Notific.error(getErrorMessage(error)));
    return () => {
      alive = false;
    };
  }, [issue._uuid]);

  const cur = info?.currency ?? issue.currency;
  const canMoney = info?.can_see_money ?? issue.deduction !== null;
  const damaged = condition !== COND_GOOD;
  const periods = useMemo(() => {
    if (!info) return [];
    const list: string[] = [];
    const start = moment(`${info.default_period}-01`);
    for (let i = 0; i < MONTHS_AHEAD; i++) list.push(start.clone().add(i, 'month').format('YYYY-MM'));
    if (issue.deduct_period && !list.includes(issue.deduct_period)) list.unshift(issue.deduct_period);
    return list.map((p) => ({ value: p, label: periodLabel(p) }));
  }, [info, issue.deduct_period]);

  const model = createModel<any>({ returned_date: requiredField(t('selectRequired'), 'date') });

  const submit = async () => {
    if (!formRef.current?.check()) return;
    const amount = damaged && deduct ? Number(inputs.deduction) || 0 : 0;
    if (damaged && deduct && canMoney && amount <= 0) return Notific.warning('astDeductAmountRequired');
    if (amount > 0 && !inputs.deduct_period) return Notific.warning('astDeductPeriodRequired');
    const body: Record<string, unknown> = {
      returned_date: toApiDate(inputs.returned_date), condition, note: String(inputs.note ?? '').trim(),
    };
    if (canMoney) {
      body.deduction = amount;
      body.deduct_period = amount > 0 ? inputs.deduct_period : null;
    }
    try {
      setSaving(true);
      const res = await putApi(`/asset/issue/${idOf(issue._uuid)}/return`, body);
      Notific.success(editing ? 'saveSuccessDone' : 'astReturned');
      onSaved(res.data?.data ?? null);
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const item = issue.item;
  return (
    <SettingModal title={t(editing ? 'astEditReturn' : 'astReturn')} hint={t('astReturnHint')} icon="fa-rotate-left" saving={saving}
      onClose={onClose} onSubmit={submit} className="is-steps ast-form" keyboard={false} wide
      submit={{ label: t(editing ? 'save' : 'astReturnSubmit'), icon: 'fa-rotate-left' }}
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <div className="ast-return-head">
          {item && <CategoryIcon category={item.category} />}
          <span className="ast-return-item">
            <b>{item?.name ?? '—'}{issue.qty > 1 ? ` × ${issue.qty}` : ''}</b>
            <small>{[item?.code, item?.serial_no].filter(Boolean).join(' · ')}{` · ${t('astIssuedOn')} ${day(issue.issued_date)}`}</small>
          </span>
          <AssetPersonLine person={issue.employee} small />
        </div>

        <FormStep no={1} done title={t('astCondition')} hint={t('astConditionHint')}>
          <InputField name="returned_date" label={t('astReturnedDate')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block cleanable={false}
            shouldDisableDate={(date: Date) => moment(date).isBefore(moment(issue.issued_date), 'day') || moment(date).isAfter(moment(), 'day')}
          />
          <ChoiceTiles className="is-wide ast-cond-tiles" label={t('astCondition')} value={condition} onChange={(value) => {
            setCondition(value);
            if (value !== COND_GOOD && !deduct && !editing) setDeduct(true);
          }}
            options={CONDITIONS.map((c) => ({ value: c.value, label: t(c.label), icon: c.icon, hint: t(`${c.label}Hint`) }))}
          />
        </FormStep>

        <FormStep no={2} done={!damaged || !deduct || Number(inputs.deduction) > 0} title={t('astDeduction')} hint={t('astDeductionHint')}
          note={damaged && deduct && inputs.deduct_period ? <><i className="fa-solid fa-money-check-dollar" /> {t('accountAppPayroll')} {periodLabel(inputs.deduct_period)}</> : undefined}
        >
          {!damaged ? (
            <p className="is-wide hr-note"><i className="fa-solid fa-circle-check" /> {t('astNoDeductGood')}</p>
          ) : !canMoney ? (
            <p className="is-wide hr-note"><i className="fa-solid fa-lock" /> {t('astDeductNoRight')}</p>
          ) : (
            <>
              <label className="is-wide ast-deduct-toggle">
                <Toggle checked={deduct} onChange={setDeduct} />
                <span>
                  <b>{t('astDeductFromPay')}</b>
                  <small>{t('astDeductFromPayHint')}</small>
                </span>
              </label>
              {deduct && (
                <>
                  <InputField name="deduction" label={t('astDeductAmount')} accepter={NumberInput} controls={false} formatter={payFormatter(cur)}
                    prefix={cur?.symbol} suffix={cur?.code}
                  />
                  <PickerField name="deduct_period" label={t('astDeductPeriod')} data={periods} searchable={false} cleanable={false} placeholder={t('select')} />
                  {!!info?.value && (
                    <p className="is-wide ast-value-hint">
                      <i className="fa-solid fa-tag" /> {t('astValueHint').replace('{value}', payMoney(info.value, null))}
                      {!cur?.currency_id && Number(inputs.deduction) !== info.value && (
                        <button type="button" className="acc-link-btn" onClick={() => setInput('deduction', info.value)}>{t('astUseValue')}</button>
                      )}
                    </p>
                  )}
                  {info?.resign_last_day && (
                    <p className="is-wide hr-note is-warn">
                      <i className="fa-solid fa-door-open" /> {t('astResignNote').replace('{date}', day(info.resign_last_day))}
                    </p>
                  )}
                </>
              )}
            </>
          )}
        </FormStep>

        <FormStep no={3} done={!!String(inputs.note).trim()} title={t('astNoteStep')} hint={t('astReturnNoteHint')}>
          <div className="is-wide">
            <InputField name="note" label={t('attNote')} accepter={Textarea} rows={2} required={false} placeholder={t('astReturnNotePlaceholder')} />
          </div>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default AssetReturnForm;
