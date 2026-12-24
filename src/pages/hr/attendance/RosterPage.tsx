import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { postApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { DepartmentFilter, SearchBox } from '../../account/setting/settingKit';
import { useMyBranches } from '../../account/accountMenus';
import { openWindowPage } from '../../account/windowMemory';
import { fullName } from '../hrApi';
import { HrAvatar } from '../hrKit';
import { useBranchView } from '../branch/branchKit';
import { toPeriod, usePostData } from './attendanceApi';
import { MonthStepper } from './attendanceKit';
import { ExtraChip, ShiftChip, shiftTimeText, type ExtraBrush, type RosterBrush, type RosterData } from './shiftKit';
import RosterPatternModal from './RosterPatternModal';
import { cellPlan, countWeek, hoursOverlap, monthView, rosterRange, usualShift, weeksOf, type WeekCount } from './rosterCount';

type Row = RosterData['data'][number];
const keyOf = (employeeId: number, date: string) => `${employeeId}|${date}`;

/**
 * ຕາຕະລາງໝູນກະ (ບໍລິສັດທີ່ເປີດໃຊ້ກະ) — ຕາລາງ ພະນັກງານ × ວັນຂອງເດືອນ: ສີ = ກະ (ທຶບ = ຈັດໃນຕາຕະລາງ, ຂອບ = ກະປະຈຳ),
 * ☕ = ມື້ພັກ, · = ເວລາປົກກະຕິ, ປ້າຍ "+B" ມຸມຕາລາງ = ກະເພີ່ມ (ເຮັດ 2 ກະໃນມື້ດຽວ — ບໍ່ແມ່ນ OT, ຈ່າຍຕາມຊົ່ວໂມງ + ເງິນອຸດໜູນ).
 * ກົດຕາລາງເລີຍ = ສະຫຼັບ ເຮັດວຽກ ↔ ພັກ (ມື້ໃດກໍໄດ້ ລວມທັງ ເສົາ-ອາທິດ); ເລືອກ "ແປງ" (ກະ / ມື້ພັກ / ຕາມປົກກະຕິ) ກ່ອນ = ທາສີຕາມແປງ.
 * ແຖວກະເພີ່ມເຊື່ອງໄວ້ (ປຸ່ມທ້າຍແຖວແປງ) — ໃສ່ໃນມື້ພັກ = ມາເຮັດວຽກກະນັ້ນເປັນກະຫຼັກ. "ຈັດໝູນ" ໃສ່ຮູບແບບ
 * ຊ້ຳໆ (A A B B ພັກ ພັກ) ໃຫ້ຫຼາຍຄົນພ້ອມກັນ — ກົດບັນທຶກເທື່ອດຽວ. ເດືອນທີ່ຈ່າຍເງິນເດືອນແລ້ວ ແກ້ບໍ່ໄດ້.
 * ຕົວນັບ (ນັບລວມການປ່ຽນທີ່ຍັງບໍ່ບັນທຶກ): ຖັນ ☕ ຫຼັງວັນອາທິດ = ມື້ພັກຂອງຄົນນັ້ນໃນອາທິດ (ຈັນ–ອາທິດ, ອາທິດທີ່ຂ້າມເດືອນນັບຄົບ)
 * ທຽບກັບເປົ້າໝາຍຂອງກະພັກໝູນ; ແຖວລຸ່ມ = ຈຳນວນຄົນແຕ່ລະກະ ແລະ ຄົນພັກ ຂອງແຕ່ລະມື້
 */
const RosterPage = () => {
  const t = useT();
  const [period, setPeriod] = useState(toPeriod(new Date()));
  const limited = !!useMyBranches();
  const [department, setDepartment] = useState<number | null>(null);
  const [keyword, setKeyword] = useState('');
  const [brush, setBrush] = useState<RosterBrush | null>(null);
  /** ແປງກະເພີ່ມ — ເລືອກໄດ້ເທື່ອລະອັນກັບແປງກະຫຼັກ */
  const [extraBrush, setExtraBrush] = useState<ExtraBrush | null>(null);
  /** ແຖວກະເພີ່ມ — null = ເປີດເອງເມື່ອເດືອນນີ້ມີກະເພີ່ມຢູ່ແລ້ວ */
  const [extraOpen, setExtraOpen] = useState<boolean | null>(null);
  /** ການປ່ຽນທີ່ຍັງບໍ່ບັນທຶກ: "employee|date" → ຄ່າ */
  const [pending, setPending] = useState<Map<string, RosterBrush>>(new Map());
  /** ກະເພີ່ມທີ່ຍັງບໍ່ບັນທຶກ: "employee|date" → ລະຫັດກະ (null = ລຶບ) */
  const [pendingExtra, setPendingExtra] = useState<Map<string, number | null>>(new Map());
  const [saving, setSaving] = useState(false);
  const [patternOpen, setPatternOpen] = useState(false);
  const changeCount = new Set([...pending.keys(), ...pendingExtra.keys()]).size;
  const dirty = changeCount > 0;
  /** ປ່ຽນເດືອນ / ສາຂາ ທີ່ຍັງມີການປ່ຽນບໍ່ບັນທຶກ = ຖາມກ່ອນ */
  const guard = (go: () => void) => {
    if (!dirty) return go();
    Notific.confirm(t('shRosterDiscardConfirm'), () => {
      setPending(new Map());
      setPendingExtra(new Map());
      go();
    });
  };
  const branches = useBranchView(guard);
  const { data: full, loading, reload } = usePostData<RosterData>('/shift/roster', { ...rosterRange(period), ...branches.body });
  // ເດືອນຂອງຂໍ້ມູນທີ່ໄດ້ມາ (ວັນອາທິດຂອງອາທິດທຳອິດຢູ່ໃນເດືອນສະເໝີ) — ລະຫວ່າງໂຫຼດເດືອນໃໝ່ ຍັງສະແດງເດືອນເກົ່າໄດ້
  const shownPeriod = full?.days[6]?.date.slice(0, 7) ?? period;
  const view = useMemo(() => (full ? monthView(full, shownPeriod) : null), [full, shownPeriod]);
  const data = view?.data;
  const weeks = useMemo(() => (full ? weeksOf(full, shownPeriod) : []), [full, shownPeriod]);
  const fullRows = useMemo(() => new Map((full?.data ?? []).map((r) => [r.employee._uuid, r])), [full]);

  const shifts = useMemo(() => new Map((data?.shifts ?? []).map((s) => [s._uuid, s])), [data]);
  const activeShifts = (data?.shifts ?? []).filter((s) => Number(s.status) === 1);
  const rows = data?.data ?? [];
  /** server ຮອງຮັບກະເພີ່ມ (ສົ່ງ extra_ids ທຸກແຖວ) — API ລຸ້ນເກົ່າ: ລາຍການທີ່ບໍ່ມີ shift_id = ມື້ພັກ, ຈຶ່ງເຊື່ອງແປງກະເພີ່ມ */
  const extrasOn = (full?.data ?? []).some((r) => Array.isArray(r.extra_ids));
  const departments = [...new Map(rows.filter((r) => r.employee.department).map((r) => [r.employee.department!._uuid, r.employee.department!])).values()];
  const q = keyword.trim().toLowerCase();
  const shown = rows.filter((r) =>
    (!department || r.employee.department?._uuid === department)
    && (!q || `${r.employee.emp_code} ${fullName(r.employee)}`.toLowerCase().includes(q)));
  const today = moment().format('YYYY-MM-DD');
  const painting = brush !== null || extraBrush !== null;
  const editable = !!canEdit && activeShifts.length > 0;
  /** ກະເພີ່ມຂອງຕາລາງ (ລວມທີ່ຍັງບໍ່ບັນທຶກ) — ມື້ທີ່ກາຍເປັນມື້ພັກ = ບໍ່ມີ (server ລຶບໃຫ້) */
  const extraOf = (row: Row, i: number) => {
    const key = keyOf(row.employee._uuid, data!.days[i].date);
    if (cellPlan(data!.days[i], row, i, pending.get(key)).kind !== 'work') return null;
    const id = pendingExtra.has(key) ? pendingExtra.get(key)! : row.extra_ids?.[i] ?? null;
    return id ? shifts.get(id) ?? null : null;
  };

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

  /** ແຖວລຸ່ມ: ຈຳນວນຄົນແຕ່ລະກະ (key = ລະຫັດກະ, 0 = ເວລາປົກກະຕິ), ຄົນທີ່ມີກະເພີ່ມ ແລະ ຄົນພັກ ຂອງແຕ່ລະມື້ */
  const daily = useMemo(() => {
    if (!data) return [];
    return data.days.map((d, i) => {
      const work = new Map<number, number>();
      let off = 0;
      let extra = 0;
      for (const r of shown) {
        const key = keyOf(r.employee._uuid, d.date);
        const plan = cellPlan(d, r, i, pending.get(key));
        if (plan.kind === 'off') off++;
        if (plan.kind === 'work') {
          work.set(plan.shiftId ?? 0, (work.get(plan.shiftId ?? 0) ?? 0) + 1);
          if (pendingExtra.has(key) ? pendingExtra.get(key) : r.extra_ids?.[i]) extra++;
        }
      }
      return { work, off, extra };
    });
  }, [data, shown, pending, pendingExtra]);
  const hasExtras = daily.some((d) => d.extra > 0);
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

  /** ປ່ຽນກະຫຼັກຂອງຕາລາງ — undefined = ກັບໄປຄ່າທີ່ບັນທຶກໄວ້ */
  const setMain = (key: string, value: RosterBrush | undefined) =>
    setPending((prev) => {
      const next = new Map(prev);
      if (value === undefined) next.delete(key);
      else next.set(key, value);
      return next;
    });

  const paint = (row: Row, i: number) => {
    if (!data) return;
    const day = data.days[i];
    if (day.locked || !row.employed[i]) return;
    const key = keyOf(row.employee._uuid, day.date);
    const plan = cellPlan(day, row, i, pending.get(key));
    // ບໍ່ໄດ້ເລືອກແປງ = ສະຫຼັບ ເຮັດວຽກ ↔ ພັກ; ກົດຊ້ຳ = ກັບໄປຄ່າທີ່ບັນທຶກໄວ້
    if (!painting) {
      if (plan.kind === 'holiday') return Notific.warning('shHolidayCell');
      if (pending.has(key) && cellPlan(day, row, i, undefined).kind !== plan.kind) return setMain(key, undefined);
      return setMain(key, plan.kind === 'work' ? 'off'
        : usualShift(data, row, activeShifts.map((s) => s._uuid), (date) => pending.get(keyOf(row.employee._uuid, date))));
    }
    if (extraBrush !== null) {
      const value = extraBrush === 'none' ? null : extraBrush;
      if (value !== null) {
        if (plan.kind === 'holiday') return Notific.warning('shHolidayCell');
        // ມື້ພັກ: ບໍ່ມີກະຫຼັກໃຫ້ເພີ່ມໃສ່ — ມາເຮັດວຽກກະນັ້ນເປັນກະຫຼັກ
        if (plan.kind === 'off') return setMain(key, value);
        const main = plan.kind === 'work' && plan.shiftId ? shifts.get(plan.shiftId) : row.employee.hours;
        const extra = shifts.get(value);
        if (main && extra && hoursOverlap(main, extra)) {
          return Notific.warning(t('shExtraOverlap').replace('{extra}', `${extra.code} ${shiftTimeText(extra)}`).replace('{main}', shiftTimeText(main)));
        }
      }
      setPendingExtra((prev) => {
        const next = new Map(prev);
        const saved = row.extra_ids?.[i] ?? null;
        if (next.has(key) && next.get(key) === value) next.delete(key);
        else if (!next.has(key) && saved === value) return prev;
        else next.set(key, value);
        return next;
      });
      return;
    }
    // ທາສີຊ້ຳດ້ວຍແປງດຽວກັນ = ຍົກເລີກການປ່ຽນຂອງຕາລາງນັ້ນ
    if (brush !== null) setMain(key, pending.get(key) === brush ? undefined : brush);
  };

  const applyPattern = (items: Map<string, RosterBrush>) => {
    setPending((prev) => new Map([...prev, ...items]));
    setPatternOpen(false);
  };

  const save = async () => {
    if (!dirty) return;
    const items = [...new Set([...pending.keys(), ...pendingExtra.keys()])].map((key) => {
      const [employeeId, date] = key.split('|');
      const main = pending.get(key);
      return {
        employee_id: Number(employeeId),
        work_date: date,
        ...(main === undefined ? {} : { shift_id: main === 'off' ? null : main }),
        ...(pendingExtra.has(key) ? { extra_shift_id: pendingExtra.get(key) } : {}),
      };
    });
    try {
      setSaving(true);
      const res = await postApi('/shift/roster/save', { items });
      // ຄົນທີ່ມື້ຂ້າງໜ້າປ່ຽນແທ້ ໄດ້ແຈ້ງເຕືອນໃນແອັບ (API ລຸ້ນເກົ່າບໍ່ສົ່ງ notified)
      const told = Number(res.data?.data?.notified) || 0;
      Notific.success(told ? t('shRosterSavedNotified').replace('{n}', String(told)) : 'saveSuccessDone');
      setPending(new Map());
      setPendingExtra(new Map());
      reload();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  /** ຕາລາງ 1 ອັນ — ກະຫຼັກ + ປ້າຍກະເພີ່ມທີ່ມຸມ */
  const cell = (row: Row, i: number) => {
    const extra = row.employed[i] ? extraOf(row, i) : null;
    return (
      <>
        {mainCell(row, i)}
        {extra && <ExtraChip corner shift={extra} title={`${t('attExtraShift')} ${extra.name} ${shiftTimeText(extra)}`} />}
      </>
    );
  };

  /** ກະຫຼັກຂອງຕາລາງ — ຄ່າທີ່ຍັງບໍ່ບັນທຶກ ສະແດງແທນຄ່າຈາກ server */
  const mainCell = (row: Row, i: number) => {
    const change = pending.get(keyOf(row.employee._uuid, data!.days[i].date));
    if (change === 'default') return <span className="sh-cell-reset" title={t('shBrushDefault')}><i className="fa-solid fa-rotate-left" /></span>;
    if (change === 'off') return <i className="fa-solid fa-mug-hot sh-cell-off is-rostered" />;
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
  const extraBrushes: { value: ExtraBrush; node: ReactNode; label: string }[] = [
    ...activeShifts.map((s) => ({ value: s._uuid as ExtraBrush, node: <ExtraChip shift={s} />, label: `${s.name} ${shiftTimeText(s)}` })),
    { value: 'none', node: <i className="fa-solid fa-xmark" />, label: t('shExtraRemove') },
  ];
  const pickBrush = (value: RosterBrush) => {
    setExtraBrush(null);
    setBrush(brush === value ? null : value);
  };
  const pickExtra = (value: ExtraBrush) => {
    setBrush(null);
    setExtraBrush(extraBrush === value ? null : value);
  };
  const showExtra = extrasOn && (extraOpen ?? hasExtras);
  const toggleExtraRow = () => {
    setExtraBrush(null);
    setExtraOpen(!showExtra);
  };

  return (
    <div className="acc-rp att-page sh-roster">
      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          <MonthStepper future period={period} onChange={(p) => guard(() => setPeriod(p))} />
          {branches.filter}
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
          {/* ກະ = ຂໍ້ມູນກາງຂອງບໍລິສັດ — ຫົວໜ້າສາຂາຕັ້ງບໍ່ໄດ້ */}
          {!limited && <button type="button" className="acc-rp-btn sh-inline-btn" onClick={() => openWindowPage('hr', 'shifts')}>{t('shAdd')}</button>}
        </p>
      )}

      {editable && (
        <div className="sh-brushbar">
          <span className="sh-brushbar-label"><i className="fa-solid fa-paintbrush" /> {t('shBrush')}</span>
          <div className="sh-brushes" role="radiogroup" aria-label={t('shBrush')}>
            {brushes.map((b) => (
              <button key={String(b.value)} type="button" role="radio" aria-checked={brush === b.value} title={b.label}
                className={`sh-brush${brush === b.value ? ' is-active' : ''}`} onClick={() => pickBrush(b.value)}
              >
                {b.node} <span>{b.label}</span>
              </button>
            ))}
            {extrasOn && (
              <button type="button" className="sh-brush is-more" aria-expanded={showExtra} title={t('shExtraHint')} onClick={toggleExtraRow}>
                <i className="fa-solid fa-calendar-plus" /> <span>{t('shExtraRow')}</span> <i className={`fa-solid fa-chevron-${showExtra ? 'up' : 'down'}`} />
              </button>
            )}
          </div>
          <div className="sh-brushbar-save">
            {dirty && <small>{changeCount} {t('shChanges')}</small>}
            {dirty && (
              <button type="button" className="acc-rp-btn" disabled={saving} onClick={() => { setPending(new Map()); setPendingExtra(new Map()); }}>
                {t('cancel')}
              </button>
            )}
            <button type="button" className="acc-rp-btn is-primary" disabled={!dirty || saving} onClick={save}>
              <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-check'}`} /> {t('save')}
            </button>
          </div>
          {showExtra && <div className="sh-brushbar-extra">
            <span className="sh-brushbar-label" title={t('shExtraHint')}><i className="fa-solid fa-calendar-plus" /> {t('attExtraShift')}</span>
            <div className="sh-brushes" role="radiogroup" aria-label={t('attExtraShift')}>
              {extraBrushes.map((b) => (
                <button key={String(b.value)} type="button" role="radio" aria-checked={extraBrush === b.value} title={b.label}
                  className={`sh-brush${extraBrush === b.value ? ' is-active' : ''}`} onClick={() => pickExtra(b.value)}
                >
                  {b.node} <span>{b.label}</span>
                </button>
              ))}
            </div>
          </div>}
        </div>
      )}
      {editable && !painting && <p className="sh-hint"><i className="fa-solid fa-hand-pointer" /> {t('shBrushHint')}</p>}
      {canEdit && extraBrush !== null && <p className="sh-hint is-extra"><i className="fa-solid fa-calendar-plus" /> {t('shExtraHint')}</p>}

      {!data ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : !shown.length ? (
        <div className="acc-class-empty"><i className="fa-solid fa-calendar-week" /><p>{t('noData')}</p></div>
      ) : (
        <div className={`acc-gl-group att-grid-wrap${loading ? ' is-refreshing' : ''}`}>
          <div className="acc-rp-scroll">
            <table className={`att-grid sh-grid${painting ? ' is-painting' : ''}${editable ? ' is-editable' : ''}`}>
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
                              {[r.employee.emp_code, branches.nameIn(r.employee.branch_id)].filter(Boolean).join(' · ')}
                              {fixed && <> · <ShiftChip shift={fixed} solid={false} title={t('hrFixedShift')} /></>}
                            </small>
                          </span>
                        </span>
                      </td>
                      {data.days.map((d, i) => {
                        const changed = pending.has(keyOf(r.employee._uuid, d.date)) || pendingExtra.has(keyOf(r.employee._uuid, d.date));
                        const blocked = d.locked || !r.employed[i];
                        const k = weekAfter.get(d.date);
                        const week = k === undefined ? undefined : weekCounts.get(r.employee._uuid)?.[k];
                        return (
                          <Fragment key={d.date}>
                            <td className={d.holiday ? 'is-holiday' : ''}>
                              <button type="button" className={`sh-cell${changed ? ' is-changed' : ''}`} disabled={blocked || !editable}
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
                {hasExtras && (
                  <tr className={footShifts.length ? undefined : 'is-first'}>
                    <td className="att-grid-person">
                      <span className="sh-foot-label"><span className="sh-cell-extra is-static">+</span> <span>{t('attExtraShift')}</span></span>
                    </td>
                    {data.days.map((d, i) => (
                      <Fragment key={d.date}>
                        <td className={`sh-foot-cell${daily[i]?.extra ? '' : ' is-zero'}`}>{daily[i]?.extra || ''}</td>
                        {weekAfter.has(d.date) && <td className="sh-week-cell" />}
                      </Fragment>
                    ))}
                  </tr>
                )}
                <tr className={`is-off${footShifts.length || hasExtras ? '' : ' is-first'}`}>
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
        <span><span className="sh-cell-extra is-static">+B</span> {t('shLegendExtra')}</span>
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
