import { useRef, useState } from 'react';
import { CheckPicker, DatePicker, Form, NumberInput, Textarea } from 'rsuite';
import type { FormInstance } from 'rsuite';
import moment from 'moment';
import { postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { useT } from '../../../context/LanguageContext';
import { useDepartments, useEmployees } from '../../../utils/selectOption';
import { ChoiceTiles, FormStep, SettingModal } from '../../account/setting/settingKit';
import { toApiDate } from '../../account/setting/settingApi';
import { employeeLabel } from '../hrKit';
import { useBranchChoices } from '../branch/branchKit';
import { useHrFeatures } from '../../account/accountSettings';
import { fitTo100, kindOf, startedCount, type Criterion, type Round } from './appraisalApi';
import { WeightBar } from './appraisalKit';

type Scope = 'all' | 'branches' | 'departments' | 'people';
/** ເກນໃນຮອບນີ້: ໃຊ້ບໍ ແລະ % ສະເພາະຮອບ */
type Pick = { on: boolean; weight: number };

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
 * ເປີດຮອບປະເມີນ (3 ຂັ້ນ) — 1 ຊື່ + ຊ່ວງວັນທີ + ກຳນົດສົ່ງ, 2 ຄົນທີ່ຈະປະເມີນ (ທຸກຄົນ / ສາຂາ / ພະແນກ / ເລືອກຄົນ),
 * 3 ເກນ: ໝາຍເອົາເກນທີ່ໃຊ້ ແລະ ປ່ຽນ % ສະເພາະຮອບນີ້ (ລວມ 100 %) — ເກນຂອງບໍລິສັດບໍ່ປ່ຽນ; ຮອບເກັບສຳເນົາໄວ້. ຫົວໜ້າສາຍງານຂອງແຕ່ລະຄົນໄດ້ແຈ້ງເຕືອນ.
 * ສົ່ງ round = ແກ້ໄຂຮອບນັ້ນ: ຂັ້ນ 1 ແລະ ເກນ (ຄົນ ແກ້ຢູ່ໜ້າຮອບ: ເພີ່ມຄົນ / ບໍ່ປະເມີນ). ໃຫ້ຄະແນນແລ້ວ = ລັອກຊ່ວງວັນທີ ແລະ ເກນ
 */
const RoundForm = ({ round, criteria, onClose, onSaved, onEditCriteria }: {
  round?: Round;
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
  const started = round ? startedCount(round) : 0;
  const locked = started > 0;
  const [scope, setScope] = useState<Scope>('all');
  const [departmentIds, setDepartmentIds] = useState<number[]>([]);
  const [employeeIds, setEmployeeIds] = useState<number[]>([]);
  const { branches: branchesOn } = useHrFeatures();
  const branches = useBranchChoices();
  const byBranch = branchesOn && branches.length > 1;
  const [branchIds, setBranchIds] = useState<number[]>([]);
  const inBranches = employees.filter((e) => branchIds.includes(Number(e.branch_id) || 0));
  const [inputs, setInputs] = useState<any>(() => {
    if (round) {
      const date = (value: string | null) => (value ? moment(value).toDate() : null);
      return { name: round.name, start_date: date(round.start_date), end_date: date(round.end_date), due_date: date(round.due_date), note: round.note ?? '' };
    }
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

  // ກົດ "ແກ້ເກນ" (criteria ໃໝ່) = ເລີ່ມໃໝ່ຕາມເກນຂອງບໍລິສັດ (ແກ້ໄຂຮອບ = ຕາມເກນທີ່ຮອບໃຊ້ຢູ່)
  const [picked, setPicked] = useState<{ of: Criterion[]; map: Record<number, Pick> }>({ of: criteria, map: {} });
  const picks = picked.of === criteria ? picked.map : {};
  const active = criteria.filter((c) => Number(c.status) === 1);
  /** ເກນທີ່ຮອບນີ້ໃຊ້ຢູ່ (% ເປັນ 0 = ບໍ່ໄດ້ໃຊ້) */
  const inRound = (round?.criteria ?? []).filter((c) => c.weight > 0);
  // ເກນທີ່ຮອບໃຊ້ຢູ່ ແຕ່ບໍລິສັດປິດ / ລຶບໄປແລ້ວ — ຍັງສະແດງໃຫ້ເລືອກ (base 0)
  const roundOnly = inRound.filter((c) => !active.some((a) => a._uuid === c.id))
    .map((c, i): Criterion => ({ _uuid: c.id, name: c.name, description: c.description, kind: c.kind, weight: 0, sort: active.length + i, status: 1 }));
  const rows = [...active, ...roundOnly].map((c) => {
    const base = Number(c.weight) || 0;
    const kept = inRound.find((x) => x.id === c._uuid);
    return {
      ...c, base,
      on: picks[c._uuid]?.on ?? (round ? !!kept : base > 0),
      weight: picks[c._uuid]?.weight ?? kept?.weight ?? base,
    };
  });
  const used = rows.filter((r) => r.on);
  const weight = used.reduce((s, r) => s + r.weight, 0);
  const criteriaOk = !!used.length && weight === 100 && used.every((r) => r.weight >= 1);
  const changed = rows.some((r) => r.on !== r.base > 0 || r.weight !== r.base);
  /** ແກ້ໄຂຮອບ: ເກນ ຫຼື % ຕ່າງຈາກທີ່ຮອບໃຊ້ຢູ່ */
  const criteriaChanged = !!round && (used.length !== inRound.length
    || used.some((r) => inRound.find((c) => c.id === r._uuid)?.weight !== r.weight));
  const resetToCompany = () => setPicked({ of: criteria, map: Object.fromEntries(rows.map((r) => [r._uuid, { on: r.base > 0, weight: r.base }])) });
  const setPick = (id: number, patch: Partial<Pick>) => {
    const row = rows.find((r) => r._uuid === id)!;
    setPicked({ of: criteria, map: { ...picks, [id]: { on: row.on, weight: row.weight, ...patch } } });
  };
  const toggle = (id: number) => {
    const row = rows.find((r) => r._uuid === id)!;
    // ເປີດເກນທີ່ % ເປັນ 0 = ເລີ່ມທີ່ 10 %
    setPick(id, { on: !row.on, ...(!row.on && row.weight < 1 ? { weight: 10 } : {}) });
  };
  const fit = () => {
    const next = fitTo100(used.map((r) => r.weight));
    setPicked({ of: criteria, map: { ...picks, ...Object.fromEntries(used.map((r, i) => [r._uuid, { on: true, weight: next[i] }])) } });
  };
  const peopleCount = scope === 'all' ? employees.length
    : scope === 'people' ? employeeIds.length
      : scope === 'branches' ? inBranches.length
        : employees.filter((e) => !!e.department && departmentIds.includes(e.department._uuid)).length;

  const save = async (request: () => Promise<{ data: { message?: string; data: Round } }>) => {
    try {
      setSaving(true);
      const res = await request();
      Notific.success(res.data.message ?? 'saveSuccessDone');
      onSaved(res.data.data);
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  const submit = async () => {
    if (!formRef.current?.check()) return;
    const start = toApiDate(inputs.start_date);
    const end = toApiDate(inputs.end_date);
    if (!start || !end || start > end) return Notific.warning(t('aprBadRange'));
    if (!locked) {
      if (!used.length) return Notific.warning(t('aprPickCriteria'));
      if (used.some((r) => r.weight < 1)) return Notific.warning(t('aprWeightMin1'));
      if (weight !== 100) return Notific.warning(t('aprWeightNot100'));
    }
    const info = { name: String(inputs.name).trim(), due_date: toApiDate(inputs.due_date), note: String(inputs.note ?? '').trim() };
    const picksOut = used.map((r) => ({ id: r._uuid, weight: r.weight }));
    if (round) {
      return save(() => putApi(`/appraisal/round/${btoa(String(round._uuid))}`, {
        ...info,
        ...(locked ? {} : { start_date: start, end_date: end }),
        // ບໍ່ໄດ້ປ່ຽນເກນ = ບໍ່ສົ່ງ (ຮອບໃຊ້ສຳເນົາເກົ່າຕໍ່ ແລະ ບົດວິເຄາະ AI ບໍ່ຖືກລຶບ)
        ...(!locked && criteriaChanged ? { criteria: picksOut } : {}),
      }));
    }
    if (scope === 'departments' && !departmentIds.length) return Notific.warning(t('aprPickDepartments'));
    if (scope === 'people' && !employeeIds.length) return Notific.warning(t('aprPickPeople'));
    if (scope === 'branches' && !inBranches.length) return Notific.warning(t(branchIds.length ? 'aprBranchNobody' : 'aprPickBranches'));
    return save(() => postApi('/appraisal/round', {
      ...info,
      start_date: start,
      end_date: end,
      department_ids: scope === 'departments' ? departmentIds : [],
      employee_ids: scope === 'people' ? employeeIds : scope === 'branches' ? inBranches.map((e) => e._uuid) : [],
      criteria: picksOut,
    }));
  };

  return (
    <SettingModal title={t(round ? 'aprEditRound' : 'aprNewRound')} hint={round ? round.name : t('aprNewRoundHint')} icon="fa-ranking-star" saving={saving}
      onClose={onClose} onSubmit={submit} className="is-steps apr-round-form" keyboard={false} wide
      submit={round ? { label: t('save'), disabled: !locked && !criteriaOk } : { label: t('aprOpenRound'), icon: 'fa-flag-checkered', disabled: !criteriaOk }}
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={(v) => { setInputs(v); }}>
        <FormStep no={1} done={!!String(inputs.name).trim() && !!inputs.start_date && !!inputs.end_date} title={t('aprStepRound')} hint={t('aprStepRoundHint')}>
          {locked ? (
            <p className="is-wide hr-note"><i className="fa-solid fa-lock" /> {t('aprRoundLocked').replace('{n}', String(started))}</p>
          ) : (
            <div className="is-wide apr-presets">
              {PRESETS.map((p) => (
                <button key={p.key} type="button" className={`apr-preset${preset === p.key ? ' is-on' : ''}`} onClick={() => applyPreset(p.key)}>
                  <i className="fa-regular fa-calendar" /> {t(p.label)}
                </button>
              ))}
            </div>
          )}
          <div className="is-wide">
            <InputField name="name" label={t('aprRoundName')} placeholder={t('aprRoundNamePlaceholder')} {...({ maxLength: 120 } as object)} />
          </div>
          <div className="is-wide acc-book-trio">
            <InputField name="start_date" label={t('aprStart')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block cleanable={false} disabled={locked} onChange={() => setPreset(null)} />
            <InputField name="end_date" label={t('aprEnd')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block cleanable={false} disabled={locked} onChange={() => setPreset(null)} />
            <InputField name="due_date" label={t('aprDueDate')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block required={false} />
          </div>
          <div className="is-wide">
            <InputField name="note" label={t('aprRoundNote')} accepter={Textarea} rows={2} required={false} {...({ maxLength: 500 } as object)} />
          </div>
          {round && !locked && <p className="is-wide hr-note"><i className="fa-solid fa-users" /> {t('aprEditPeopleNote')}</p>}
          {round && !locked && round.counts.analyzed > 0 && (
            <p className="is-wide hr-note"><i className="fa-solid fa-wand-magic-sparkles" /> {t('aprEditAiNote').replace('{n}', String(round.counts.analyzed))}</p>
          )}
        </FormStep>

        {!round && (
          <FormStep no={2} done={scope === 'all' || peopleCount > 0}
            title={t('aprStepPeople')} hint={t('aprStepPeopleHint')}
            note={<><i className="fa-solid fa-users" /> {peopleCount} {t('aprPeople')}</>}
          >
            <ChoiceTiles className="is-wide" label={t('aprScope')} value={scope} onChange={setScope} options={[
              { value: 'all', label: t('aprScopeAll'), icon: 'fa-users', hint: t('aprScopeAllHint') },
              ...(byBranch ? [{ value: 'branches' as const, label: t('aprScopeBranches'), icon: 'fa-code-branch', hint: t('aprScopeBranchesHint') }] : []),
              { value: 'departments', label: t('aprScopeDepartments'), icon: 'fa-sitemap', hint: t('aprScopeDepartmentsHint') },
              { value: 'people', label: t('aprScopePeople'), icon: 'fa-user-check', hint: t('aprScopePeopleHint') },
            ]} />
            {scope === 'branches' && (
              <div className="is-wide rs-form-group">
                <label className="form-label">{t('aprScopeBranches')}<span className="text-danger">*</span></label>
                <CheckPicker block data={branches} value={branchIds} onChange={setBranchIds} placeholder={t('select')} countable placement="autoVerticalStart" />
              </div>
            )}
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
        )}

        {!locked && (
          <FormStep no={round ? 2 : 3} done={criteriaOk} title={t('aprStepCriteria')} hint={t('aprStepCriteriaHint')}
            note={<button type="button" className="acc-rp-btn" onClick={onEditCriteria}><i className="fa-solid fa-sliders" /> {t('aprEditCriteria')}</button>}
          >
            <ul className="is-wide apr-pick-list">
              {rows.map((r) => (
                <li key={r._uuid} className={`apr-pick${r.on ? '' : ' is-off'}`}>
                  <button type="button" role="checkbox" aria-checked={r.on} className="apr-pick-main" onClick={() => toggle(r._uuid)}>
                    <span className="apr-pick-box"><i className="fa-solid fa-check" /></span>
                    <i className={`fa-solid ${kindOf(r.kind).icon}`} />
                    <span>
                      <b>{r.name}</b>
                      <small>{t(kindOf(r.kind).label)}</small>
                    </span>
                  </button>
                  {r.on ? (
                    <span className="apr-pick-weight">
                      <NumberInput className="apr-weight" value={r.weight} min={1} max={100} postfix="%" size="sm" aria-label={`${r.name} %`}
                        onChange={(v) => setPick(r._uuid, { weight: Math.max(0, Math.min(100, Math.round(Number(v) || 0))) })}
                      />
                      {r.weight !== r.base && <small>{t('aprCompanyWeight')} {r.base}%</small>}
                    </span>
                  ) : <span className="apr-pick-off">{t('aprNotInRound')}</span>}
                </li>
              ))}
            </ul>
            <div className="is-wide">
              <WeightBar parts={rows.map((r) => ({ key: r._uuid, name: r.name, weight: r.on ? r.weight : 0 }))}
                note={t('aprCriteriaUsed').replace('{n}', String(used.length)).replace('{m}', String(rows.length))}
              >
                {weight !== 100 && !!used.length && (
                  <button type="button" className="acc-rp-btn" onClick={fit}><i className="fa-solid fa-scale-balanced" /> {t('aprFit100')}</button>
                )}
                {changed && (
                  <button type="button" className="acc-rp-btn" onClick={resetToCompany}><i className="fa-solid fa-rotate-left" /> {t('aprUseCompany')}</button>
                )}
              </WeightBar>
            </div>
          </FormStep>
        )}
      </Form>
    </SettingModal>
  );
};

export default RoundForm;
