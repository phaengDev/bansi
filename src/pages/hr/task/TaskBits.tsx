import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import moment from 'moment';
import { Popover, SelectPicker, Whisper } from 'rsuite';
import { useT } from '../../../context/LanguageContext';
import type { ViewOption } from '../../../components/Elements/ViewSwitch';
import { HrAvatar } from '../hrKit';
import {
  PERSON_STATUSES, QUADRANTS, TASK_DONE, TASK_STATUSES, assigneeName, partOf, quadrantOf, teamOf, useQuadrantLabel, type Quadrant, type Task, type TaskAssignee,
} from './taskApi';

/** ປ້າຍສະຖານະ */
export const TaskStatusPill = ({ status, caret }: { status: number; caret?: boolean }) => {
  const t = useT();
  const meta = TASK_STATUSES[status] ?? TASK_STATUSES[1];
  return (
    <span className={`task-status ${meta.tone}`}>
      <i className={meta.icon} /> {t(meta.label)}
      {caret && <i className="fa-solid fa-chevron-down task-caret" />}
    </span>
  );
};

/** ປ້າຍສະຖານະທີ່ກົດປ່ຽນໄດ້ເລີຍ (ໃນຕາຕະລາງ) — disabled = ບໍ່ມີສິດແກ້ໄຂ */
export const TaskStatusSelect = ({ status, onChange, disabled }: { status: number; onChange: (status: number) => void; disabled?: boolean }) => {
  const t = useT();
  if (disabled) return <TaskStatusPill status={status} />;
  const data = Object.keys(TASK_STATUSES).map((key) => ({ value: Number(key), label: t(TASK_STATUSES[Number(key)].label) }));
  return (
    <SelectPicker
      data={data} value={status} onChange={(v) => v && v !== status && onChange(v)} cleanable={false} searchable={false} appearance="subtle"
      size="sm" className="task-status-picker" popupClassName="acc-book-menu"
      renderValue={(value: number) => <TaskStatusPill status={value} caret />}
      renderOption={(_: unknown, item: Record<string, unknown>) => <TaskStatusPill status={Number(item.value)} />}
    />
  );
};

/** ປ້າຍຄວາມສຳຄັນ (ຕາຕະລາງບໍລິຫານເວລາ) — ຍັງບໍ່ໄດ້ຈັດ = ບໍ່ສະແດງ; hideDrop = ບໍ່ສະແດງ "ບໍ່ສຳຄັນ · ບໍ່ເລັ່ງດ່ວນ" (ໃນຕາຕະລາງ) */
export const QuadrantChip = ({ task, hideDrop }: { task: Pick<Task, 'important' | 'urgent'>; hideDrop?: boolean }) => {
  const t = useT();
  const label = useQuadrantLabel();
  const q = quadrantOf(task.important, task.urgent);
  if (!q || (hideDrop && q === 'drop')) return null;
  return (
    <span className={`acs-chip task-prio ${QUADRANTS[q].tone}`} title={t(QUADRANTS[q].action)}>
      <i className={QUADRANTS[q].icon} /> {label(task.important, task.urgent)}
    </span>
  );
};

// ---- ແບ່ງຕາມຕາຕະລາງບໍລິຫານເວລາ (ສຳຄັນ / ເລັ່ງດ່ວນ) — ໃຊ້ຮ່ວມ: ແຜນວຽກຂອງຂ້ອຍ (ວຽກ / ມອບໝາຍວຽກ ໃຊ້ໄດ້ຄືກັນ) ----
type Prioritized = Pick<Task, 'important' | 'urgent'>;
/** 4 ຊ່ອງ + ຍັງບໍ່ຈັດ */
export type QuadrantKey = Quadrant | 'none';
const QUADRANT_ORDER: Quadrant[] = ['doNow', 'schedule', 'delegate', 'drop'];
/** ສຳຄັນ / ເລັ່ງດ່ວນ ຂອງແຕ່ລະຊ່ອງ (ຊື່ "ສຳຄັນ · ເລັ່ງດ່ວນ") */
const QUADRANT_FLAGS: Record<Quadrant, [boolean, boolean]> = {
  doNow: [true, true], schedule: [true, false], delegate: [false, true], drop: [false, false],
};
export const quadrantKeyOf = (item: Prioritized): QuadrantKey => quadrantOf(item.important, item.urgent) ?? 'none';

/**
 * ກັ່ນຕາມຊ່ອງ — ທັງໝົດ + 4 ຊ່ອງ (ສະເໝີ, ໃຫ້ເຫັນໂຄງສ້າງ) + ຍັງບໍ່ຈັດ (ເມື່ອມີ), ແຕ່ລະອັນມີຈຳນວນ. ກົດຊ້ຳ = ຍົກເລີກ
 */
export const QuadrantFilter = ({ items, value, onChange }: { items: Prioritized[]; value: QuadrantKey | null; onChange: (next: QuadrantKey | null) => void }) => {
  const t = useT();
  const label = useQuadrantLabel();
  const count = (key: QuadrantKey) => items.filter((item) => quadrantKeyOf(item) === key).length;
  const none = count('none');
  return (
    <div className="acc-type-chips task-q-filter" role="tablist" aria-label={t('taskQMatrix')}>
      <button type="button" role="tab" aria-selected={!value} className={`acc-type-chip${!value ? ' is-active' : ''}`} onClick={() => onChange(null)}>
        <i className="fa-solid fa-layer-group" /> {t('all')} <em>{items.length}</em>
      </button>
      {QUADRANT_ORDER.map((q) => (
        <button key={q} type="button" role="tab" aria-selected={value === q} title={t(QUADRANTS[q].action)}
          className={`acc-type-chip task-q-chip ${QUADRANTS[q].tone}${value === q ? ' is-active' : ''}${count(q) ? '' : ' is-empty'}`}
          onClick={() => onChange(value === q ? null : q)}
        >
          <i className={QUADRANTS[q].icon} /> {label(...QUADRANT_FLAGS[q])} <em>{count(q)}</em>
        </button>
      ))}
      {(none > 0 || value === 'none') && (
        <button type="button" role="tab" aria-selected={value === 'none'} className={`acc-type-chip task-q-chip is-q0${value === 'none' ? ' is-active' : ''}`}
          onClick={() => onChange(value === 'none' ? null : 'none')}
        >
          <i className="fa-regular fa-circle" /> {t('taskQUnsorted')} <em>{none}</em>
        </button>
      )}
    </div>
  );
};

