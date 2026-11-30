import { useMemo, useState, type ReactNode } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { postApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { DepartmentFilter, SearchBox } from '../../account/setting/settingKit';
import { requestRailKey } from '../../account/windowMemory';
import { fullName } from '../hrApi';
import { HrAvatar } from '../hrKit';
import { BranchFilter, type BranchFilterValue } from '../branch/branchKit';
import { toPeriod, usePostData } from './attendanceApi';
import { MonthStepper } from './attendanceKit';
import { ShiftChip, shiftTimeText, type RosterBrush, type RosterData } from './shiftKit';
import RosterPatternModal from './RosterPatternModal';

type Row = RosterData['data'][number];
const keyOf = (employeeId: number, date: string) => `${employeeId}|${date}`;

/**
 * ຕາຕະລາງໝູນກະ (ບໍລິສັດທີ່ເປີດໃຊ້ກະ) — ຕາລາງ ພະນັກງານ × ວັນຂອງເດືອນ: ສີ = ກະ (ທຶບ = ຈັດໃນຕາຕະລາງ, ຂອບ = ກະປະຈຳ),
 * ☕ = ມື້ພັກ, · = ເວລາປົກກະຕິ. ເລືອກ "ແປງ" (ກະ / ມື້ພັກ / ຕາມປົກກະຕິ) ແລ້ວກົດຕາລາງເພື່ອທາສີ, ຫຼື "ຈັດໝູນ" ໃສ່ຮູບແບບ
 * ຊ້ຳໆ (A A B B ພັກ ພັກ) ໃຫ້ຫຼາຍຄົນພ້ອມກັນ — ກົດບັນທຶກເທື່ອດຽວ. ເດືອນທີ່ຈ່າຍເງິນເດືອນແລ້ວ ແກ້ບໍ່ໄດ້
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
  const range = useMemo(() => {
    const first = moment(`${period}-01`);
    return { start: first.format('YYYY-MM-DD'), end: first.clone().endOf('month').format('YYYY-MM-DD') };
  }, [period]);
  const body = useMemo(() => ({ ...range, ...(branch === null ? {} : { branch_id: branch }) }), [range, branch]);
  const { data, loading, reload } = usePostData<RosterData>('/shift/roster', body);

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
          <button type="button" className="acc-rp-btn sh-inline-btn" onClick={() => requestRailKey('attendance', 'shifts')}>{t('shAdd')}</button>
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
                    <th key={d.date} title={d.holiday ?? (d.locked ? t('shLockedMonth') : undefined)}
                      className={`${[0, 6].includes(moment(d.date).day()) ? 'is-weekend' : ''}${d.holiday ? ' is-holiday' : ''}${d.date === today ? ' is-today' : ''}`}
                    >
                      <b>{moment(d.date).format('D')}</b>
                      <small>{d.locked ? <i className="fa-solid fa-lock" /> : t(`attWd${moment(d.date).day()}`)}</small>
                    </th>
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
                        return (
                          <td key={d.date} className={d.holiday ? 'is-holiday' : ''}>
                            <button type="button" className={`sh-cell${changed ? ' is-changed' : ''}`} disabled={blocked || brush === null || !canEdit}
                              title={`${moment(d.date).format('DD/MM')} · ${fullName(r.employee)}`} onClick={() => paint(r, i)}
                            >
                              {cell(r, i)}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="sh-legend">
        <span><ShiftChip shift={{ code: 'A', color: null }} /> {t('shLegendRostered')}</span>
        <span><ShiftChip shift={{ code: 'A', color: null }} solid={false} /> {t('shLegendFixed')}</span>
        <span><i className="fa-solid fa-mug-hot sh-cell-off" /> {t('shBrushOff')}</span>
        <span><span className="sh-cell-normal">·</span> {t('shLegendNormal')}</span>
      </div>

      {patternOpen && data && (
        <RosterPatternModal data={data} rows={shown} shifts={activeShifts} onClose={() => setPatternOpen(false)} onApply={applyPattern} />
      )}
    </div>
  );
};

export default RosterPage;
