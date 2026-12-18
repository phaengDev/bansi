import { useRef, useState } from 'react';
import { CheckPicker, DatePicker, Form, Textarea } from 'rsuite';
import type { FormInstance } from 'rsuite';
import moment from 'moment';
import { postApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { useT } from '../../../context/LanguageContext';
import { useDepartments, useEmployees } from '../../../utils/selectOption';
import { ChoiceTiles, FormStep, SettingModal } from '../../account/setting/settingKit';
import { toApiDate } from '../../account/setting/settingApi';
import { employeeLabel } from '../hrKit';
import { kindOf, type Criterion, type Round } from './appraisalApi';

type Scope = 'all' | 'departments' | 'people';

/** ຊ່ວງທີ່ໃຊ້ເລື້ອຍ — ຕັ້ງວັນທີ ແລະ ຊື່ຮອບໃຫ້ */
const PRESETS: { key: string; label: string; range: () => [moment.Moment, moment.Moment] }[] = [
  { key: 'month', label: 'aprPresetLastMonth', range: () => [moment().subtract(1, 'month').startOf('month'), moment().subtract(1, 'month').endOf('month')] },
  { key: 'quarter', label: 'aprPresetLastQuarter', range: () => [moment().subtract(1, 'quarter').startOf('quarter'), moment().subtract(1, 'quarter').endOf('quarter')] },
  { key: 'half', label: 'aprPresetHalf', range: () => (moment().month() < 6
    ? [moment().subtract(1, 'year').month(6).startOf('month'), moment().subtract(1, 'year').endOf('year')]
    : [moment().startOf('year'), moment().month(5).endOf('month')]) },
  { key: 'year', label: 'aprPresetYear', range: () => [moment().startOf('year'), moment().endOf('year')] },
];

/**
 * ເປີດຮອບປະເມີນ (3 ຂັ້ນ) — 1 ຊື່ + ຊ່ວງວັນທີ + ກຳນົດສົ່ງ, 2 ຄົນທີ່ຈະປະເມີນ (ທຸກຄົນ / ພະແນກ / ເລືອກຄົນ),
 * 3 ເກນຂອງບໍລິສັດ (ສຳເນົາເຂົ້າຮອບ — ແກ້ເກນພາຍຫຼັງ ບໍ່ກະທົບຮອບນີ້). ຫົວໜ້າສາຍງານຂອງແຕ່ລະຄົນໄດ້ແຈ້ງເຕືອນ
 */
const RoundForm = ({ criteria, onClose, onSaved, onEditCriteria }: {
  criteria: Criterion[];
  onClose: () => void;
  onSaved: (round: Round) => void;
  onEditCriteria: () => void;
}) => {
  const t = useT();
  const formRef = useRef<FormInstance>(null);
  const departments = useDepartments();
  const employees = useEmployees();
  const [saving, setSaving] = useState(false);
  const [scope, setScope] = useState<Scope>('all');
  const [departmentIds, setDepartmentIds] = useState<number[]>([]);
  const [employeeIds, setEmployeeIds] = useState<number[]>([]);
  const [inputs, setInputs] = useState<any>(() => {
    const [start, end] = PRESETS[1].range();
    return { name: '', start_date: start.toDate(), end_date: end.toDate(), due_date: null, note: '' };
  });
  const [preset, setPreset] = useState<string | null>(null);
  const people = employees.map((e) => ({ value: e._uuid, label: e.label, employee: e }));

  const applyPreset = (key: string) => {
    const p = PRESETS.find((x) => x.key === key)!;
    const [start, end] = p.range();
    const name = key === 'month' ? `${t('aprRoundWord')} ${start.format('MM/YYYY')}`
      : key === 'quarter' ? `${t('aprRoundWord')} Q${start.quarter()}/${start.year()}`
        : key === 'half' ? `${t('aprRoundWord')} ${t(start.month() === 0 ? 'aprHalf1' : 'aprHalf2')} ${start.year()}`
          : `${t('aprRoundWord')} ${t('aprYearWord')} ${start.year()}`;
    setPreset(key);
    setInputs((prev: any) => ({ ...prev, start_date: start.toDate(), end_date: end.toDate(), name: prev.name && !preset ? prev.name : name }));
  };

  const model = createModel<any>({
    name: requiredField(t('inputRequired')),
    start_date: requiredField(t('selectRequired'), 'date'),
    end_date: requiredField(t('selectRequired'), 'date'),
  });

  const active = criteria.filter((c) => Number(c.status) === 1);
  const weight = active.reduce((s, c) => s + Number(c.weight), 0);
  const peopleCount = scope === 'all' ? employees.length
    : scope === 'people' ? employeeIds.length
      : employees.filter((e) => !!e.department && departmentIds.includes(e.department._uuid)).length;

  const submit = async () => {
    if (!formRef.current?.check()) return;
    const start = toApiDate(inputs.start_date);
    const end = toApiDate(inputs.end_date);
    if (!start || !end || start > end) return Notific.warning(t('aprBadRange'));
    if (weight !== 100) return Notific.warning(t('aprWeightNot100'));
    if (scope === 'departments' && !departmentIds.length) return Notific.warning(t('aprPickDepartments'));
    if (scope === 'people' && !employeeIds.length) return Notific.warning(t('aprPickPeople'));
    try {
      setSaving(true);
      const res = await postApi('/appraisal/round', {
        name: String(inputs.name).trim(),
        start_date: start,
        end_date: end,
        due_date: toApiDate(inputs.due_date),
        note: String(inputs.note ?? '').trim(),
        department_ids: scope === 'departments' ? departmentIds : [],
        employee_ids: scope === 'people' ? employeeIds : [],
      });
      Notific.success(res.data.message ?? 'saveSuccessDone');
      onSaved(res.data.data);
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingModal title={t('aprNewRound')} hint={t('aprNewRoundHint')} icon="fa-ranking-star" saving={saving}
      onClose={onClose} onSubmit={submit} className="is-steps apr-round-form" keyboard={false} wide
      submit={{ label: t('aprOpenRound'), icon: 'fa-flag-checkered', disabled: weight !== 100 }}
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={(v) => { setInputs(v); }}>
        <FormStep no={1} done={!!String(inputs.name).trim() && !!inputs.start_date && !!inputs.end_date} title={t('aprStepRound')} hint={t('aprStepRoundHint')}>
          <div className="is-wide apr-presets">
            {PRESETS.map((p) => (
              <button key={p.key} type="button" className={`apr-preset${preset === p.key ? ' is-on' : ''}`} onClick={() => applyPreset(p.key)}>
                <i className="fa-regular fa-calendar" /> {t(p.label)}
              </button>
            ))}
          </div>
          <div className="is-wide">
            <InputField name="name" label={t('aprRoundName')} placeholder={t('aprRoundNamePlaceholder')} {...({ maxLength: 120 } as object)} />
          </div>
          <InputField name="start_date" label={t('aprStart')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block cleanable={false} onChange={() => setPreset(null)} />
          <InputField name="end_date" label={t('aprEnd')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block cleanable={false} onChange={() => setPreset(null)} />
          <InputField name="due_date" label={t('aprDueDate')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block required={false} />
          <div className="is-wide">
            <InputField name="note" label={t('aprRoundNote')} accepter={Textarea} rows={2} required={false} {...({ maxLength: 500 } as object)} />
          </div>
        </FormStep>

        <FormStep no={2} done={scope === 'all' || (scope === 'departments' ? !!departmentIds.length : !!employeeIds.length)}
          title={t('aprStepPeople')} hint={t('aprStepPeopleHint')}
          note={<><i className="fa-solid fa-users" /> {peopleCount} {t('aprPeople')}</>}
        >
          <ChoiceTiles className="is-wide" label={t('aprScope')} value={scope} onChange={setScope} options={[
            { value: 'all', label: t('aprScopeAll'), icon: 'fa-users', hint: t('aprScopeAllHint') },
            { value: 'departments', label: t('aprScopeDepartments'), icon: 'fa-sitemap', hint: t('aprScopeDepartmentsHint') },
            { value: 'people', label: t('aprScopePeople'), icon: 'fa-user-check', hint: t('aprScopePeopleHint') },
          ]} />
          {scope === 'departments' && (
            <div className="is-wide rs-form-group">
              <label className="form-label">{t('aprScopeDepartments')}<span className="text-danger">*</span></label>
              <CheckPicker block data={departments} value={departmentIds} onChange={setDepartmentIds} placeholder={t('select')} countable placement="autoVerticalStart" />
            </div>
          )}
          {scope === 'people' && (
            <div className="is-wide rs-form-group">
              <label className="form-label">{t('aprScopePeople')}<span className="text-danger">*</span></label>
              <CheckPicker block data={people} value={employeeIds} onChange={setEmployeeIds} placeholder={t('select')}
                renderOption={employeeLabel} countable placement="autoVerticalStart"
              />
            </div>
          )}
          <p className="is-wide hr-note"><i className="fa-solid fa-sitemap" /> {t('aprReviewerNote')}</p>
        </FormStep>

        <FormStep no={3} done={weight === 100} title={t('aprStepCriteria')} hint={t('aprStepCriteriaHint')}
          note={<button type="button" className="acc-rp-btn" onClick={onEditCriteria}><i className="fa-solid fa-sliders" /> {t('aprEditCriteria')}</button>}
        >
          <ul className="is-wide apr-criteria-preview">
            {active.map((c) => (
              <li key={c._uuid}>
                <i className={`fa-solid ${kindOf(c.kind).icon}`} />
                <span>
                  <b>{c.name}</b>
                  <small>{t(kindOf(c.kind).label)}</small>
                </span>
                <em>{c.weight}%</em>
              </li>
            ))}
            <li className={`is-total${weight === 100 ? '' : ' is-bad'}`}>
              <span><b>{t('aprTotalWeight')}</b></span>
              <em>{weight}%</em>
            </li>
          </ul>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default RoundForm;