/** ວິທີສະແດງ: ບັດ ຫຼື ຕາຕະລາງ 4 ຊ່ອງ — ໃຊ້ຮ່ວມ ແຜນວຽກ / ວຽກທີ່ໄດ້ຮັບ / ວຽກທີ່ຂ້ອຍມອບໝາຍ (useSavedView + ViewSwitch) */
export type CardsOrMatrix = 'cards' | 'matrix';
export const CARDS_OR_MATRIX: ViewOption<CardsOrMatrix>[] = [
  { key: 'cards', icon: 'fa-grip', label: 'myPlanViewCards' },
  { key: 'matrix', icon: 'fa-table-cells-large', label: 'taskQMatrix' },
];

// ---- ກຳນົດເວລາ (ແຜນວຽກ / ວຽກທີ່ໄດ້ຮັບ / ວຽກທີ່ຂ້ອຍມອບໝາຍ): ກຸ່ມຕາມວັນສິ້ນສຸດ, ປ້າຍເວລາທີ່ເຫຼືອ, ແຖບເວລາ ----

/** ວິທີສະແດງ 3 ແບບ — ຕາມກຳນົດ (ຄ່າຕັ້ງຕົ້ນ, ຢູ່ກ່ອນ) / ບັດ / ຕາຕະລາງ 4 ຊ່ອງ */
export type DueView = CardsOrMatrix | 'agenda';
export const DUE_VIEWS: ViewOption<DueView>[] = [
  { key: 'agenda', icon: 'fa-list-ul', label: 'myPlanViewAgenda' },
  CARDS_OR_MATRIX[0],
  CARDS_OR_MATRIX[1],
];

/** ກຸ່ມຕາມວັນສິ້ນສຸດ — none = ບໍ່ມີກຳນົດ (ວຽກທີ່ບໍ່ໄດ້ຕັ້ງວັນສົ່ງ) */
export type DueGroup = 'late' | 'today' | 'week' | 'later' | 'none' | 'done';
const DUE_GROUPS: { key: DueGroup; label: string; icon: string }[] = [
  { key: 'late', label: 'myPlanOverdue', icon: 'fa-triangle-exclamation' },
  { key: 'today', label: 'myPlanDueToday', icon: 'fa-sun' },
  { key: 'week', label: 'myPlanDueWeek', icon: 'fa-calendar-week' },
  { key: 'later', label: 'myPlanDueLater', icon: 'fa-calendar' },
  { key: 'none', label: 'myPlanNoDue', icon: 'fa-infinity' },
  { key: 'done', label: 'myTaskDone', icon: 'fa-circle-check' },
];

/** ສິ່ງທີ່ຕ້ອງໃຊ້ຄິດເວລາ: ເລີ່ມ / ສິ້ນສຸດ (YYYY-MM-DD, null = ບໍ່ມີ), ສຳເລັດແລ້ວບໍ, % ຄວາມຄືບໜ້າ */
export type DueInput = { start: string | null; end: string | null; done: boolean; progress: number };
export type DueTiming = { group: DueGroup; text: string; elapsed: number | null; behind: boolean };

const daysBetween = (from: string, to: string) => moment(to, 'YYYY-MM-DD').diff(moment(from, 'YYYY-MM-DD'), 'days');
export const dueGroupOf = ({ end, done }: Pick<DueInput, 'end' | 'done'>, today: string): DueGroup => {
  if (done) return 'done';
  if (!end) return 'none';
  const left = daysBetween(today, end);
  return left < 0 ? 'late' : left === 0 ? 'today' : left <= 7 ? 'week' : 'later';
};

/**
 * ສະຖານະຕາມເວລາ: ຂໍ້ຄວາມ (ເກີນ 5 ມື້ / ກຳນົດມື້ນີ້ / ອີກ 3 ມື້ / ເລີ່ມອີກ 2 ມື້ / ບໍ່ມີກຳນົດ / ສຳເລັດ), ສ່ວນຂອງເວລາທີ່ຜ່ານໄປ
 * (0–1, ບໍ່ມີກຳນົດ = null) ແລະ behind = ເວລາໄປໄວກວ່າຄວາມຄືບໜ້າ 25% ຂຶ້ນໄປ (ເລີ່ມແລ້ວ, ຍັງບໍ່ສຳເລັດ, ຍັງບໍ່ເກີນ)
 */
