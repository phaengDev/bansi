import { useEffect, useRef, useState } from 'react';
import { DatePicker, Form, NumberInput, Textarea, Toggle } from 'rsuite';
import type { FormInstance } from 'rsuite';
import moment from 'moment';
import { getApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { useT } from '../../../context/LanguageContext';
import { useEmployees } from '../../../utils/selectOption';
import { useCanSeeSalary } from '../../account/accountMenus';
import { AttachmentPicker, FormStep, PickerField, SettingModal } from '../../account/setting/settingKit';
import { fromApiDate, toApiDate } from '../../account/setting/settingApi';
import { payFormatter, payMoney } from '../payroll/payrollApi';
import { periodLabel } from '../attendance/attendanceApi';
import { DOCUMENT_ACCEPT, MAX_FILE, downloadWithAuth } from '../hrApi';
import { RESIGN_KINDS, RS_APPROVED, resignKindOf, type Resignation, type ResignPreview } from './resignApi';

const kindOption = (label: string, item: any) => item && (
  <span className="mv-kind-opt"><i className={`fa-solid ${item.icon}`} /> {label}</span>
);
const day = (value: string | null | undefined) => (value ? moment(value).format('DD/MM/YYYY') : '—');

/**
 * ບັນທຶກການລາອອກ / ເລີກຈ້າງ (3 ຂັ້ນ) — 1 ພະນັກງານ + ເຫດຜົນ + ມື້ສຸດທ້າຍ, 2 ເງິນທີ່ຈະໄດ້ (ການຄິດຈາກ /resignation/preview:
 * ເດືອນທີ່ເຮັດວຽກ × % ຕາມເຫດຜົນ × ເງິນເດືອນ; ມື້ລາທີ່ເຫຼືອ; ເງິນເບີກຄ້າງ — HR ແກ້ຈຳນວນເອງໄດ້), 3 ເອກະສານ (ເຫດຜົນ, ໃບລາອອກ).
 * ບັນທຶກ = ລໍຖ້າຜູ້ມີສິດອະນຸມັດ
 */
const ResignationForm = ({ data, employeeId, onClose, onSaved }: {
  data: Resignation | null;
  employeeId?: number | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const formRef = useRef<FormInstance>(null);
  const canSeeSalary = useCanSeeSalary();
  const employees = useEmployees();
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<ResignPreview | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [removeFile, setRemoveFile] = useState(false);
  const [inputs, setInputs] = useState<any>({
    employee_id: data?.employee_id ?? employeeId ?? null,
    kind: data?.kind ?? null,
    last_day: fromApiDate(data?.last_day) ?? moment().endOf('month').toDate(),
    notice_date: fromApiDate(data?.notice_date) ?? new Date(),
    reason: data?.reason ?? '',
    // HR ແກ້ເອງ (ເປີດສະວິດ) — ບໍ່ດັ່ງນັ້ນ ຕາມການຄິດ
    severance_amount: data?.severance_manual ? data.severance_amount : null,
    leave_days: data?.leave_manual ? data.leave_days : null,
  });
  const [severanceManual, setSeveranceManual] = useState(!!data?.severance_manual);
  const [leaveManual, setLeaveManual] = useState(!!data?.leave_manual);
  const setInput = (key: string, value: unknown) => setInputs((prev: any) => ({ ...prev, [key]: value }));

  const lastDay = toApiDate(inputs.last_day);
  // ການຄິດໃໝ່ທຸກຄັ້ງທີ່ ພະນັກງານ / ເຫດຜົນ / ມື້ສຸດທ້າຍ ປ່ຽນ
  useEffect(() => {
    if (!inputs.employee_id || !inputs.kind || !lastDay) return setPreview(null);
    let alive = true;
    const query = new URLSearchParams({ employee_id: String(inputs.employee_id), kind: String(inputs.kind), last_day: lastDay });
    if (data) query.set('id', String(data._uuid));
    getApi(`/resignation/preview?${query}`)
      .then((res) => alive && setPreview(res.data.data))
      .catch((error) => Notific.error(getErrorMessage(error)));
    return () => {
      alive = false;
    };
  }, [inputs.employee_id, inputs.kind, lastDay]); // eslint-disable-line react-hooks/exhaustive-deps

  const model = createModel<any>({
    employee_id: requiredField(t('selectRequired'), 'number'),
    kind: requiredField(t('selectRequired'), 'number'),
    last_day: requiredField(t('selectRequired'), 'date'),
  });

  const cur = preview?.currency ?? data?.currency ?? null;
  const blockedByOpen = !!preview?.open && preview.open._uuid !== data?._uuid;
  const problem = preview?.problem ?? null;
  const kind = inputs.kind ? resignKindOf(inputs.kind) : null;
  const amount = severanceManual ? Number(inputs.severance_amount) || 0 : preview?.severance ?? 0;
  const leave = preview?.leave ?? null;
  const shownLeave = leaveManual ? Number(inputs.leave_days) || 0 : leave?.days ?? 0;
  const advance = preview?.advance_balance ?? 0;

  const submit = async () => {
    if (!formRef.current?.check()) return;
    if (blockedByOpen) return Notific.warning(t('rsHasOpen'));
    if (problem) return Notific.warning(problem);
    const body = new FormData();
    body.append('employee_id', String(inputs.employee_id));
    body.append('kind', String(inputs.kind));
    body.append('last_day', lastDay ?? '');
    body.append('notice_date', toApiDate(inputs.notice_date) ?? '');
    body.append('reason', String(inputs.reason ?? '').trim());
    if (canSeeSalary) {
      body.append('severance_manual', severanceManual ? '1' : '0');
      if (severanceManual) body.append('severance_amount', String(Number(inputs.severance_amount) || 0));
    }
    body.append('leave_manual', leaveManual ? '1' : '0');
    if (leaveManual) body.append('leave_days', String(Number(inputs.leave_days) || 0));
    if (file) body.append('files', file);
    if (data && removeFile && !file) body.append('remove_file', '1');
    try {
      setSaving(true);
      if (data) await putApi(`/resignation/${btoa(String(data._uuid))}`, body);
      else await postApi('/resignation/create', body);
      Notific.success(data ? 'saveSuccessDone' : 'rsSubmitted');
      onSaved();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const pickFile = (picked: File) => {
    if (picked.size > MAX_FILE) return Notific.warning('incomeFileSize');
    setFile(picked);
    setRemoveFile(false);
  };

  const fmt = payFormatter(cur);
  return (
    <SettingModal title={t(data ? 'rsEdit' : 'rsAdd')} hint={t('rsFormHint')} icon="fa-door-open" saving={saving}
      onClose={onClose} onSubmit={submit} className="is-steps mv-form rsn-form" keyboard={false} wide
      submit={{ label: t(data ? 'save' : 'rsSubmit'), icon: 'fa-paper-plane', disabled: blockedByOpen || !!problem }}
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <FormStep no={1} done={!!inputs.employee_id && !!inputs.kind && !!inputs.last_day} title={t('rsWho')} hint={t('rsWhoHint')}>
          <div className="is-wide">
            <PickerField name="employee_id" label={t('hrEmployee')} data={employees} placeholder={t('select')} disabled={!!data || !!employeeId} cleanable={false} />
          </div>
          <div className="is-wide">
            <PickerField name="kind" label={t('rsKind')} data={RESIGN_KINDS.map((k) => ({ ...k, label: t(k.label) }))} placeholder={t('select')}
              searchable={false} cleanable={false} renderOption={kindOption} renderValue={(_: unknown, item: any) => kindOption(item?.label, item)}
            />
          </div>
          <InputField name="last_day" label={t('rsLastDay')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block cleanable={false} />
          <InputField name="notice_date" label={t('rsNoticeDate')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block required={false} />
          {blockedByOpen && preview?.open && (
            <p className="is-wide hr-note is-warn">
              <i className="fa-solid fa-triangle-exclamation" /> {t('rsHasOpen')} ({t(resignKindOf(preview.open.kind).label)} · {day(preview.open.last_day)})
            </p>
          )}
          {problem && <p className="is-wide hr-note is-warn"><i className="fa-solid fa-lock" /> {problem}</p>}
        </FormStep>

        <FormStep no={2} done={!!preview} title={t('rsSettlement')} hint={t('rsSettlementHint')}
          note={preview ? <><i className="fa-solid fa-money-check-dollar" /> {t('accountAppPayroll')} {periodLabel(preview.pay_period)}</> : undefined}
        >
          {!preview ? (
            <p className="is-wide hr-note"><i className="fa-solid fa-user" /> {t('rsPickFirst')}</p>
          ) : (
            <>
              <div className="is-wide rsn-calc">
                <div className="rsn-calc-head">
                  <span>
                    <small>{t('rsSeverance')}</small>
                    <b className={amount ? '' : 'is-zero'}>{canSeeSalary ? payMoney(amount, cur) : '•••'}</b>
                  </span>
                  {canSeeSalary && (
                    <label className="rsn-manual">
                      <Toggle size="sm" checked={severanceManual} onChange={(on) => {
                        setSeveranceManual(on);
                        if (on && inputs.severance_amount === null) setInput('severance_amount', preview.severance ?? 0);
                      }} />
                      <span>{t('rsEditAmount')}</span>
                    </label>
                  )}
                </div>
                {severanceManual && canSeeSalary ? (
                  <InputField name="severance_amount" label={t('rsSeveranceAmount')} accepter={NumberInput} controls={false} formatter={fmt}
                    prefix={cur?.symbol} suffix={cur?.code} required={false}
                  />
                ) : (
                  <p className="rsn-formula">
                    {preview.rate > 0 ? (
                      <>
                        <span>{canSeeSalary ? payMoney(preview.base, cur) : '•••'} <small>{t('rsLastSalary')}</small></span>
                        <i>×</i>
                        <span>{preview.rate}% <small>{t('rsRateOfKind')}</small></span>
                        <i>×</i>
                        <span>{preview.months} <small>{t('rsMonthsWorked')}</small></span>
                      </>
                    ) : (
                      <span className="is-none"><i className="fa-solid fa-circle-info" /> {t('rsNoSeveranceFor').replace('{kind}', kind ? t(kind.label) : '—')}</span>
                    )}
                  </p>
                )}
                <small className="rsn-since">
                  {t('rsWorkedSince').replace('{date}', day(preview.start_date)).replace('{months}', String(preview.months))}
                </small>
              </div>

              <div className="is-wide rsn-calc">
                <div className="rsn-calc-head">
                  <span>
                    <small>{t('rsLeavePayout')}</small>
                    <b className={shownLeave ? '' : 'is-zero'}>{shownLeave} {t('payDays')}</b>
                  </span>
                  <label className="rsn-manual">
                    <Toggle size="sm" checked={leaveManual} onChange={(on) => {
                      setLeaveManual(on);
                      if (on && inputs.leave_days === null) setInput('leave_days', leave?.days ?? 0);
                    }} />
                    <span>{t('rsEditDays')}</span>
                  </label>
                </div>
                {leaveManual ? (
                  <InputField name="leave_days" label={t('rsLeavePayoutDays')} accepter={NumberInput} {...({ step: 0.5, min: 0 } as object)} required={false} suffix={t('payDays')} />
                ) : !preview.leave_payout ? (
                  <p className="rsn-formula"><span className="is-none"><i className="fa-solid fa-circle-info" /> {t('rsLeavePayoutOff')}</span></p>
                ) : leave ? (
                  <p className="rsn-formula">
                    <span>{leave.entitled} <small>{t('rsLeaveEntitled')}</small></span>
                    <i>−</i>
                    <span>{leave.used + leave.pending} <small>{t('rsLeaveUsed')}</small></span>
                    <i>=</i>
                    <span>{leave.days} <small>{preview.leave_type?.name ?? ''}</small></span>
                  </p>
                ) : null}
                <small className="rsn-since">{t('rsLeavePayoutHint')}</small>
              </div>

              {canSeeSalary && advance > 0 && (
                <p className="is-wide hr-note is-warn">
                  <i className="fa-solid fa-hand-holding-dollar" /> {t('rsAdvanceNote').replace('{amount}', payMoney(advance, cur))}
                </p>
              )}
              <p className="is-wide hr-note">
                <i className="fa-solid fa-circle-info" /> {t('rsAfterNote').replace('{date}', day(lastDay)).replace('{period}', periodLabel(preview.pay_period))}
              </p>
              {data?.status === RS_APPROVED && <p className="is-wide hr-note is-warn"><i className="fa-solid fa-pen" /> {t('rsEditApproved')}</p>}
            </>
          )}
        </FormStep>

        <FormStep no={3} done={!!String(inputs.reason).trim() || !!file} title={t('rsDocs')} hint={t('rsDocsHint')}>
          <div className="is-wide">
            <InputField name="reason" label={t('rsReason')} accepter={Textarea} rows={2} required={false} />
          </div>
          <div className="is-wide rs-form-group">
            <label className="form-label">{t('rsFile')}</label>
            <AttachmentPicker
              file={file}
              existingName={removeFile ? null : data?.original_name}
              onOpenExisting={data?.has_file ? () => downloadWithAuth(`/resignation/file/${btoa(String(data._uuid))}`, data.original_name ?? 'resignation') : undefined}
              onPick={pickFile}
              onClear={() => {
                setFile(null);
                if (data?.has_file) setRemoveFile(true);
              }}
              accept={DOCUMENT_ACCEPT}
              hint={t('rsFileHint')}
            />
          </div>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default ResignationForm;
