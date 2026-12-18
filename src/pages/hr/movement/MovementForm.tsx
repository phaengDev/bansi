import { useEffect, useMemo, useRef, useState } from 'react';
import { DatePicker, Form, NumberInput, Textarea } from 'rsuite';
import type { FormInstance } from 'rsuite';
import moment from 'moment';
import { getApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { useT } from '../../../context/LanguageContext';
import { useBranches, useCurrency, useDepartments, useEmployees, usePositions } from '../../../utils/selectOption';
import { useHrFeatures } from '../../account/accountSettings';
import { useCanSeeSalary } from '../../account/accountMenus';
import { AttachmentPicker, FormStep, PickerField, SettingModal } from '../../account/setting/settingKit';
import { fromApiDate, toApiDate } from '../../account/setting/settingApi';
import { KIP, payMoney, useCurrencyOf, usePayMoney } from '../payroll/payrollApi';
import { CurrencyPicker } from '../../../components/Elements/CurrencyPicker';
import { DOCUMENT_ACCEPT, MAX_FILE, downloadWithAuth, useHrOptions } from '../hrApi';
import { MOVEMENT_KINDS, kindOf, type Movement, type MovementCurrent, type MovementFieldKey } from './movementApi';

const kindOption = (label: string, item: any) => item && (
  <span className="mv-kind-opt"><i className={`fa-solid ${item.icon}`} /> {label}</span>
);

/**
 * ສະເໜີການເຄື່ອນໄຫວ (3 ຂັ້ນ) — 1 ພະນັກງານ + ປະເພດ + ວັນທີມີຜົນ, 2 ສິ່ງທີ່ປ່ຽນ (ຄ່າປັດຈຸບັນ → ຄ່າໃໝ່; ສົ່ງທຸກຊ່ອງ backend ເອົາສະເພາະທີ່ປ່ຽນ),
 * 3 ເອກະສານ (ເລກທີຂໍ້ຕົກລົງ, ເຫດຜົນ, ໄຟລ໌). ບັນທຶກ = ລໍຖ້າຜູ້ມີສິດອະນຸມັດ.
 * ປ່ຽນສະກຸນເງິນເດືອນ: ວັນມີຜົນ = ມື້ທຳອິດຂອງຮອບເງິນເດືອນ (ຕັ້ງໃຫ້ເອງ), ເງິນເດືອນໃໝ່ເປັນສະກຸນໃໝ່ (ບັງຄັບ)
 */
const MovementForm = ({ data, employeeId, onClose, onSaved }: {
  /** ແກ້ໄຂການສະເໜີທີ່ຍັງລໍຖ້າອະນຸມັດ */
  data: Movement | null;
  /** ສະເໜີໃຫ້ຄົນນີ້ (ຈາກລາຍລະອຽດພະນັກງານ) */
  employeeId?: number | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const currencyOf = useCurrencyOf();
  const kipId = useCurrency().find((c) => String(c.label).toUpperCase() === KIP.code)?.value ?? null;
  const formRef = useRef<FormInstance>(null);
  const features = useHrFeatures();
  const canSeeSalary = useCanSeeSalary();
  const employees = useEmployees();
  const departments = useDepartments();
  const positions = usePositions();
  const branches = useBranches(features.branches);
  const hrOptions = useHrOptions();
  const [saving, setSaving] = useState(false);
  const [current, setCurrent] = useState<MovementCurrent | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [removeFile, setRemoveFile] = useState(false);
  const [inputs, setInputs] = useState<any>({
    employee_id: data?.employee_id ?? employeeId ?? null,
    kind: data?.kind ?? null,
    effective_date: fromApiDate(data?.effective_date) ?? moment().add(1, 'month').startOf('month').toDate(),
    decision_no: data?.decision_no ?? '',
    reason: data?.reason ?? '',
    department_id: null, position_id: null, branch_id: 0, basic_salary: null, employee_type_id: null, contract_end: null,
  });
  /** ສະກຸນທີ່ເລືອກ (_id ຂອງ tbl_currency; ກີບ = _id ຂອງ LAK) — null = ຍັງບໍ່ໂຫຼດ / ເທົ່າປັດຈຸບັນ */
  const [currencyId, setCurrencyId] = useState<number | null>(null);

  // ຄ່າປັດຈຸບັນຂອງພະນັກງານ → ຕັ້ງເປັນຄ່າເລີ່ມຕົ້ນ (ແກ້ໄຂ = ຄ່າໃໝ່ທີ່ສະເໜີໄວ້)
  useEffect(() => {
    const id = inputs.employee_id;
    if (!id) return setCurrent(null);
    let alive = true;
    getApi(`/movement/current/${btoa(String(id))}`)
      .then((res) => {
        if (!alive) return;
        const cur: MovementCurrent = res.data;
        setCurrent(cur);
        const changed = (field: MovementFieldKey) => !!data && data.employee_id === id && data.fields.split(',').includes(field);
        setCurrencyId(changed('currency') ? data!.to_currency_id : cur.currency?.currency_id ?? null);
        setInputs((prev: any) => ({
          ...prev,
          department_id: changed('department') ? data!.to_department_id : cur.data.department_id,
          position_id: changed('position') ? data!.to_position_id : cur.data.position_id,
          branch_id: (changed('branch') ? data!.to_branch_id : cur.data.branch_id) ?? 0,
          basic_salary: changed('salary') ? data!.to_salary : cur.data.basic_salary,
          employee_type_id: changed('employee_type') ? data!.to_employee_type_id : cur.data.employee_type_id,
          contract_end: fromApiDate(changed('contract_end') ? data!.to_contract_end : cur.data.contract_end),
        }));
      })
      .catch((error) => Notific.error(getErrorMessage(error)));
    return () => {
      alive = false;
    };
  }, [inputs.employee_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const model = createModel<any>({
    employee_id: requiredField(t('selectRequired'), 'number'),
    kind: requiredField(t('selectRequired'), 'number'),
  });

  const cur = current?.data;
  // ສະກຸນ: ປັດຈຸບັນ (api) → ທີ່ເລືອກ; ຄີ 0 = ກີບ
  const nowCurrency = current?.currency ?? null;
  const keyOf = (id: number | null) => (!id || id === kipId ? 0 : id);
  const newCurrency = currencyId && keyOf(currencyId) !== keyOf(nowCurrency?.currency_id ?? null) ? currencyOf(currencyId) : null;
  const nowFx = usePayMoney(nowCurrency);
  const fx = usePayMoney(newCurrency ?? nowCurrency);
  const nameOf = (list: { value: any; label: string }[], id: unknown) => list.find((o) => o.value === Number(id))?.label ?? '—';
  const branchOptions = useMemo(() => [{ value: 0, label: t('brHeadOffice') }, ...branches.filter((b) => Number(b.status) === 1).map((b) => ({ value: b._uuid, label: b.name }))], [branches, t]);
  const typeOptions = hrOptions.employee_type.map((o) => ({ value: o._uuid, label: o.name }));
  const deptOptions = departments.map((d) => ({ value: d._uuid, label: d.depart_name }));
  const posOptions = positions.map((p) => ({ value: p._uuid, label: p.position_name }));
  const fixed = (v: unknown) => (v ? moment(v as Date).format('YYYY-MM-DD') : null);

  /** ຊ່ອງທີ່ປ່ຽນ (ທຽບກັບຄ່າປັດຈຸບັນ) */
  const changed: Record<MovementFieldKey, boolean> = {
    department: !!cur && Number(inputs.department_id || 0) !== Number(cur.department_id || 0),
    position: !!cur && Number(inputs.position_id || 0) !== Number(cur.position_id || 0),
    branch: !!cur && features.branches && Number(inputs.branch_id || 0) !== Number(cur.branch_id || 0),
    // ປ່ຽນສະກຸນ = ເງິນເດືອນປ່ຽນສະເໝີ (ຕົວເລກເທົ່າເກົ່າກໍ່ເປັນສະກຸນໃໝ່)
    salary: !!cur && canSeeSalary && inputs.basic_salary !== null
      && (!!newCurrency || Math.round((Number(inputs.basic_salary) || 0) * 100) !== Math.round((Number(cur.basic_salary) || 0) * 100)),
    currency: !!cur && canSeeSalary && !!newCurrency,
    employee_type: !!cur && Number(inputs.employee_type_id || 0) !== Number(cur.employee_type_id || 0),
    contract_end: !!cur && fixed(inputs.contract_end) !== (cur.contract_end ?? null),
  };
  const changeCount = Object.values(changed).filter(Boolean).length;
  const effective = fixed(inputs.effective_date);
  const midMonth = !!effective && effective.slice(8) !== '01' && (changed.salary || changed.position) && !changed.currency;
  /** ປ່ຽນສະກຸນ → ວັນມີຜົນ = ມື້ທຳອິດຂອງຮອບຖັດໄປ (backend ຮັບແຕ່ມື້ທຳອິດຂອງຮອບ) */
  const pickCurrency = (id: number | null) => {
    setCurrencyId(id);
    const moving = !!id && keyOf(id) !== keyOf(nowCurrency?.currency_id ?? null);
    if (moving && current?.next_cycle_start) setInputs((prev: any) => ({ ...prev, effective_date: fromApiDate(current.next_cycle_start) }));
  };
  const blockedByOpen = !!current?.open && current.open._uuid !== data?._uuid;
  const hint = (field: MovementFieldKey, text: string) => (
    <small className={`mv-current${changed[field] ? ' is-changed' : ''}`}>
      {t('mvCurrent')}: {text}{changed[field] && <b> · {t('mvChanged')}</b>}
    </small>
  );

  const submit = async () => {
    if (!formRef.current?.check()) return;
    if (blockedByOpen) return Notific.warning(t('mvHasOpen'));
    const kind = kindOf(inputs.kind).value;
    if (!changeCount && ![5, 7].includes(kind)) return Notific.warning(t('mvNothingChanged'));
    const body = new FormData();
    body.append('employee_id', String(inputs.employee_id));
    body.append('kind', String(kind));
    body.append('effective_date', toApiDate(inputs.effective_date) ?? '');
    body.append('decision_no', String(inputs.decision_no ?? '').trim());
    body.append('reason', String(inputs.reason ?? '').trim());
    body.append('department_id', inputs.department_id ? String(inputs.department_id) : '');
    body.append('position_id', inputs.position_id ? String(inputs.position_id) : '');
    if (features.branches) body.append('branch_id', inputs.branch_id ? String(inputs.branch_id) : '');
    if (canSeeSalary && inputs.basic_salary !== null) body.append('basic_salary', String(Number(inputs.basic_salary) || 0));
    if (changed.currency && currencyId) {
      if (!(Number(inputs.basic_salary) > 0)) return Notific.warning(t('mvCurrencyNeedsSalary'));
      body.append('currency_id', String(currencyId));
    }
    body.append('employee_type_id', inputs.employee_type_id ? String(inputs.employee_type_id) : '');
    body.append('contract_end', fixed(inputs.contract_end) ?? '');
    if (file) body.append('files', file);
    if (data && removeFile && !file) body.append('remove_file', '1');
    try {
      setSaving(true);
      if (data) await putApi(`/movement/${btoa(String(data._uuid))}`, body);
      else await postApi('/movement/create', body);
      Notific.success('mvSubmitted');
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

  return (
    <SettingModal title={t(data ? 'mvEdit' : 'mvAdd')} hint={t('mvFormHint')} icon="fa-right-left" saving={saving}
      onClose={onClose} onSubmit={submit} className="is-steps mv-form" keyboard={false} wide
      submit={{ label: t(data ? 'save' : 'mvSubmit'), icon: 'fa-paper-plane', disabled: blockedByOpen }}
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <FormStep no={1} done={!!inputs.employee_id && !!inputs.kind && !!inputs.effective_date} title={t('mvWho')} hint={t('mvWhoHint')}>
          <div className="is-wide">
            <PickerField name="employee_id" label={t('hrEmployee')} data={employees} placeholder={t('select')} disabled={!!data || !!employeeId} cleanable={false} />
          </div>
          <PickerField name="kind" label={t('mvKind')} data={MOVEMENT_KINDS.map((k) => ({ ...k, label: t(k.label) }))} placeholder={t('select')}
            searchable={false} cleanable={false} renderOption={kindOption} renderValue={(_: unknown, item: any) => kindOption(item?.label, item)}
          />
          <InputField name="effective_date" label={t('mvEffectiveDate')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block cleanable={false} />
          {blockedByOpen && current?.open && (
            <p className="is-wide hr-note is-warn">
              <i className="fa-solid fa-triangle-exclamation" /> {t('mvHasOpen')} ({current.open.kind_name} · {moment(current.open.effective_date).format('DD/MM/YYYY')})
            </p>
          )}
        </FormStep>

        <FormStep no={2} done={changeCount > 0} title={t('mvWhat')} hint={t('mvWhatHint')}
          note={changeCount ? <><i className="fa-solid fa-pen" /> {changeCount} {t('mvFieldsChanged')}</> : undefined}
        >
          {!cur ? (
            <p className="is-wide hr-note"><i className="fa-solid fa-user" /> {t('mvPickEmployeeFirst')}</p>
          ) : (
            <>
              <div className={`mv-field${changed.department ? ' is-changed' : ''}`}>
                <PickerField name="department_id" label={t('hrDepartment')} data={deptOptions} required={false} cleanable={false} />
                {hint('department', nameOf(deptOptions, cur.department_id))}
              </div>
              <div className={`mv-field${changed.position ? ' is-changed' : ''}`}>
                <PickerField name="position_id" label={t('hrPosition')} data={posOptions} required={false} placeholder={t('select')} />
                {hint('position', nameOf(posOptions, cur.position_id))}
              </div>
              {features.branches && (
                <div className={`mv-field${changed.branch ? ' is-changed' : ''}`}>
                  <PickerField name="branch_id" label={t('hrBranch')} data={branchOptions} required={false} cleanable={false} />
                  {hint('branch', nameOf(branchOptions, cur.branch_id ?? 0))}
                </div>
              )}
              {canSeeSalary && (
                <>
                  <div className={`mv-field${changed.currency ? ' is-changed' : ''}`}>
                    <Form.Group controlId="mv-currency">
                      <Form.Label className="form-label">{t('hrPayCurrency')}</Form.Label>
                      <CurrencyPicker value={currencyId ?? kipId} cleanable={false} onChange={pickCurrency} />
                    </Form.Group>
                    {hint('currency', nowCurrency ? `${nowCurrency.code} · ${nowCurrency.name_la}` : '—')}
                  </div>
                  <div className={`mv-field${changed.salary ? ' is-changed' : ''}`}>
                    <InputField name="basic_salary" label={t('hrBasicSalary')} accepter={NumberInput} formatter={fx.formatter} controls={false}
                      prefix={fx.symbol} suffix={fx.cur.code} required={false} />
                    {hint('salary', nowFx.money(Number(cur.basic_salary) || 0))}
                  </div>
                </>
              )}
              <div className={`mv-field${changed.employee_type ? ' is-changed' : ''}`}>
                <PickerField name="employee_type_id" label={t('hrEmployeeType')} data={typeOptions} required={false} placeholder={t('select')} />
                {hint('employee_type', nameOf(typeOptions, cur.employee_type_id))}
              </div>
              <div className={`mv-field${changed.contract_end ? ' is-changed' : ''}`}>
                <InputField name="contract_end" label={t('hrContractEnd')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block required={false} />
                {hint('contract_end', cur.contract_end ? moment(cur.contract_end).format('DD/MM/YYYY') : t('mvNoEnd'))}
              </div>
              {changed.currency && newCurrency && (
                <p className="is-wide hr-note is-warn">
                  <i className="fa-solid fa-coins" />{' '}
                  {t('mvCurrencyNote')
                    .replace('{from}', nowCurrency?.code ?? KIP.code)
                    .replaceAll('{to}', newCurrency.code)
                    .replace('{date}', effective ? moment(effective).format('DD/MM/YYYY') : '—')
                    .replace('{salary}', Number(inputs.basic_salary) > 0 ? payMoney(inputs.basic_salary, newCurrency) : '—')}
                </p>
              )}
              {midMonth && (
                <p className="is-wide hr-note">
                  <i className="fa-solid fa-scale-balanced" /> {t('mvProrateNote').replace('{month}', moment(effective).format('MM/YYYY')).replace('{date}', moment(effective).format('DD/MM'))}
                </p>
              )}
            </>
          )}
        </FormStep>

        <FormStep no={3} done={!!String(inputs.decision_no).trim() || !!file} title={t('mvDocs')} hint={t('mvDocsHint')}>
          <InputField name="decision_no" label={t('mvDecisionNo')} required={false} icon={<i className="fa-solid fa-hashtag" />} placeholder="ເລກທີ … /ບລ" />
          <div className="rs-form-group">
            <label className="form-label">{t('mvFile')}</label>
            <AttachmentPicker
              file={file}
              existingName={removeFile ? null : data?.original_name}
              onOpenExisting={data?.has_file ? () => downloadWithAuth(`/movement/file/${btoa(String(data._uuid))}`, data.original_name ?? 'decision') : undefined}
              onPick={pickFile}
              onClear={() => {
                setFile(null);
                if (data?.has_file) setRemoveFile(true);
              }}
              accept={DOCUMENT_ACCEPT}
              hint={t('mvFileHint')}
            />
          </div>
          <div className="is-wide">
            <InputField name="reason" label={t('mvReason')} accepter={Textarea} rows={2} required={false} />
          </div>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default MovementForm;