export const useDueTiming = () => {
  const t = useT();
  return (item: DueInput, today: string): DueTiming => {
    const group = dueGroupOf(item, today);
    if (group === 'done') return { group, text: t('myTaskDone'), elapsed: 1, behind: false };
    if (!item.end) return { group, text: t('myPlanNoDue'), elapsed: null, behind: false };
    const start = item.start && item.start <= item.end ? item.start : item.end;
    const total = Math.max(1, daysBetween(start, item.end) + 1);
    const elapsed = Math.min(1, Math.max(0, (daysBetween(start, today) + 1) / total));
    const left = daysBetween(today, item.end);
    const toStart = daysBetween(today, start);
    const text = group === 'late' ? `${t('myPlanLateBy')} ${-left} ${t('myPlanDays')}`
      : group === 'today' ? t('myPlanDueToday')
        : toStart > 0 ? `${t('myPlanStartsIn')} ${toStart} ${t('myPlanDays')}`
          : `${t('myPlanLeft')} ${left} ${t('myPlanDays')}`;
    const behind = group !== 'late' && toStart <= 0 && elapsed * 100 - item.progress >= 25;
    return { group, text, elapsed, behind };
  };
};

/** ຊ່ວງວັນທີ: "26/11 – 04/12/2026", ມື້ດຽວ "04/12/2026", ບໍ່ມີ = null */
export const dueRangeText = ({ start, end }: Pick<DueInput, 'start' | 'end'>) => {
  if (!end) return start ? moment(start).format('DD/MM/YYYY') : null;
  return !start || start === end ? moment(end).format('DD/MM/YYYY') : `${moment(start).format('DD/MM')} – ${moment(end).format('DD/MM/YYYY')}`;
};

/** ປ້າຍເວລາທີ່ເຫຼືອ (ສີຕາມກຸ່ມ; ຊ້າກວ່າເວລາ = ສົ້ມ) */
export const DueBadge = ({ timing }: { timing: DueTiming }) => (
  <em className={`plan-due is-${timing.group}${timing.behind ? ' is-behind' : ''}`}>
    {timing.group === 'late' && <i className="fa-solid fa-triangle-exclamation" />} {timing.text}
  </em>
);

/** ແຖບເວລາທີ່ຜ່ານໄປ (ທຽບກັບວົງຄວາມຄືບໜ້າ) — ບໍ່ມີກຳນົດ = ບໍ່ສະແດງ */
export const TimeBar = ({ timing }: { timing: DueTiming }) => {
  const t = useT();
  if (timing.elapsed === null) return null;
  return <span className={`plan-time is-${timing.group}`} title={t('myPlanTimeBar')}><i style={{ width: `${Math.round(timing.elapsed * 100)}%` }} /></span>;
};

/** ໄອຄອນຊ່ອງຄວາມສຳຄັນ (ມຸມຂວາເທິງຂອງບັດ) — ຍັງບໍ່ຈັດ = ບໍ່ສະແດງ */
export const QuadrantIcon = ({ item }: { item: Prioritized }) => {
  const t = useT();
  const label = useQuadrantLabel();
  const q = quadrantOf(item.important, item.urgent);
  if (!q) return null;
  return <span className="plan-card-q" title={`${label(item.important, item.urgent)} — ${t(QUADRANTS[q].action)}`}><i className={QUADRANTS[q].icon} /></span>;
};
/** class ສີຂອງບັດ / ແຖວ ຕາມຊ່ອງ (ຍັງບໍ່ຈັດ = is-q0) */
export const quadrantTone = (item: Prioritized) => {
  const q = quadrantOf(item.important, item.urgent);
  return q ? QUADRANTS[q].tone : 'is-q0';
};

/**
 * ມຸມມອງ ຕາມກຳນົດ — ແຖວກະທັດຮັດ ແບ່ງກຸ່ມ ເກີນກຳນົດ / ກຳນົດມື້ນີ້ / 7 ມື້ຂ້າງໜ້າ / ຫຼັງຈາກນັ້ນ / ບໍ່ມີກຳນົດ / ສຳເລັດ,
 * ລຽງຕາມວັນສິ້ນສຸດ. dueOf = ເວລາຂອງແຕ່ລະອັນ, render = ແຖວ (ໃຊ້ <DueRow>)
 */
export const DueAgenda = <T,>({ items, today, dueOf, render, getKey }: {
  items: T[];
  today: string;
  dueOf: (item: T) => DueInput;
  render: (item: T) => ReactNode;
  getKey: (item: T) => string | number;
}) => {
  const t = useT();
  const sorted = [...items].sort((a, b) => {
    const x = dueOf(a);
    const y = dueOf(b);
    return (x.end ?? '9999').localeCompare(y.end ?? '9999') || (x.start ?? '').localeCompare(y.start ?? '');
  });
  return (
    <div className="plan-agenda">
      {DUE_GROUPS.map((g) => {
        const list = sorted.filter((item) => dueGroupOf(dueOf(item), today) === g.key);
        if (!list.length) return null;
        return (
          <section key={g.key} className={`plan-agenda-group is-${g.key}`}>
            <header><i className={`fa-solid ${g.icon}`} /> {t(g.label)} <em>{list.length}</em></header>
            <ul>{list.map((item) => <li key={getKey(item)}>{render(item)}</li>)}</ul>
          </section>
        );
      })}
    </div>
  );
};

