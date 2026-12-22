import type { ReactNode, Ref } from 'react';
import { DatePicker, TimePicker } from 'rsuite';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { cycleText, isCalendarCycle } from '../payroll/payrollApi';
import {
  ATT_MODES, DAY_STATES, HALF_LABELS, OT_KINDS, minutesText, partName, toPeriod, weekdayKey,
  type AttendanceRecord, type DayBlock, type DayInfo, type DayPart, type DayPlanRef, type DayState, type HalfRef, type MonthStats,
} from './attendanceApi';

/** ປ້າຍປະເພດ OT (ມື້ເຮັດວຽກ / ກາງຄືນ / ວັນພັກ / ວັນພັກກາງຄືນ) */
export const KindPill = ({ kind }: { kind: number }) => {
  const t = useT();
  const meta = OT_KINDS[kind] ?? OT_KINDS[1];
  return <span className={`ot-pill ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

/** ປ້າຍສະຖານະຂອງມື້ (ສີຕາມ .att-state.is-{state}) */
export const StatePill = ({ state }: { state: DayState }) => {
  const t = useT();
  const meta = DAY_STATES[state];
  return (
    <span className={`att-state is-${state}`}>
      <i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}
    </span>
  );
};

/**
 * ປ້າຍລາເຄິ່ງມື້ — "ລາເຄິ່ງເຊົ້າ · ມາວຽກ 13:00–17:00" (HalfRef ຈາກ API) ຫຼື ສະເພາະຊື່ (ຄຳຂໍລາພັກ: half = 1 | 2)
 */
export const HalfTag = ({ half }: { half: HalfRef | number | null | undefined }) => {
  const t = useT();
  const which = typeof half === 'number' ? half : half?.half;
  if (!which || !HALF_LABELS[which]) return null;
  return (
    <span className="att-half">
      <i className="fa-solid fa-circle-half-stroke" /> {t(HALF_LABELS[which])}
      {typeof half === 'object' && half && <small>{t('halfWorkTime')} {half.start}–{half.end}</small>}
    </span>
  );
};

/**
 * ເວລາເຂົ້າ ຫຼື ອອກ + ທີ່ມາ (ສະແກນ = ໄລຍະຫ່າງຈາກບໍລິສັດ, HR = ໄອຄອນປາກກາ).
 * ມື້ຫຼາຍຊ່ວງ (ກະແບ່ງ 2 ຊ່ວງ / ກະເພີ່ມ) = ເວລາຂອງແຕ່ລະຊ່ວງ ລຽງລົງມາ ພ້ອມຊື່ຊ່ວງ
 */
export const ClockCell = ({ record, side }: { record: AttendanceRecord | null; side: 'in' | 'out' }) => {
  const t = useT();
  if (record?.parts?.length) {
    const parts = record.parts;
    return (
      <span className="att-clock-parts">
        {parts.map((p, i) => {
          const time = side === 'in' ? p.check_in_time : p.check_out_time;
          const distance = side === 'in' ? p.in_distance : p.out_distance;
          const scanned = distance !== null && distance !== undefined;
          return (
            <span key={`${p.s}-${p.e}-${p.extra}`} className={p.extra ? 'is-extra' : undefined}
              title={`${partName(parts, i, t)} ${p.start}–${p.end}${time ? ` · ${t(scanned ? 'attScanned' : 'attByHr')}${scanned ? ` ${distance} ${t('hrMeters')}` : ''}` : ''}`}
            >
              <b>{time ?? '—'}{side === 'out' && p.check_out_next_day && <sup className="att-next-day">+1</sup>}</b>
              <small>{partName(parts, i, t)}</small>
            </span>
          );
        })}
      </span>
    );
  }
  const time = side === 'in' ? record?.check_in_time : record?.check_out_time;
  if (!time) return <span className="acc-gl-ref">—</span>;
  const distance = side === 'in' ? record?.in_distance : record?.out_distance;
  const scanned = distance !== null && distance !== undefined;
  return (
    <span className="att-clock">
      <b>{time}{side === 'out' && record?.check_out_next_day && <sup className="att-next-day" title={t('attNextDay')}>+1</sup>}</b>
      <small title={t(scanned ? 'attScanned' : 'attByHr')}>
        <i className={`fa-solid ${scanned ? 'fa-location-dot' : 'fa-pen'}`} />
        {scanned ? ` ${distance} ${t('hrMeters')}` : ` ${t('attByHr')}`}
      </small>
    </span>
  );
};

/** ມາຊ້າ / ອອກກ່ອນ (ສະເພາະທີ່ເກີນນາທີຜ່ອນຜັນ) */
/** exempt = ຄົນທີ່ບໍ່ຕ້ອງສະແກນ — ມາຊ້າ / ອອກກ່ອນ ບໍ່ນັບ (ບໍ່ສະແດງ) */
/**
 * ຊ່ວງຂອງມື້ (ກະແບ່ງ 2 ຊ່ວງ / ກະເພີ່ມ) ເປັນແຖວ: ສະຖານະ, ຊື່ + ເວລາຂອງຊ່ວງ, ເຂົ້າ → ອອກ, ມາຊ້າ / ອອກກ່ອນ.
 * current = ຊ່ວງທີ່ຈະສະແກນ / ທີ່ເລືອກ (ຂອບສີ); onPick = ເລືອກຊ່ວງ (ຟອມແຈ້ງລືມສະແກນ). ຄືບັດໃນ app ພະນັກງານ
 */
export const DayPartsList = ({ parts, current, onPick }: {
  parts: (DayBlock & Partial<DayPart>)[];
  current?: number | null;
  onPick?: (index: number) => void;
}) => {
  const t = useT();
  return (
    <ul className={`att-parts-list${onPick ? ' is-pick' : ''}`}>
      {parts.map((p, i) => {
        const done = !!p.check_in_time && !!p.check_out_time;
        const open = !!p.check_in_time && !p.check_out_time;
        const late = p.late_minutes ?? 0;
        const early = p.check_out_time ? p.early_minutes ?? 0 : 0;
        const body = (
          <>
            <span className={`att-part-icon${done ? ' is-done' : open ? ' is-open' : ''}${p.extra ? ' is-extra' : ''}`}>
              <i className={`fa-solid ${done ? 'fa-check' : open ? 'fa-right-to-bracket' : p.extra ? 'fa-plus' : 'fa-clock'}`} />
            </span>
            <span className="att-part-name">
              <b className={p.extra ? 'is-extra' : undefined}>{partName(parts, i, t)}</b>
              <small>{p.start}–{p.end}{p.end_next_day && <sup className="att-next-day">+1</sup>}</small>
              {(late > 0 || early > 0) && (
                <span className="att-late">
                  {late > 0 && <em className="is-late"><i className="fa-solid fa-person-running" /> {minutesText(late, t)}</em>}
                  {early > 0 && <em className="is-early"><i className="fa-solid fa-door-open" /> {minutesText(early, t)}</em>}
                </span>
              )}
            </span>
            <span className="att-part-times">
              <b className={p.check_in_time ? undefined : 'is-empty'}>{p.check_in_time ?? '--:--'}</b>
              <i className="fa-solid fa-arrow-right" />
              <b className={p.check_out_time ? undefined : 'is-empty'}>
                {p.check_out_time ?? '--:--'}{p.check_out_next_day && <sup className="att-next-day">+1</sup>}
              </b>
            </span>
            {onPick && <i className={`att-part-radio fa-${current === p.index ? 'solid fa-circle-dot' : 'regular fa-circle'}`} />}
          </>
        );
        return (
          <li key={`${p.s}-${p.e}-${p.extra}`} className={current === p.index ? 'is-current' : undefined}>
            {onPick ? <button type="button" onClick={() => onPick(p.index)}>{body}</button> : <div>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
};

export const LateCell = ({ record, grace, exempt }: { record: AttendanceRecord | null; grace: number; exempt?: boolean }) => {
  const t = useT();
  const late = !exempt && record && record.late_minutes > grace ? record.late_minutes : 0;
  const early = !exempt && record && record.early_minutes > grace ? record.early_minutes : 0;
  if (!late && !early) return <span className="acc-gl-ref">—</span>;
  return (
    <span className="att-late">
      {!!late && <em className="is-late"><i className="fa-solid fa-person-running" /> {minutesText(late, t)}</em>}
      {!!early && <em className="is-early"><i className="fa-solid fa-door-open" /> {minutesText(early, t)}</em>}
    </span>
  );
};

/**
 * ປ້າຍຮູບແບບການເຂົ້າວຽກຂ້າງຊື່ — ສະເພາະຄົນທີ່ HR ຍົກເວັ້ນ (ບໍ່ຕ້ອງສະແກນ / ສະແກນແຕ່ບໍ່ຫັກເງິນ); compact = ໄອຄອນຢ່າງດຽວ (ຕາລາງເດືອນ)
 */
export const AttModeTag = ({ mode, compact }: { mode?: number | null; compact?: boolean }) => {
  const t = useT();
  const meta = mode ? ATT_MODES[mode] : null;
  if (!meta) return null;
  return (
    <span className={`att-mode-tag ${meta.tone}${compact ? ' is-compact' : ''}`} title={`${t(meta.label)} — ${t(meta.hint)}`}>
      <i className={`fa-solid ${meta.icon}`} />{!compact && ` ${t(meta.label)}`}
    </span>
  );
};

/** ຄຳອະທິບາຍສີຂອງຕາລາງເດືອນ — half = ກ່ອງລາເຄິ່ງມື້ (ເຄິ່ງກ່ອງສີລາພັກ) ຂອງຕາລາງ HR */
export const StateLegend = ({ states, half }: { states: DayState[]; half?: boolean }) => {
  const t = useT();
  return (
    <div className="att-legend">
      {states.map((state) => (
        <span key={state}>
          <i className={`att-cell is-${state}`}>{t(DAY_STATES[state].short)}</i> {t(DAY_STATES[state].label)}
        </span>
      ))}
      {half && (
        <span>
          <i className="att-cell is-present is-half">{t(DAY_STATES.present.short)}</i> {t('halfLegend')}
        </span>
      )}
    </div>
  );
};

/**
 * ເລືອກເດືອນ: ກ່ອນ / ປະຕິທິນເດືອນ / ຖັດໄປ + "ເດືອນນີ້" — ໃຊ້ຮ່ວມກັນທຸກໜ້າທີ່ເບິ່ງເປັນເດືອນ (ບໍ່ເລືອກເດືອນອະນາຄົດ)
 */
/**
 * ຮອບເງິນເດືອນຂອງເດືອນທີ່ເບິ່ງ (ວັນຕັດຮອບ) — ສະແດງສະເພາະເມື່ອບໍ່ແມ່ນເດືອນປະຕິທິນ: ມື້ຫຼັງວັນຕັດຮອບຢູ່ເດືອນຖັດໄປ
 * (ຂາດວຽກ / ມາຊ້າ / ລາພັກ / OT ຫັກ-ຈ່າຍໃນເງິນເດືອນເດືອນນັ້ນ)
 */
export const CycleChip = ({ start, end }: { start?: string; end?: string }) => {
  const t = useT();
  if (!start || !end || isCalendarCycle({ start, end })) return null;
  return (
    <span className="att-cycle-chip" title={t('payCycleNextMonth')}>
      <i className="fa-regular fa-calendar" /> {t('payCycle')} {cycleText({ start, end })}
    </span>
  );
};

/**
 * ເລືອກເດືອນ ◀ MM/YYYY ▶ — future = ເລືອກເດືອນທີ່ຍັງບໍ່ຮອດໄດ້ (ຕາຕະລາງກະ ຈັດລ່ວງໜ້າ);
 * current = "ເດືອນນີ້" ແລະ ເດືອນສຸດທ້າຍທີ່ເລືອກໄດ້ (ໜ້າທີ່ເບິ່ງຕາມຮອບເງິນເດືອນ ສົ່ງເດືອນເງິນເດືອນປັດຈຸບັນ — ຫຼັງວັນຕັດຮອບ = ເດືອນຖັດໄປ)
 */
export const MonthStepper = ({ period, onChange, future = false, current = toPeriod(new Date()) }: {
  period: string;
  onChange: (period: string) => void;
  future?: boolean;
  current?: string;
}) => {
  const t = useT();
  const shift = (months: number) => onChange(moment(`${period}-01`).add(months, 'month').format('YYYY-MM'));
  return (
    <div className="att-nav">
      <button type="button" className="acc-rp-btn" aria-label={t('previous')} onClick={() => shift(-1)}><i className="fa-solid fa-chevron-left" /></button>
      <DatePicker value={moment(`${period}-01`).toDate()} format="MM/yyyy" cleanable={false} oneTap className="att-nav-picker"
        shouldDisableDate={(d) => !future && toPeriod(d) > current} onChange={(d) => d && onChange(toPeriod(d))}
      />
      <button type="button" className="acc-rp-btn" aria-label={t('next')} disabled={!future && period >= current} onClick={() => shift(1)}><i className="fa-solid fa-chevron-right" /></button>
      {period !== current && <button type="button" className="acc-rp-btn" onClick={() => onChange(current)}>{t('attThisMonth')}</button>}
    </div>
  );
};

/** ສະຫຼຸບເດືອນຂອງ 1 ຄົນ: ມາວຽກ, ມາຊ້າ (+ ນາທີ), ຂາດ, ລາພັກ, ມື້ເຮັດວຽກ */
export const AttendanceSummary = ({ summary }: { summary: MonthStats }) => {
  const t = useT();
  const s = summary;
  return (
    <div className="att-summary">
      <span><b>{s.present_days}</b><small>{t('attPresentDays')}</small></span>
      <span className="is-late"><b>{s.late_days}</b><small>{t('attLateDays')} · {minutesText(s.late_minutes + s.early_minutes, t)}</small></span>
      {s.exempt_days
        ? <span className="is-exempt"><b>{s.exempt_days}</b><small>{t('attExemptDays')}</small></span>
        : <span className="is-absent"><b>{s.absent_days}</b><small>{t('attAbsentDays')}</small></span>}
      <span className="is-leave"><b>{s.leave_days + s.unpaid_days}</b><small>{t('attLeaveDays')}{s.unpaid_days ? ` · ${s.unpaid_days} ${t('attStateUnpaid')}` : ''}</small></span>
      <span><b>{s.employed_days}/{s.workdays}</b><small>{t('attWorkdays')}</small></span>
    </div>
  );
};

export type AttendanceDay = DayInfo & {
  state: DayState;
  record: AttendanceRecord | null;
  /** ຊ່ວງທີ່ຕ້ອງສະແກນຂອງມື້ (ກະແບ່ງ / ກະເພີ່ມ) ແລະ ກະເພີ່ມ — /attendance/me (api ລຸ້ນເກົ່າ = ບໍ່ມີ) */
  blocks?: DayBlock[] | null;
  extra?: DayPlanRef['shift'];
  /** ຢູ່ໃນຮອບເງິນເດືອນທີ່ສົ່ງ/ຈ່າຍແລ້ວ */
  locked?: boolean;
  /** ລາເຄິ່ງມື້ (api ລຸ້ນເກົ່າ = ບໍ່ມີ) */
  half?: HalfRef | null;
};

/**
 * ທຸກມື້ຂອງເດືອນ: ວັນທີ (+ ວັນພັກ / ມື້ຂອງອາທິດ), ສະຖານະ (+ ໝາຍເຫດ), ເຂົ້າ, ອອກ, ມາຊ້າ/ອອກກ່ອນ.
 * actions = ຖັນສຸດທ້າຍຂອງແຖວ (ເຊັ່ນ ແກ້ໄຂ / ແຈ້ງລືມສະແກນ); onRowClick = ກົດທັງແຖວ (null = ກົດບໍ່ໄດ້)
 */
export const AttendanceDayTable = ({ days, grace, exempt, focusDate, focusRef, onRowClick, actions }: {
  days: AttendanceDay[];
  grace: number;
  /** ຄົນທີ່ບໍ່ຕ້ອງສະແກນ — ບໍ່ສະແດງມາຊ້າ / ອອກກ່ອນ */
  exempt?: boolean;
  focusDate?: string;
  focusRef?: Ref<HTMLTableRowElement>;
  onRowClick?: (day: AttendanceDay) => (() => void) | null;
  actions?: (day: AttendanceDay) => ReactNode;
}) => {
  const t = useT();
  return (
    <table className="acc-gl-table att-days">
      <thead>
        <tr>
          <th>{t('date')}</th>
          <th>{t('status')}</th>
          <th>{t('attCheckIn')}</th>
          <th>{t('attCheckOut')}</th>
          <th>{t('attLateEarly')}</th>
          {actions && <th />}
        </tr>
      </thead>
      <tbody>
        {days.map((day) => {
          const click = onRowClick?.(day) ?? null;
          const focused = day.date === focusDate;
          return (
            <tr key={day.date} ref={focused ? focusRef : undefined}
              className={`${day.workday ? '' : 'is-off'}${focused ? ' is-focus' : ''}${click ? ' is-click' : ''}`}
              onClick={click ?? undefined}
            >
              <td>
                <b>{moment(day.date).format('DD/MM')}</b>
                <small className="acc-gl-ref">{day.holiday ?? t(weekdayKey(day.date))}</small>
              </td>
              <td>
                <StatePill state={day.state} />
                <HalfTag half={day.half} />
                {day.record?.note && <small className="acc-gl-ref att-note-line"><i className="fa-regular fa-note-sticky" /> {day.record.note}</small>}
              </td>
              <td><ClockCell record={day.record} side="in" /></td>
              <td><ClockCell record={day.record} side="out" /></td>
              <td><LateCell record={day.record} grace={grace} exempt={exempt} /></td>
              {actions && <td className="acc-gl-tree-actions" onClick={(e) => e.stopPropagation()}>{actions(day)}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
};

/** ເວລາ "HH:mm" (ເລືອກທຸກ 5 ນາທີ) — ຄ່າເປັນຂໍ້ຄວາມ, null = ບໍ່ໄດ້ເລືອກ */
export const TimeField = ({ value, onChange, cleanable = true, placeholder }: {
  value: string | null;
  onChange: (value: string | null) => void;
  cleanable?: boolean;
  placeholder?: string;
}) => {
  const date = value ? moment(value, 'HH:mm').toDate() : null;
  return (
    <TimePicker value={date} onChange={(v) => onChange(v ? moment(v).format('HH:mm') : null)} format="HH:mm" block cleanable={cleanable}
      placement="autoVerticalStart" placeholder={placeholder}
      hideMinutes={(minute: number) => minute % 5 !== 0 && minute !== date?.getMinutes()}
    />
  );
};

/**
 * ເວລາຂອງມື້ສຳລັບ AttendanceForm — ກະ / ສາຂາ ຂອງຄົນນັ້ນ (plan) ຫຼື ເວລາຂອງບໍລິສັດ (fallback) ເມື່ອ API ລຸ້ນເກົ່າບໍ່ສົ່ງ plan
 */
export const planFormProps = (
  plan: DayPlanRef | undefined,
  fallback: { work_start: string; work_end: string; break_start: string | null; break_end: string | null },
) => ({
  workStart: plan?.work_start ?? fallback.work_start,
  workEnd: plan?.work_end ?? fallback.work_end,
  breakStart: plan ? plan.break_start : fallback.break_start,
  breakEnd: plan ? plan.break_end : fallback.break_end,
  overnight: !!plan?.overnight,
  shiftName: plan?.shift ? `${plan.shift.code} · ${plan.shift.name}${plan.extra ? ` + ${plan.extra.code}` : ''}` : null,
  /** ມື້ຫຼາຍຊ່ວງ — ຟອມປ້ອນເວລາແຍກແຕ່ລະຊ່ວງ */
  blocks: plan?.blocks ?? null,
});
