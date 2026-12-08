import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { postApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { DepartmentFilter, SearchBox } from '../../account/setting/settingKit';
import { openWindowPage } from '../../account/windowMemory';
import { fullName } from '../hrApi';
import { HrAvatar } from '../hrKit';
import { BranchFilter, type BranchFilterValue } from '../branch/branchKit';
import { toPeriod, usePostData } from './attendanceApi';
import { MonthStepper } from './attendanceKit';
import { ShiftChip, shiftTimeText, type RosterBrush, type RosterData } from './shiftKit';
import RosterPatternModal from './RosterPatternModal';
import { cellPlan, countWeek, monthView, rosterRange, weeksOf, type WeekCount } from './rosterCount';

type Row = RosterData['data'][number];
const keyOf = (employeeId: number, date: string) => `${employeeId}|${date}`;

/**
 * ຕາຕະລາງໝູນກະ (ບໍລິສັດທີ່ເປີດໃຊ້ກະ) — ຕາລາງ ພະນັກງານ × ວັນຂອງເດືອນ: ສີ = ກະ (ທຶບ = ຈັດໃນຕາຕະລາງ, ຂອບ = ກະປະຈຳ),
 * ☕ = ມື້ພັກ, · = ເວລາປົກກະຕິ. ເລືອກ "ແປງ" (ກະ / ມື້ພັກ / ຕາມປົກກະຕິ) ແລ້ວກົດຕາລາງເພື່ອທາສີ, ຫຼື "ຈັດໝູນ" ໃສ່ຮູບແບບ
 * ຊ້ຳໆ (A A B B ພັກ ພັກ) ໃຫ້ຫຼາຍຄົນພ້ອມກັນ — ກົດບັນທຶກເທື່ອດຽວ. ເດືອນທີ່ຈ່າຍເງິນເດືອນແລ້ວ ແກ້ບໍ່ໄດ້.
 * ຕົວນັບ (ນັບລວມການປ່ຽນທີ່ຍັງບໍ່ບັນທຶກ): ຖັນ ☕ ຫຼັງວັນອາທິດ = ມື້ພັກຂອງຄົນນັ້ນໃນອາທິດ (ຈັນ–ອາທິດ, ອາທິດທີ່ຂ້າມເດືອນນັບຄົບ)
 * ທຽບກັບເປົ້າໝາຍຂອງກະພັກໝູນ; ແຖວລຸ່ມ = ຈຳນວນຄົນແຕ່ລະກະ ແລະ ຄົນພັກ ຂອງແຕ່ລະມື້
 */
const RosterPage = () => {
  const t = useT();
  const [period, setPeriod] = useState(toPeriod(new Date()));
  const [branch, setBranch] = useState<BranchFilterValue>(null);
  const [department, setDepartment] = useState<number | null>(null);
  const [keyword, setKeyword] = useState('');
  const [brush, setBrush] = useState<RosterBrush | null>(null);
  /** ການປ່ຽນທີ່ຍັງບໍ່ບັນທຶກ: "employee|date" → ຄ່າ */
  const [pending, setPending] = useState<Map<string, RosterBrush>>(new Map());
  const [saving, setSaving] = useState(false);
  const [patternOpen, setPatternOpen] = useState(false);
  const body = useMemo(() => ({ ...rosterRange(period), ...(branch === null ? {} : { branch_id: branch }) }), [period, branch]);
  const { data: full, loading, reload } = usePostData<RosterData>('/shift/roster', body);
  // ເດືອນຂອງຂໍ້ມູນທີ່ໄດ້ມາ (ວັນອາທິດຂອງອາທິດທຳອິດຢູ່ໃນເດືອນສະເໝີ) — ລະຫວ່າງໂຫຼດເດືອນໃໝ່ ຍັງສະແດງເດືອນເກົ່າໄດ້
  const shownPeriod = full?.days[6]?.date.slice(0, 7) ?? period;
  const view = useMemo(() => (full ? monthView(full, shownPeriod) : null), [full, shownPeriod]);
  const data = view?.data;
  const weeks = useMemo(() => (full ? weeksOf(full, shownPeriod) : []), [full, shownPeriod]);
  const fullRows = useMemo(() => new Map((full?.data ?? []).map((r) => [r.employee._uuid, r])), [full]);

  const shifts = useMemo(() => new Map((data?.shifts ?? []).map((s) => [s._uuid, s])), [data]);
  const activeShifts = (data?.shifts ?? []).filter((s) => Number(s.status) === 1);
  const rows = data?.data ?? [];
  const departments = [...new Map(rows.filter((r) => r.employee.department).map((r) => [r.employee.department!._uuid, r.employee.department!])).values()];
  const q = keyword.trim().toLowerCase();
  const shown = rows.filter((r) =>
    (!department || r.employee.department?._uuid === department)
    && (!q || `${r.employee.emp_code} ${fullName(r.employee)}`.toLowerCase().includes(q)));
  const today = moment().format('YYYY-MM-DD');
  const dirty = pending.size > 0;

  /** ມື້ພັກຂອງຄົນໃນແຕ່ລະອາທິດ (ລວມການປ່ຽນທີ່ຍັງບໍ່ບັນທຶກ) — ເປົ້າໝາຍ = ກະພັກໝູນຂອງກະປະຈຳ */
  const weekCounts = useMemo(() => {
    const result = new Map<number, WeekCount[]>();
    if (!full) return result;
    for (const r of shown) {
      const row = fullRows.get(r.employee._uuid);
      if (!row) continue;
      const target = (r.employee.shift_id && shifts.get(r.employee.shift_id)?.weekly_off) || null;
      const changeOf = (date: string) => pending.get(keyOf(r.employee._uuid, date));
      result.set(r.employee._uuid, weeks.map((w) => countWeek(full, row, w.indexes, target, changeOf)));
    }
    return result;
  }, [full, fullRows, shown, shifts, pending, weeks]);
  const hasTargets = [...weekCounts.values()].some((list) => list.some((c) => c.target !== null));

  /** ແຖວລຸ່ມ: ຈຳນວນຄົນແຕ່ລະກະ (key = ລະຫັດກະ, 0 = ເວລາປົກກະຕິ) ແລະ ຄົນພັກ ຂອງແຕ່ລະມື້ */
  const daily = useMemo(() => {
    if (!data) return [];
    return data.days.map((d, i) => {
      const work = new Map<number, number>();
      let off = 0;
      for (const r of shown) {
        const plan = cellPlan(d, r, i, pending.get(keyOf(r.employee._uuid, d.date)));
        if (plan.kind === 'off') off++;
        if (plan.kind === 'work') work.set(plan.shiftId ?? 0, (work.get(plan.shiftId ?? 0) ?? 0) + 1);
      }
      return { work, off };
    });
  }, [data, shown, pending]);
  const footShifts = [
    ...(data?.shifts ?? []).filter((s) => daily.some((d) => d.work.get(s._uuid))),
    ...(daily.some((d) => d.work.get(0)) ? [null] : []),
  ];
  const weekAfter = new Map(weeks.map((w, k) => [w.lastInMonth, k]));
  const problemsIn = (k: number) =>
    [...weekCounts.values()].filter((list) => list[k]?.status === 'short' || list[k]?.status === 'over').length;
  const weekRange = (k: number) => `${moment(weeks[k].first).format('D/M')}–${moment(weeks[k].last).format('D/M')}`;
  const weekTitle = (k: number, c: WeekCount) => {
    const lines = [`${weekRange(k)} · ${t('shWeekOffCount').replace('{n}', String(c.off))}`];
    if (c.status === 'ok') lines.push(t('shWeekOk'));
    if (c.status === 'short') lines.push(t('shWeekShort').replace('{n}', String(c.target! - c.off)));
    if (c.status === 'over') lines.push(t('shWeekOver').replace('{n}', String(c.off - c.target!)));
    if (c.status === 'partial') lines.push(t('shWeekPartial'));
    if (c.holidays) lines.push(t('shWeekHolidays').replace('{n}', String(c.holidays)));
    return lines.join('\n');
  };

  /** ປ່ຽນເດືອນ / ສາຂາ ທີ່ຍັງມີການປ່ຽນບໍ່ບັນທຶກ = ຖາມກ່ອນ */
  const guard = (go: () => void) => {
    if (!dirty) return go();
    Notific.confirm(t('shRosterDiscardConfirm'), () => {
      setPending(new Map());
      go();
    });
  };

  const paint = (row: Row, i: number) => {
    if (!data || brush === null) return;
    const date = data.days[i].date;
    if (data.days[i].locked || !row.employed[i]) return;
    const key = keyOf(row.employee._uuid, date);
    setPending((prev) => {
      const next = new Map(prev);
      // ທາສີຊ້ຳດ້ວຍແປງດຽວກັນ = ຍົກເລີກການປ່ຽນຂອງຕາລາງນັ້ນ
      if (next.get(key) === brush) next.delete(key);
      else next.set(key, brush);
      return next;
    });
  };

  const applyPattern = (items: Map<string, RosterBrush>) => {
    setPending((prev) => new Map([...prev, ...items]));
    setPatternOpen(false);
  };

  const save = async () => {
    if (!dirty) return;
    const items = [...pending.entries()].map(([key, value]) => {
      const [employeeId, date] = key.split('|');
      return { employee_id: Number(employeeId), work_date: date, shift_id: value === 'off' ? null : value };
    });
    try {
      setSaving(true);
      await postApi('/shift/roster/save', { items });
      Notific.success('saveSuccessDone');
      setPending(new Map());
      reload();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  /** ຕາລາງ 1 ອັນ — ຄ່າທີ່ຍັງບໍ່ບັນທຶກ ສະແດງແທນຄ່າຈາກ server */
  const cell = (row: Row, i: number) => {
    const change = pending.get(keyOf(row.employee._uuid, data!.days[i].date));
    if (change === 'default') return <span className="sh-cell-reset" title={t('shBrushDefault')}><i className="fa-solid fa-rotate-left" /></span>;
    if (change === 'off') return <i className="fa-solid fa-mug-hot sh-cell-off" />;
    if (typeof change === 'number') {
      const s = shifts.get(change);
      return s ? <ShiftChip shift={s} /> : null;
    }
    if (!row.employed[i]) return null;
    const shift = row.shift_ids[i] ? shifts.get(row.shift_ids[i]!) : undefined;
    if (shift) return <ShiftChip shift={shift} solid={row.rostered[i]} title={`${shift.name} ${shiftTimeText(shift)}`} />;
    return row.workdays[i] ? <span className="sh-cell-normal">·</span> : <i className={`fa-solid fa-mug-hot sh-cell-off${row.rostered[i] ? ' is-rostered' : ''}`} />;
  };

  const brushes: { value: RosterBrush; node: ReactNode; label: string }[] = [
    ...activeShifts.map((s) => ({ value: s._uuid as RosterBrush, node: <ShiftChip shift={s} />, label: `${s.name} ${shiftTimeText(s)}` })),
    { value: 'off', node: <i className="fa-solid fa-mug-hot" />, label: t('shBrushOff') },
    { value: 'default', node: <i className="fa-solid fa-rotate-left" />, label: t('shBrushDefault') },
  ];

  return (
    <div className="acc-rp att-page sh-roster">
      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          <MonthStepper future period={period} onChange={(p) => guard(() => setPeriod(p))} />
          <BranchFilter value={branch} onChange={(b) => guard(() => setBranch(b))} />
          <DepartmentFilter departments={departments} value={department} onChange={setDepartment} width={220} />
          <SearchBox value={keyword} onChange={setKeyword} placeholder={t('search')} />
          <div className="acc-rp-actions">
            <button type="button" className="acc-rp-btn" onClick={() => guard(reload)} disabled={loading}><i className="fa-solid fa-rotate-right" /></button>
            <button type="button" className="acc-rp-btn" disabled={!canEdit || !activeShifts.length || !shown.length} onClick={() => setPatternOpen(true)}>
              <i className="fa-solid fa-repeat" /> {t('shPattern')}
            </button>
          </div>
        </div>
      </div>

      {data && !activeShifts.length && (
        <p className="acc-bg-note is-warn">
          <i className="fa-solid fa-circle-info" /> {t('shNoShifts')}{' '}
          <button type="button" className="acc-rp-btn sh-inline-btn" onClick={() => openWindowPage('hr', 'shifts')}>{t('shAdd')}</button>
        </p>
      )}

      {canEdit && activeShifts.length > 0 && (
        <div className="sh-brushbar">
          <span className="sh-brushbar-label"><i className="fa-solid fa-paintbrush" /> {t('shBrush')}</span>
          <div className="sh-brushes" role="radiogroup" aria-label={t('shBrush')}>
            {brushes.map((b) => (
              <button key={String(b.value)} type="button" role="radio" aria-checked={brush === b.value} title={b.label}
                className={`sh-brush${brush === b.value ? ' is-active' : ''}`} onClick={() => setBrush(brush === b.value ? null : b.value)}
              >
                {b.node} <span>{b.label}</span>
              </button>
            ))}
          </div>
          <div className="sh-brushbar-save">
            {dirty && <small>{pending.size} {t('shChanges')}</small>}
            {dirty && <button type="button" className="acc-rp-btn" disabled={saving} onClick={() => setPending(new Map())}>{t('cancel')}</button>}
            <button type="button" className="acc-rp-btn is-primary" disabled={!dirty || saving} onClick={save}>
              <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-check'}`} /> {t('save')}
            </button>
          </div>
        </div>
      )}
      {canEdit && activeShifts.length > 0 && brush === null && <p className="sh-hint"><i className="fa-solid fa-hand-pointer" /> {t('shBrushHint')}</p>}

      {!data ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : !shown.length ? (
        <div className="acc-class-empty"><i className="fa-solid fa-calendar-week" /><p>{t('noData')}</p></div>
      ) : (
        <div className={`acc-gl-group att-grid-wrap${loading ? ' is-refreshing' : ''}`}>
          <div className="acc-rp-scroll">
            <table className={`att-grid sh-grid${brush !== null ? ' is-painting' : ''}`}>
              <thead>
                <tr>
                  <th className="att-grid-person">{t('hrEmployee')}</th>
                  {data.days.map((d) => (
                    <Fragment key={d.date}>
                      <th title={d.holiday ?? (d.locked ? t('shLockedMonth') : undefined)}
                        className={`${[0, 6].includes(moment(d.date).day()) ? 'is-weekend' : ''}${d.holiday ? ' is-holiday' : ''}${d.date === today ? ' is-today' : ''}`}
                      >
                        <b>{moment(d.date).format('D')}</b>
                        <small>{d.locked ? <i className="fa-solid fa-lock" /> : t(`attWd${moment(d.date).day()}`)}</small>
                      </th>
                      {weekAfter.has(d.date) && (
                        <th className="sh-week-col" title={`${t('shWeekOffTitle')} ${weekRange(weekAfter.get(d.date)!)}`}>
                          <b><i className="fa-solid fa-mug-hot" /></b>
                          <small>{t('shWeekCol')}</small>
                        </th>
                      )}
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const fixed = r.employee.shift_id ? shifts.get(r.employee.shift_id) : undefined;
                  return (
                    <tr key={r.employee._uuid}>
                      <td className="att-grid-person">
                        <span className="hr-person">
                          <HrAvatar url={r.employee.profile_url} name={r.employee.first_name} size="sm" />
                          <span>
                            <b>{fullName(r.employee)}</b>
                            <small className="acc-gl-ref">
                              {r.employee.emp_code}
                              {fixed && <> · <ShiftChip shift={fixed} solid={false} title={t('hrFixedShift')} /></>}
                            </small>
                          </span>
                        </span>
                      </td>
                      {data.days.map((d, i) => {
                        const changed = pending.has(keyOf(r.employee._uuid, d.date));
                        const blocked = d.locked || !r.employed[i];
                        const k = weekAfter.get(d.date);
                        const week = k === undefined ? undefined : weekCounts.get(r.employee._uuid)?.[k];
                        return (
                          <Fragment key={d.date}>
                            <td className={d.holiday ? 'is-holiday' : ''}>
                              <button type="button" className={`sh-cell${changed ? ' is-changed' : ''}`} disabled={blocked || brush === null || !canEdit}
                                title={`${moment(d.date).format('DD/MM')} · ${fullName(r.employee)}`} onClick={() => paint(r, i)}
                              >
                                {cell(r, i)}
                              </button>
                            </td>
                            {k !== undefined && (
                              <td className={`sh-week-cell${week ? ` is-${week.status}` : ''}`} title={week ? weekTitle(k, week) : undefined}>
                                {week && <span>{week.off}{week.target !== null && <small>/{week.target}</small>}</span>}
                              </td>
                            )}
                          </Fragment>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                {footShifts.map((s, n) => (
                  <tr key={s?._uuid ?? 'normal'} className={n === 0 ? 'is-first' : undefined}>
                    <td className="att-grid-person">
                      <span className="sh-foot-label">
                        {s ? <ShiftChip shift={s} /> : <span className="sh-cell-normal">·</span>}
                        <span>{s ? s.name : t('shLegendNormal')}</span>
                      </span>
                    </td>
                    {data.days.map((d, i) => {
                      const count = daily[i]?.work.get(s?._uuid ?? 0) ?? 0;
                      return (
                        <Fragment key={d.date}>
                          <td className={`sh-foot-cell${count ? '' : ' is-zero'}`}>{count || ''}</td>
                          {weekAfter.has(d.date) && <td className="sh-week-cell" />}
                        </Fragment>
                      );
                    })}
                  </tr>
                ))}
                <tr className={`is-off${footShifts.length ? '' : ' is-first'}`}>
                  <td className="att-grid-person">
                    <span className="sh-foot-label"><i className="fa-solid fa-mug-hot sh-cell-off is-rostered" /> <span>{t('shFootOff')}</span></span>
                  </td>
                  {data.days.map((d, i) => {
                    const k = weekAfter.get(d.date);
                    const problems = k === undefined || !hasTargets ? 0 : problemsIn(k);
                    return (
                      <Fragment key={d.date}>
                        <td className={`sh-foot-cell${daily[i]?.off ? '' : ' is-zero'}`}>{daily[i]?.off || ''}</td>
                        {k !== undefined && (
                          <td className={`sh-week-cell${hasTargets ? (problems ? ' is-short' : ' is-ok') : ''}`}
                            title={hasTargets ? (problems ? t('shWeekProblems').replace('{n}', String(problems)) : t('shWeekAllOk')) : undefined}
                          >
                            {hasTargets && (problems ? <span><i className="fa-solid fa-triangle-exclamation" /> {problems}</span> : <i className="fa-solid fa-check" />)}
                          </td>
                        )}
                      </Fragment>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      <div className="sh-legend">
        <span><ShiftChip shift={{ code: 'A', color: null }} /> {t('shLegendRostered')}</span>
        <span><ShiftChip shift={{ code: 'A', color: null }} solid={false} /> {t('shLegendFixed')}</span>
        <span><i className="fa-solid fa-mug-hot sh-cell-off" /> {t('shBrushOff')}</span>
        <span><span className="sh-cell-normal">·</span> {t('shLegendNormal')}</span>
        {hasTargets && (
          <>
            <span><span className="sh-week-cell is-ok sh-legend-week">2<small>/2</small></span> {t('shLegendWeekOk')}</span>
            <span><span className="sh-week-cell is-short sh-legend-week">1<small>/2</small></span> {t('shLegendWeekShort')}</span>
            <span><span className="sh-week-cell is-over sh-legend-week">3<small>/2</small></span> {t('shLegendWeekOver')}</span>
          </>
        )}
        <span><i className="fa-solid fa-users" /> {t('shLegendFoot')}</span>
      </div>

      {patternOpen && data && (
        <RosterPatternModal data={data} rows={shown} shifts={activeShifts} onClose={() => setPatternOpen(false)} onApply={applyPattern} />
      )}
    </div>
  );
};

export default RosterPage;