/** ແຖວໜຶ່ງຂອງ ຕາມກຳນົດ: ວົງຄວາມຄືບໜ້າ | ຊື່ + ລາຍລະອຽດນ້ອຍ | ປ້າຍຄວາມສຳຄັນ | ວັນທີ | ເວລາທີ່ເຫຼືອ */
export const DueRow = ({ item, title, sub, extra, starred, due, today, onOpen }: {
  item: Prioritized;
  title: string;
  sub?: ReactNode;
  /** ຊ່ອງເພີ່ມກ່ອນວັນທີ (ເຊັ່ນ ຮູບຜູ້ຮັບຜິດຊອບ + ສະຖານະ ໃນໜ້າມອບໝາຍວຽກ) */
  extra?: ReactNode;
  starred?: boolean;
  due: DueInput;
  today: string;
  onOpen: () => void;
}) => {
  const label = useQuadrantLabel();
  const timing = useDueTiming()(due, today);
  const q = quadrantOf(item.important, item.urgent);
  return (
    <button type="button" className={`plan-row ${quadrantTone(item)}`} onClick={onOpen}>
      <ProgressRing value={due.progress} size={34} />
      <span className="plan-row-main">
        <b>{starred && <i className="fa-solid fa-star plan-card-star" />}{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      <span className="plan-row-q">
        {q && <span className={`acs-chip task-prio ${QUADRANTS[q].tone}`}><i className={QUADRANTS[q].icon} /> {label(item.important, item.urgent)}</span>}
      </span>
      <span className="plan-row-extra">{extra}</span>
      <span className="plan-row-date">{dueRangeText(due) ?? '—'}</span>
      <DueBadge timing={timing} />
    </button>
  );
};

/**
 * ບັດແບບດຽວກັນທຸກໜ້າ (ແຜນວຽກ, ວຽກທີ່ໄດ້ຮັບ, ວຽກທີ່ຂ້ອຍມອບໝາຍ, ມອບໝາຍວຽກ HR): ຂອບສີຕາມຊ່ອງຄວາມສຳຄັນ, ວົງຄວາມຄືບໜ້າ,
 * ຊື່ + ໄອຄອນຄວາມສຳຄັນ, ວັນທີ + ເວລາທີ່ເຫຼືອ, ແຖບເວລາ; children = ສ່ວນລຸ່ມຂອງແຕ່ລະໜ້າ (ບັນທຶກ / ຜູ້ຮັບຜິດຊອບ / ສະຖານະ…).
 * inMatrix = ໃນຊ່ອງຂອງຕາຕະລາງ 4 ຊ່ອງ (ບໍ່ສະແດງໄອຄອນຄວາມສຳຄັນ)
 */
export const DueCard = ({ item, title, due, today, inMatrix, starred, onOpen, children }: {
  item: Prioritized;
  title: string;
  due: DueInput;
  today: string;
  inMatrix?: boolean;
  starred?: boolean;
  onOpen: () => void;
  children?: ReactNode;
}) => {
  const t = useT();
  const timing = useDueTiming()(due, today);
  return (
    <button type="button" className={`plan-card ${quadrantTone(item)} is-${timing.group}`} onClick={onOpen}>
      <ProgressRing value={due.progress} />
      <span className="plan-card-body">
        <span className="plan-card-head">
          <b className="plan-card-title">{starred && <i className="fa-solid fa-star plan-card-star" />}{title}</b>
          {!inMatrix && <QuadrantIcon item={item} />}
        </span>
        <span className="plan-card-when"><span>{dueRangeText(due) ?? t('myPlanNoDue')}</span><DueBadge timing={timing} /></span>
        <TimeBar timing={timing} />
        {children}
      </span>
    </button>
  );
};

/** ເວລາຂອງວຽກ (ມຸມມອງຂອງ HR / ຜູ້ມອບໝາຍ): ເລີ່ມ (ຫຼື ວັນສ້າງ) → ກຳນົດສົ່ງ, ຄວາມຄືບໜ້າສະເລ່ຍຂອງທີມ */
export const dueOfTeamTask = (task: Task): DueInput => ({
  start: task.start_date ?? (task.createdAt ? String(task.createdAt).slice(0, 10) : null),
  end: task.due_date,
  done: task.status === TASK_DONE,
  progress: teamOf(task).progress,
});

/** ຈຳນວນລາຍການຍ່ອຍ / ໄຟລ໌ / ຄຳເຫັນ (ສ່ວນລຸ່ມຂອງບັດວຽກ) — ບໍ່ມີເລີຍ = ບໍ່ສະແດງ */
export const TaskCounts = ({ items, itemsDone, files, comments }: { items: number; itemsDone: number; files: number; comments: number }) =>
  (items || files || comments ? (
    <span className="plan-card-counts">
      {!!items && <span><i className="fa-solid fa-list-check" /> {itemsDone}/{items}</span>}
      {!!files && <span><i className="fa-solid fa-paperclip" /> {files}</span>}
      {!!comments && <span><i className="fa-regular fa-comments" /> {comments}</span>}
    </span>
  ) : null);

/** ບັດວຽກກະທັດຮັດ (ໃນຊ່ອງຂອງຕາຕະລາງ 4 ຊ່ອງ ໜ້າມອບໝາຍວຽກ): ສະຖານະ, ຊື່, ກຳນົດ, ຜູ້ຮັບຜິດຊອບ ແລະ ຄວາມຄືບໜ້າ */
export const TaskBoardCard = ({ task, onOpen }: { task: Task; onOpen: () => void }) => (
  <button type="button" className={`task-card${task.overdue && task.status !== TASK_DONE ? ' is-late' : ''}${task.status === TASK_DONE ? ' is-done' : ''}`} onClick={onOpen}>
    <span className="task-card-top">
      <TaskStatusPill status={task.status} />
      {task.project && <span className="task-project"><i style={{ background: task.project.color }} />{task.project.name}</span>}
    </span>
    <b className="task-card-title">{task.starred && <i className="fa-solid fa-star task-card-star" />}{task.title}</b>
    <span className="task-card-meta">
      <DueCell task={task} />
      <AssigneeStack assignees={task.assignees} task={task} max={4} />
    </span>
    <TeamProgress task={task} />
  </button>
);

/**
 * ຕາຕະລາງ 4 ຊ່ອງ (ສຳຄັນຢູ່ເທິງ, ເລັ່ງດ່ວນຢູ່ຊ້າຍ): ແຕ່ລະຊ່ອງ = ສີ, ເລກ I–IV, ຊື່, ສິ່ງທີ່ຄວນເຮັດ, ຈຳນວນ ແລະ ບັດ (render).
 * ທີ່ຍັງບໍ່ຈັດ ຢູ່ແຖບລຸ່ມສຸດ
 */
export const QuadrantBoard = <T extends Prioritized>({ items, render, getKey }: {
  items: T[];
  render: (item: T) => ReactNode;
  getKey: (item: T) => string | number;
}) => {
  const t = useT();
  const label = useQuadrantLabel();
  const unsorted = items.filter((item) => quadrantKeyOf(item) === 'none');
  return (
    <div className="task-board">
      <div className="task-board-grid">
        {QUADRANT_ORDER.map((q) => {
          const list = items.filter((item) => quadrantKeyOf(item) === q);
          return (
            <section key={q} className={`task-board-cell ${QUADRANTS[q].tone}`} aria-label={label(...QUADRANT_FLAGS[q])}>
              <header>
                <b className="task-board-mark">{QUADRANTS[q].roman}</b>
                <span>
                  <strong><i className={QUADRANTS[q].icon} /> {label(...QUADRANT_FLAGS[q])}</strong>
                  <small>{t(QUADRANTS[q].action)}</small>
                </span>
                <em>{list.length}</em>
              </header>
              {list.length
                ? <div className="task-board-list">{list.map((item) => <div key={getKey(item)}>{render(item)}</div>)}</div>
                : <p className="task-board-empty">{t('taskQEmpty')}</p>}
            </section>
          );
        })}
      </div>
      {unsorted.length > 0 && (
        <section className="task-board-cell is-q0 is-unsorted">
          <header>
            <b className="task-board-mark"><i className="fa-regular fa-circle" /></b>
            <span>
              <strong>{t('taskQUnsorted')}</strong>
              <small>{t('taskQNone')}</small>
            </span>
            <em>{unsorted.length}</em>
          </header>
          <div className="task-board-list is-wide">{unsorted.map((item) => <div key={getKey(item)}>{render(item)}</div>)}</div>
        </section>
      )}
    </div>
  );
};

/** ວົງຄວາມຄືບໜ້າ (SVG) — 0 = ເທົາ, 1–99 = ຟ້າ, 100 = ຂຽວ + ✓; size = ເສັ້ນຜ່ານສູນກາງ (px) */
export const ProgressRing = ({ value, size = 44 }: { value: number; size?: number }) => {
  const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  const stroke = size >= 40 ? 4 : 3;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className={`task-ring${pct >= 100 ? ' is-full' : pct ? '' : ' is-zero'}`} style={{ width: size, height: size }} role="img" aria-label={`${pct}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="task-ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle className="task-ring-value" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke}
          strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <b>{pct >= 100 ? <i className="fa-solid fa-check" /> : `${pct}`}</b>
    </span>
  );
};

/** ແຖບ % (ສີຂຽວເມື່ອ 100) + ຕົວເລກ */
export const ProgressBar = ({ value, compact }: { value: number; compact?: boolean }) => (
  <span className={`task-bar${value >= 100 ? ' is-full' : ''}${compact ? ' is-compact' : ''}`}>
    <span className="task-bar-track"><i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></span>
    <b>{value}%</b>
  </span>
);

/** ປ້າຍສະຖານະສ່ວນຂອງຕົນ — ຍັງບໍ່ເຄີຍອັບເດດ = "ຍັງບໍ່ໄດ້ລາຍງານ" */
export const PersonStatusPill = ({ status, reported = true }: { status: number; reported?: boolean }) => {
  const t = useT();
  if (!reported) return <span className="task-status is-silent"><i className="fa-regular fa-clock" /> {t('taskNotReported')}</span>;
  const meta = PERSON_STATUSES[status] ?? PERSON_STATUSES[1];
  return <span className={`task-status ${meta.tone}`}><i className={meta.icon} /> {t(meta.label)}</span>;
};

/** ເວລາອັບເດດລ່າສຸດ: ມື້ນີ້ 14:05 / ມື້ວານ 09:10 / 03/11/2026 09:10 */
export const ActiveTime = ({ value }: { value: string | null }) => {
  const t = useT();
  if (!value) return <span className="acc-gl-ref">—</span>;
  const at = moment(value);
  const day = at.isSame(moment(), 'day') ? t('today') : at.isSame(moment().subtract(1, 'day'), 'day') ? t('yesterday') : null;
  return <span className="task-active" title={at.format('DD/MM/YYYY HH:mm')}>{day ? `${day} ${at.format('HH:mm')}` : at.format('DD/MM/YYYY HH:mm')}</span>;
};

/** ຮູບຜູ້ຮັບຜິດຊອບຊ້ອນກັນ — ຫົວໜ້າວຽກຢູ່ໜ້າສຸດ ມີມົງກຸດ; ເກີນ max = +n; ຊີ້ເບິ່ງ = ລາຍຊື່ + ຄວາມຄືບໜ້າຂອງແຕ່ລະຄົນ */
export const AssigneeStack = ({ assignees, max = 5, task }: { assignees: TaskAssignee[]; max?: number; task?: Pick<Task, 'status'> }) => {
  const t = useT();
  if (!assignees.length) return <span className="acc-gl-ref">—</span>;
  const line = (a: TaskAssignee) => {
    const part = task ? partOf(task, a) : null;
    const state = !part ? '' : !part.reported ? ` — ${t('taskNotReported')}` : ` — ${t(PERSON_STATUSES[part.status].label)} ${part.progress}%`;
    return `${assigneeName(a)}${a.is_lead ? ` (${t('taskLead')})` : ''}${state}`;
  };
  return (
    <span className="task-avatars" title={assignees.map(line).join('\n')}>
      {assignees.slice(0, max).map((a) => (
        <span key={a.employee_id} className={`task-avatar${a.is_lead ? ' is-lead' : ''}${Number(a.work_status) === 2 ? ' is-resigned' : ''}`}>
          {a.is_lead && <i className="fa-solid fa-crown" />}
          <HrAvatar url={a.profile_url} name={a.first_name} size="sm" />
        </span>
      ))}
      {assignees.length > max && <em className="task-avatar-more">+{assignees.length - max}</em>}
    </span>
  );
};

/** ຄວາມຄືບໜ້າຂອງທີມ (ໃນຕາຕະລາງ): ແຖບ % ສະເລ່ຍ + ສຳເລັດກີ່ຄົນ */
export const TeamProgress = ({ task }: { task: Pick<Task, 'status' | 'assignees'> }) => {
  const t = useT();
  const team = teamOf(task);
  if (!team.total) return null;
  return (
    <span className="task-team" title={`${t('taskPersonDone')} ${team.done}/${team.total} ${t('taskPersons')}`}>
      <ProgressBar value={team.progress} compact />
      <em><i className="fa-solid fa-user-check" /> {team.done}/{team.total}</em>
    </span>
  );
};

/** ກຳນົດສົ່ງ + ຈຳນວນມື້ທີ່ເຫຼືອ / ເກີນ (ວຽກສຳເລັດແລ້ວ ບໍ່ນັບ) */
export const DueCell = ({ task }: { task: Task }) => {
  const t = useT();
  if (!task.due_date) return <span className="acc-gl-ref">—</span>;
  const due = moment(task.due_date, 'YYYY-MM-DD');
  const days = due.diff(moment().startOf('day'), 'days');
  let hint = '';
  if (task.status !== TASK_DONE) {
    if (task.overdue) hint = `${t('taskLateBy')} ${Math.max(1, -days)} ${t('days')}`;
    else hint = days === 0 ? t('today') : `${t('taskDueIn')} ${days} ${t('days')}`;
  }
  return (
    <span className={`task-due${task.overdue ? ' is-late' : ''}`}>
      {due.format('DD/MM/YYYY')}
      {hint && <small className="acc-gl-ref">{hint}</small>}
    </span>
  );
};

export const PAGE_SIZES = [10, 20, 50, 100];

/** ແຖວຂອງໜ້າປັດຈຸບັນ (ໜ້າເກີນ = ໜ້າສຸດທ້າຍ) */
export const slicePage = <T,>(list: T[], page: number, pageSize: number) => {
  const current = Math.min(page, Math.max(1, Math.ceil(list.length / pageSize)));
  const from = (current - 1) * pageSize;
  return { current, from, rows: list.slice(from, from + pageSize) };
};

/** ແບ່ງໜ້າທ້າຍຕາຕະລາງ — ສະແດງ x–y ຈາກ n, ແຖວຕໍ່ໜ້າ, ເລກໜ້າ */
export const TaskPager = ({ total, page, pageSize, onPage, onPageSize }: {
  total: number;
  page: number;
  pageSize: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) => {
  const t = useT();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize;
  return (
    <div className="task-foot">
      <span className="acc-gl-ref">{t('taskShowing')} {from + 1}–{Math.min(from + pageSize, total)} {t('taskOf')} {total}</span>
      <SelectPicker data={PAGE_SIZES.map((n) => ({ value: n, label: `${n} ${t('taskPerPage')}` }))} value={pageSize}
        onChange={(v) => { if (v) onPageSize(v); }}
        cleanable={false} searchable={false} size="sm" placement="topEnd" className="task-page-size" popupClassName="acc-book-menu"
      />
      <span className="task-pages">
        <button type="button" className="acc-gl-act" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t('previous')}><i className="fa-solid fa-chevron-left" /></button>
        {Array.from({ length: pages }, (_, i) => i + 1)
          .filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 2)
          .map((n, i, list) => (
            <span key={n}>
              {i > 0 && n - list[i - 1] > 1 && <em>…</em>}
              <button type="button" className={`acc-gl-act${n === page ? ' is-active' : ''}`} onClick={() => onPage(n)}>{n}</button>
            </span>
          ))}
        <button type="button" className="acc-gl-act" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t('next')}><i className="fa-solid fa-chevron-right" /></button>
      </span>
    </div>
  );
};

/** ປຸ່ມເລືອກ 1 ຢ່າງ (ສຳຄັນ / ເລັ່ງດ່ວນ, ສະຖານະ) */
export const TaskChoice = ({ options, value, onChange }: { options: { value: number; label: string; tone: string; icon?: string }[]; value: number; onChange: (v: number) => void }) => (
  <span className="task-choice" role="radiogroup">
    {options.map((o) => (
      <button key={o.value} type="button" role="radio" aria-checked={value === o.value}
        className={`${o.tone}${value === o.value ? ' is-active' : ''}`} onClick={() => onChange(o.value)}
      >
        {o.icon && <i className={o.icon} />} {o.label}
      </button>
    ))}
  </span>
);

/**
 * ຄວາມສຳຄັນ (ຄືກັບ app): ສຳຄັນ / ບໍ່ສຳຄັນ ແລະ ເລັ່ງດ່ວນ / ບໍ່ເລັ່ງດ່ວນ + ບອກວ່າຢູ່ຊ່ອງໃດ ແລະ ຄວນເຮັດແນວໃດ.
 * ເລືອກຂັ້ນໃດຂັ້ນໜຶ່ງ ອີກຂັ້ນເປັນ "ບໍ່…" ໄວ້ກ່ອນ; ລ້າງ = ຍັງບໍ່ໄດ້ຈັດ (ທັງສອງ null)
 */
export const QuadrantPicker = ({ important, urgent, onChange }: {
  important: boolean | null;
  urgent: boolean | null;
  onChange: (important: boolean | null, urgent: boolean | null) => void;
}) => {
  const t = useT();
  const label = useQuadrantLabel();
  const q = quadrantOf(important, urgent);
  const flagValue = (v: boolean | null) => (v === null ? -1 : Number(v));
  return (
    <div className="task-quadrant-pick">
      <div className="task-quadrant-rows">
        <TaskChoice value={flagValue(important)} onChange={(v) => onChange(v === 1, urgent ?? false)} options={[
          { value: 1, label: t('taskImportant'), tone: 'is-imp', icon: 'fa-solid fa-star' },
          { value: 0, label: t('taskNotImportant'), tone: 'is-off', icon: 'fa-regular fa-star' },
        ]} />
        <TaskChoice value={flagValue(urgent)} onChange={(v) => onChange(important ?? false, v === 1)} options={[
          { value: 1, label: t('taskUrgent'), tone: 'is-urg', icon: 'fa-solid fa-bolt' },
          { value: 0, label: t('taskNotUrgent'), tone: 'is-off', icon: 'fa-regular fa-hourglass' },
        ]} />
      </div>
      <div className={`task-quadrant${q ? ` ${QUADRANTS[q].tone}` : ''}`} aria-live="polite">
        {q ? (
          <>
            <b className="task-quadrant-mark">{QUADRANTS[q].roman}</b>
            <span className="task-quadrant-text">
              <strong>{t(QUADRANTS[q].action)}</strong>
              <small>{label(important, urgent)}</small>
            </span>
            <button type="button" onClick={() => onChange(null, null)}>{t('taskQClear')}</button>
          </>
        ) : <span className="task-quadrant-text"><small>{t('taskQNone')}</small></span>}
      </div>
    </div>
  );
};


/**
 * ແຖວລາຍການຍ່ອຍໃນຟອມ — key = ໄອດີຊົ່ວຄາວຂອງແຖວ (ໃໝ່ຍັງບໍ່ມີ _uuid); people = ຜູ້ຮັບຜິດຊອບລາຍການນີ້ (ຄົນໃນວຽກ, [] = ທັງທີມ)
 */
export type ChecklistRow = { key: number; _uuid?: number; title: string; done: boolean; people: number[] };
let checklistSeq = 0;
export const newChecklistRow = (title = '', people: number[] = []): ChecklistRow => ({ key: ++checklistSeq, title, done: false, people });
/** ຄົນທີ່ເລືອກເປັນຜູ້ຮັບຜິດຊອບລາຍການຍ່ອຍໄດ້ (= ຜູ້ຮັບຜິດຊອບຂອງວຽກ) */
export type ChecklistPerson = Pick<TaskAssignee, 'employee_id' | 'first_name' | 'last_name' | 'profile_url'>;
/** ລາຍການຍ່ອຍ → body ຂອງ API: ຜູ້ຮັບຜິດຊອບສະເພາະຄົນທີ່ຍັງຢູ່ໃນວຽກ */
export const checklistBody = (items: ChecklistRow[], assigneeIds: number[]) => items
  .filter((i) => i.title.trim())
  .map((i) => ({ _uuid: i._uuid, title: i.title.trim(), done: i.done, assignee_ids: i.people.filter((id) => assigneeIds.includes(id)) }));

/** ຮູບຜູ້ຮັບຜິດຊອບຂອງລາຍການຍ່ອຍ (ສູງສຸດ 3 + ຈຳນວນທີ່ເຫຼືອ); mine = ໄຮໄລ້ຖ້າມີຂ້ອຍ */
export const ItemPeople = ({ ids, people, meId }: { ids: number[]; people: ChecklistPerson[]; meId?: number | null }) => {
  const t = useT();
  const chosen = ids.map((id) => people.find((p) => p.employee_id === id)).filter(Boolean) as ChecklistPerson[];
  if (!chosen.length) return null;
  const mine = !!meId && ids.includes(meId);
  return (
    <span className={`task-item-people${mine ? ' is-mine' : ''}`} title={`${t('taskItemPeople')}: ${chosen.map(assigneeName).join(', ')}`}>
      {chosen.slice(0, 3).map((p) => <HrAvatar key={p.employee_id} url={p.profile_url} name={p.first_name} size="sm" />)}
      {chosen.length > 3 && <em>+{chosen.length - 3}</em>}
      <span className="task-item-people-names">
        {mine ? `${t('myMe')}${chosen.length > 1 ? ` +${chosen.length - 1}` : ''}` : chosen.length === 1 ? assigneeName(chosen[0]) : `${chosen[0].first_name} +${chosen.length - 1}`}
      </span>
    </span>
  );
};

/**
 * ປຸ່ມເລືອກຜູ້ຮັບຜິດຊອບຂອງລາຍການຍ່ອຍໜຶ່ງ — ລາຍຊື່ຄົນໃນວຽກ ຕິກໄດ້ຫຼາຍຄົນ; ບໍ່ເລືອກ = ທັງທີມ.
 * ຍັງບໍ່ມີຄົນໃນວຽກ = ກົດແລ້ວເປີດຕົວເລືອກພະນັກງານຂອງວຽກເລີຍ (onAddPeople); ມີແລ້ວ = ລາຍຊື່ + "ເພີ່ມຄົນເຂົ້າວຽກ"
 */
const ItemPeoplePicker = ({ value, people, onChange, onAddPeople }: {
  value: number[];
  people: ChecklistPerson[];
  onChange: (ids: number[]) => void;
  onAddPeople?: () => void;
}) => {
  const t = useT();
  const chosen = value.filter((id) => people.some((p) => p.employee_id === id));
  const toggle = (id: number) => onChange(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  if (!people.length) {
    return (
      <button type="button" className="task-item-people-btn" title={t('taskItemPickTaskFirst')} onClick={onAddPeople} disabled={!onAddPeople}>
        <i className="fa-solid fa-user-plus" /> <span>{t('taskItemPeopleShort')}</span>
      </button>
    );
  }
  const speaker = (
    <Popover className="task-item-people-pop" arrow={false}>
      <div className="task-item-people-head">{t('taskItemPeople')}</div>
      <button type="button" className={`task-item-people-opt${chosen.length ? '' : ' is-on'}`} onClick={() => onChange([])}>
        <i className={`fa-${chosen.length ? 'regular fa-circle' : 'solid fa-circle-dot'}`} />
        <span className="task-item-people-all"><i className="fa-solid fa-users" /></span>
        <span>{t('taskItemWholeTeam')}</span>
      </button>
      {people.map((p) => {
        const on = chosen.includes(p.employee_id);
        return (
          <button key={p.employee_id} type="button" className={`task-item-people-opt${on ? ' is-on' : ''}`} onClick={() => toggle(p.employee_id)}>
            <i className={`fa-${on ? 'solid fa-square-check' : 'regular fa-square'}`} />
            <HrAvatar url={p.profile_url} name={p.first_name} size="sm" />
            <span>{assigneeName(p)}</span>
          </button>
        );
      })}
      {onAddPeople && (
        <button type="button" className="task-item-people-opt is-add" onClick={onAddPeople}>
          <i className="fa-solid fa-plus" /> <span>{t('taskItemAddToTask')}</span>
        </button>
      )}
    </Popover>
  );
  return (
    <Whisper trigger="click" placement="bottomEnd" speaker={speaker}>
      <button type="button" className={`task-item-people-btn${chosen.length ? ' is-set' : ''}`} title={t('taskItemPeople')} aria-label={t('taskItemPeople')}>
        {chosen.length ? <ItemPeople ids={chosen} people={people} /> : <><i className="fa-solid fa-user-plus" /> <span>{t('taskItemWholeTeam')}</span></>}
      </button>
    </Whisper>
  );
};

/**
 * ແກ້ລາຍການຍ່ອຍ: ຕິກ / ພິມຊື່ / ຜູ້ຮັບຜິດຊອບ / ລຶບ ແລະ ເພີ່ມແຖວ (Enter ໃນແຖວສຸດທ້າຍ = ເພີ່ມແຖວໃໝ່) — ຟອມວຽກຂອງ HR ແລະ
 * ມອບໝາຍວຽກໃນພື້ນທີ່ຂອງຂ້ອຍ. people = ຜູ້ຮັບຜິດຊອບຂອງວຽກ (ບໍ່ສົ່ງ / ວ່າງ = ບໍ່ມີປຸ່ມເລືອກຄົນ)
 */
export const TaskChecklistEditor = ({ items, onChange, checkable = true, people = [], onAddPeople }: {
  items: ChecklistRow[];
  onChange: (items: ChecklistRow[]) => void;
  checkable?: boolean;
  people?: ChecklistPerson[];
  /** ເປີດຕົວເລືອກຜູ້ຮັບຜິດຊອບຂອງວຽກ — ມີ = ທຸກແຖວມີປຸ່ມຜູ້ຮັບຜິດຊອບສະເໝີ (ເຖິງຍັງບໍ່ມີຄົນໃນວຽກ) */
  onAddPeople?: () => void;
}) => {
  const t = useT();
  const lastInput = useRef<HTMLInputElement>(null);
  const addItem = () => {
    onChange([...items, newChecklistRow()]);
    window.setTimeout(() => lastInput.current?.focus(), 0);
  };
  const updateItem = (key: number, patch: Partial<ChecklistRow>) => onChange(items.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const onItemKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addItem();
    }
  };
  return (
    <div className="is-wide task-checklist">
      {items.map((item, index) => (
        <div key={item.key} className={`task-check-row${item.done ? ' is-done' : ''}`}>
          {checkable ? (
            <button type="button" className="task-check" aria-pressed={item.done} aria-label={t('taskDone')} onClick={() => updateItem(item.key, { done: !item.done })}>
              <i className={`fa-${item.done ? 'solid fa-square-check' : 'regular fa-square'}`} />
            </button>
          ) : <span className="task-check"><i className="fa-regular fa-square" /></span>}
          <input ref={index === items.length - 1 ? lastInput : undefined} value={item.title} maxLength={255}
            placeholder={t('taskItemPlaceholder')} onChange={(e) => updateItem(item.key, { title: e.target.value })} onKeyDown={onItemKey}
          />
          {(!!people.length || !!onAddPeople) && (
            <ItemPeoplePicker value={item.people} people={people} onAddPeople={onAddPeople} onChange={(ids) => updateItem(item.key, { people: ids })} />
          )}
          <button type="button" className="acc-gl-act is-danger" aria-label={t('delete')} title={t('delete')} onClick={() => onChange(items.filter((i) => i.key !== item.key))}>
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      ))}
      <button type="button" className="acc-rp-btn task-check-add" onClick={addItem}><i className="fa-solid fa-plus" /> {t('taskItemAdd')}</button>
    </div>
  );
};
