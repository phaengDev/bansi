import { useEffect, useState } from 'react';
import { Button, DatePicker, Form, Input, Loader, Modal, Slider } from 'rsuite';
import moment from 'moment';
import { deleteApi, getApi, postApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { useGetData } from '../hr/attendance/attendanceApi';
import {
  CARDS_OR_MATRIX, ProgressBar, ProgressRing, QuadrantBoard, QuadrantChip, QuadrantFilter, QuadrantPicker, quadrantKeyOf, type CardsOrMatrix, type QuadrantKey,
} from '../hr/task/TaskBits';
import { QUADRANTS, quadrantOf, useQuadrantLabel } from '../hr/task/taskApi';
import ViewSwitch, { useSavedView, type ViewOption } from '../../components/Elements/ViewSwitch';
import { FormStep, SettingModal } from '../account/setting/settingKit';
import { idOf, type WorkPlan, type WorkPlanPage, type WorkPlanScope } from './meApi';

const toDay = (value: Date | null) => (value ? moment(value).format('YYYY-MM-DD') : null);
const rangeText = (plan: Pick<WorkPlan, 'start_date' | 'end_date'>) => (plan.start_date === plan.end_date
  ? moment(plan.start_date).format('DD/MM/YYYY')
  : `${moment(plan.start_date).format('DD/MM')} – ${moment(plan.end_date).format('DD/MM/YYYY')}`);
const isDone = (plan: WorkPlan) => plan.done === true || Number(plan.done) === 1;

/** ສ້າງ / ແກ້ແຜນວຽກ — ຊື່ + ລາຍລະອຽດ, ຊ່ວງວັນທີ, ຄວາມສຳຄັນ (ຕາຕະລາງບໍລິຫານເວລາ) */
const PlanForm = ({ plan, onClose, onSaved }: { plan: WorkPlan | null; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const [title, setTitle] = useState(plan?.title ?? '');
  const [note, setNote] = useState(plan?.note ?? '');
  const [start, setStart] = useState<Date | null>(plan ? moment(plan.start_date).toDate() : new Date());
  const [end, setEnd] = useState<Date | null>(plan ? moment(plan.end_date).toDate() : new Date());
  const [important, setImportant] = useState<boolean | null>(plan ? plan.important : null);
  const [urgent, setUrgent] = useState<boolean | null>(plan ? plan.urgent : null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!title.trim()) return Notific.warning('myTaskTitleRequired');
    if (!start) return Notific.warning('myPickDates');
    const body = {
      title: title.trim(), note: note.trim() || null, start_date: toDay(start), end_date: toDay(end && end >= start ? end : start),
      important: important === null ? null : Number(important), urgent: urgent === null ? null : Number(urgent),
    };
    try {
      setSaving(true);
      if (plan) await putApi(`/employee/me/workplan/${idOf(plan)}`, body);
      else await postApi('/employee/me/workplan', body);
      Notific.success('saveSuccessDone');
      onSaved();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingModal title={t(plan ? 'myPlanEdit' : 'myPlanNew')} hint={t('myPlanHint')} icon="fa-calendar-week" saving={saving} onClose={onClose} onSubmit={submit}
      wide keyboard={false} className="is-steps"
    >
      <Form fluid>
        <FormStep no={1} done={!!title.trim()} title={t('myPlanStepWhat')}>
          <div className="rs-form-group is-wide">
            <label className="form-label">{t('taskName')}<span className="text-danger">*</span></label>
            <Input value={title} onChange={setTitle} maxLength={255} />
          </div>
          <div className="rs-form-group is-wide">
            <label className="form-label">{t('taskDetail')}</label>
            <Input as="textarea" rows={2} value={note} onChange={setNote} maxLength={2000} />
          </div>
        </FormStep>
        <FormStep no={2} done={!!start} title={t('myPlanStepWhen')}>
          <div className="rs-form-group">
            <label className="form-label">{t('myDateFrom')}<span className="text-danger">*</span></label>
            <DatePicker value={start} onChange={(d) => { setStart(d); if (d && end && end < d) setEnd(d); }} format="dd/MM/yyyy" oneTap block cleanable={false} />
          </div>
          <div className="rs-form-group">
            <label className="form-label">{t('myDateTo')}</label>
            <DatePicker value={end} onChange={setEnd} format="dd/MM/yyyy" oneTap block shouldDisableDate={(d) => !!start && moment(d).isBefore(start, 'day')} />
          </div>
          <div className="is-wide">
            <QuadrantPicker important={important} urgent={urgent} onChange={(i, u) => { setImportant(i); setUrgent(u); }} />
          </div>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

/** ລາຍລະອຽດແຜນ: ອັບເດດຄວາມຄືບໜ້າ (100% = ປິດແຜນ, ປິດແລ້ວອັບເດດຕ່ຳກວ່າ = ເປີດຄືນ) + ປະຫວັດ; ແກ້ໄຂ / ລຶບ */
const PlanDetail = ({ plan: initial, onClose, onEdit, onChanged }: { plan: WorkPlan; onClose: () => void; onEdit: (plan: WorkPlan) => void; onChanged: () => void }) => {
  const t = useT();
  const [plan, setPlan] = useState(initial);
  const [progress, setProgress] = useState(initial.progress);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getApi(`/employee/me/workplan/${idOf(initial)}`)
      .then((res) => alive && res.data?.data && setPlan(res.data.data))
      .catch((error) => Notific.error(getErrorMessage(error)));
    return () => {
      alive = false;
    };
  }, [initial]);

  const save = async () => {
    if (progress === plan.progress && !note.trim()) return Notific.warning('myPlanNeedChange');
    try {
      setBusy(true);
      const res = await postApi(`/employee/me/workplan/${idOf(plan)}/progress`, { progress, note: note.trim() || null });
      if (res.data?.data) setPlan(res.data.data);
      setNote('');
      Notific.success('saveSuccessDone');
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  const remove = () => Notific.confirm(`${t('myPlanDeleteConfirm')} ${plan.title}`, async () => {
    try {
      await deleteApi(`/employee/me/workplan/${idOf(plan)}`);
      Notific.success('acsDeleted');
      onChanged();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });

  return (
    <Modal open onClose={onClose} size="sm" className="acc-gl-ledger-modal my-plan-modal">
      <Modal.Header>
        <div className="acc-gl-ledger-head">
          <span className="acc-gl-group-icon acc-tone is-blue"><i className="fa-solid fa-calendar-week" /></span>
          <span>
            <Modal.Title>{plan.title}</Modal.Title>
            <small>{rangeText(plan)}</small>
          </span>
        </div>
      </Modal.Header>
      <Modal.Body>
        <div className="my-task-tags"><QuadrantChip task={plan} /><ProgressBar value={plan.progress} /></div>
        {plan.note && <p className="task-detail-text">{plan.note}</p>}
        <section className="my-task-part">
          <h6 className="task-detail-head"><i className="fa-solid fa-chart-line" /> {t('myPlanUpdate')}</h6>
          <div className="my-task-slider">
            <Slider value={progress} min={0} max={100} step={5} progress onChange={setProgress} />
            <b>{progress}%</b>
          </div>
          <Input as="textarea" rows={2} value={note} onChange={setNote} maxLength={500} placeholder={t('myTaskNotePlaceholder')} />
          <div className="my-task-part-foot">
            <small className="acc-gl-ref">{t('myPlanUpdateHint')}</small>
            <button type="button" className="acc-rp-btn is-primary" disabled={busy} onClick={save}>
              {busy ? <Loader size="xs" /> : <i className="fa-solid fa-check" />} {t('myTaskSaveProgress')}
            </button>
          </div>
        </section>
        {!!plan.updates?.length && (
          <>
            <h6 className="task-detail-head"><i className="fa-solid fa-clock-rotate-left" /> {t('taskTimeline')} <em>{plan.updates.length}</em></h6>
            <ul className="my-plan-updates">
              {[...plan.updates].reverse().map((u, i) => (
                <li key={`${u.at}-${i}`}>
                  <b>{u.progress}%</b>
                  <span>{u.note ?? (u.kind === 'create' ? t('taskLogCreate') : '—')}</span>
                  <time>{moment(u.at).format('DD/MM HH:mm')}</time>
                </li>
              ))}
            </ul>
          </>
        )}
      </Modal.Body>
      <Modal.Footer>
        <button type="button" className="acc-rp-btn is-danger hr-status-btn" onClick={remove}><i className="fa-solid fa-trash" /> {t('delete')}</button>
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{t('close')}</Button>
        <Button appearance="primary" className="acc-book-btn is-save" startIcon={<i className="fa-solid fa-pen" />} onClick={() => onEdit(plan)}>{t('edit')}</Button>
      </Modal.Footer>
    </Modal>
  );
};

/** ວິທີສະແດງແຜນ: ບັດ / ຕາມກຳນົດ (ແຖວແບ່ງກຸ່ມຕາມວັນສິ້ນສຸດ) / ຕາຕະລາງ 4 ຊ່ອງ — ຈື່ໄວ້ໃນເຄື່ອງນີ້ */
type PlanView = CardsOrMatrix | 'agenda';
const PLAN_VIEWS: ViewOption<PlanView>[] = [
  CARDS_OR_MATRIX[0],
  { key: 'agenda', icon: 'fa-list-ul', label: 'myPlanViewAgenda' },
  CARDS_OR_MATRIX[1],
];

/** ກຸ່ມຕາມວັນສິ້ນສຸດ (ມຸມມອງ ຕາມກຳນົດ) */
type DueGroup = 'late' | 'today' | 'week' | 'later' | 'done';
const DUE_GROUPS: { key: DueGroup; label: string; icon: string }[] = [
  { key: 'late', label: 'myPlanOverdue', icon: 'fa-triangle-exclamation' },
  { key: 'today', label: 'myPlanDueToday', icon: 'fa-sun' },
  { key: 'week', label: 'myPlanDueWeek', icon: 'fa-calendar-week' },
  { key: 'later', label: 'myPlanDueLater', icon: 'fa-calendar' },
  { key: 'done', label: 'myTaskDone', icon: 'fa-circle-check' },
];
const daysBetween = (from: string, to: string) => moment(to, 'YYYY-MM-DD').diff(moment(from, 'YYYY-MM-DD'), 'days');
const dueGroupOf = (plan: WorkPlan, today: string): DueGroup => {
  if (isDone(plan)) return 'done';
  const left = daysBetween(today, plan.end_date);
  return left < 0 ? 'late' : left === 0 ? 'today' : left <= 7 ? 'week' : 'later';
};

/**
 * ສະຖານະຕາມເວລາຂອງແຜນ: ຂໍ້ຄວາມ (ເກີນ 5 ມື້ / ມື້ນີ້ / ອີກ 3 ມື້ / ເລີ່ມອີກ 2 ມື້ / ສຳເລັດ) + ສ່ວນຂອງເວລາທີ່ຜ່ານໄປ (0–1)
 * ສຳລັບແຖບເວລາ — ທຽບກັບວົງຄວາມຄືບໜ້າ ເຫັນວ່າຊ້າກວ່າເວລາບໍ
 */
const usePlanTiming = () => {
  const t = useT();
  return (plan: WorkPlan, today: string) => {
    const group = dueGroupOf(plan, today);
    const total = Math.max(1, daysBetween(plan.start_date, plan.end_date) + 1);
    const elapsed = Math.min(1, Math.max(0, (daysBetween(plan.start_date, today) + 1) / total));
    const left = daysBetween(today, plan.end_date);
    const toStart = daysBetween(today, plan.start_date);
    const text = group === 'done' ? t('myTaskDone')
      : group === 'late' ? `${t('myPlanLateBy')} ${-left} ${t('myPlanDays')}`
        : group === 'today' ? t('myPlanDueToday')
          : toStart > 0 ? `${t('myPlanStartsIn')} ${toStart} ${t('myPlanDays')}`
            : `${t('myPlanLeft')} ${left} ${t('myPlanDays')}`;
    // ຊ້າກວ່າເວລາ: ເວລາຜ່ານໄປຫຼາຍກວ່າຄວາມຄືບໜ້າ 25% ຂຶ້ນໄປ (ແຜນທີ່ເລີ່ມແລ້ວ ແລະ ຍັງບໍ່ສຳເລັດ)
    const behind = group !== 'done' && group !== 'late' && toStart <= 0 && elapsed * 100 - plan.progress >= 25;
    return { group, text, elapsed: group === 'done' ? 1 : elapsed, behind };
  };
};

/**
 * ບັດແຜນ — ຂອບສີຕາມຊ່ອງຄວາມສຳຄັນ, ວົງຄວາມຄືບໜ້າ, ຊື່, ວັນທີ + ເວລາທີ່ເຫຼືອ, ແຖບເວລາທີ່ຜ່ານໄປ, ບັນທຶກຫຼ້າສຸດ.
 * ໃຊ້ທັງມຸມມອງບັດ ແລະ ໃນຊ່ອງຂອງຕາຕະລາງ (inMatrix = ບໍ່ສະແດງໄອຄອນຄວາມສຳຄັນ ເພາະຊ່ອງບອກແລ້ວ)
 */
const PlanCard = ({ plan, today, inMatrix, onOpen }: { plan: WorkPlan; today: string; inMatrix?: boolean; onOpen: () => void }) => {
  const t = useT();
  const timing = usePlanTiming()(plan, today);
  const q = quadrantOf(plan.important, plan.urgent);
  const label = useQuadrantLabel();
  return (
    <button type="button" className={`plan-card ${q ? QUADRANTS[q].tone : 'is-q0'} is-${timing.group}`} onClick={onOpen}>
      <ProgressRing value={plan.progress} />
      <span className="plan-card-body">
        <span className="plan-card-head">
          <b className="plan-card-title">{plan.title}</b>
          {!inMatrix && q && <span className="plan-card-q" title={`${label(plan.important, plan.urgent)} — ${t(QUADRANTS[q].action)}`}><i className={QUADRANTS[q].icon} /></span>}
        </span>
        <span className="plan-card-when">
          <span>{rangeText(plan)}</span>
          <em className={`plan-due is-${timing.group}${timing.behind ? ' is-behind' : ''}`}>
            {timing.group === 'late' && <i className="fa-solid fa-triangle-exclamation" />} {timing.text}
          </em>
        </span>
        <span className={`plan-time is-${timing.group}`} title={t('myPlanTimeBar')}><i style={{ width: `${Math.round(timing.elapsed * 100)}%` }} /></span>
        {plan.last_update?.note && <span className="plan-card-note"><i className="fa-regular fa-note-sticky" /> {plan.last_update.note}</span>}
      </span>
    </button>
  );
};

/** ມຸມມອງ ຕາມກຳນົດ — ແຖວກະທັດຮັດ ແບ່ງກຸ່ມ ເກີນກຳນົດ / ມື້ນີ້ / 7 ມື້ຂ້າງໜ້າ / ຫຼັງຈາກນັ້ນ / ສຳເລັດ (ລຽງຕາມວັນສິ້ນສຸດ) */
const PlanAgenda = ({ plans, today, onOpen }: { plans: WorkPlan[]; today: string; onOpen: (plan: WorkPlan) => void }) => {
  const t = useT();
  const timingOf = usePlanTiming();
  const label = useQuadrantLabel();
  const sorted = [...plans].sort((a, b) => a.end_date.localeCompare(b.end_date) || a.start_date.localeCompare(b.start_date));
  return (
    <div className="plan-agenda">
      {DUE_GROUPS.map((g) => {
        const list = sorted.filter((plan) => dueGroupOf(plan, today) === g.key);
        if (!list.length) return null;
        return (
          <section key={g.key} className={`plan-agenda-group is-${g.key}`}>
            <header><i className={`fa-solid ${g.icon}`} /> {t(g.label)} <em>{list.length}</em></header>
            <ul>
              {list.map((plan) => {
                const timing = timingOf(plan, today);
                const q = quadrantOf(plan.important, plan.urgent);
                return (
                  <li key={plan._uuid}>
                    <button type="button" className={`plan-row ${q ? QUADRANTS[q].tone : 'is-q0'}`} onClick={() => onOpen(plan)}>
                      <ProgressRing value={plan.progress} size={34} />
                      <span className="plan-row-main">
                        <b>{plan.title}</b>
                        {plan.last_update?.note && <small><i className="fa-regular fa-note-sticky" /> {plan.last_update.note}</small>}
                      </span>
                      <span className="plan-row-q">
                        {q && <span className={`acs-chip task-prio ${QUADRANTS[q].tone}`}><i className={QUADRANTS[q].icon} /> {label(plan.important, plan.urgent)}</span>}
                      </span>
                      <span className="plan-row-date">{rangeText(plan)}</span>
                      <em className={`plan-due is-${timing.group}${timing.behind ? ' is-behind' : ''}`}>{timing.text}</em>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
};

/**
 * ແຜນວຽກຂອງຂ້ອຍ (ຄືໃນ app) — ກຳລັງເຮັດ / ຈະມາເຖິງ / ສຳເລັດແລ້ວ, ເກີນກຳນົດ = ສີແດງ; ກັ່ນຕາມຄວາມສຳຄັນ (ສຳຄັນ / ເລັ່ງດ່ວນ)
 * ແລະ ເບິ່ງເປັນຕາຕະລາງ 4 ຊ່ອງໄດ້; ສ້າງ, ອັບເດດຄວາມຄືບໜ້າ, ແກ້, ລຶບ
 */
const MyWorkPlans = () => {
  const t = useT();
  const [scope, setScope] = useState<WorkPlanScope>('active');
  const [quadrant, setQuadrant] = useState<QuadrantKey | null>(null);
  const [view, setView] = useSavedView<PlanView>('myPlanView', PLAN_VIEWS, 'cards');
  const [viewing, setViewing] = useState<WorkPlan | null>(null);
  const [editing, setEditing] = useState<WorkPlan | null | 'new'>(null);
  const { data, loading, reload } = useGetData<WorkPlanPage>('/employee/me/workplan', { scope });
  const shown = (data?.data ?? []).filter((plan) => !quadrant || quadrantKeyOf(plan) === quadrant);
  const tabs: { key: WorkPlanScope; label: string }[] = [
    { key: 'active', label: 'myPlanActive' },
    { key: 'upcoming', label: 'myPlanUpcoming' },
    { key: 'history', label: 'myPlanHistory' },
  ];

  return (
    <div className="acc-rp att-page my-page">
      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          <div className="acc-type-segment" role="tablist">
            {tabs.map((tab) => (
              <button key={tab.key} type="button" role="tab" aria-selected={scope === tab.key} className={scope === tab.key ? 'is-active' : ''} onClick={() => setScope(tab.key)}>
                {t(tab.label)} {data && <em>{data.counts[tab.key]}</em>}
              </button>
            ))}
          </div>
          {!!data?.counts.overdue && <span className="att-state is-absent"><i className="fa-solid fa-triangle-exclamation" /> {t('myPlanOverdue')} {data.counts.overdue}</span>}
          <div className="acc-rp-actions">
            <ViewSwitch views={PLAN_VIEWS} value={view} onChange={setView} label="taskViewLabel" />
            <button type="button" className="acc-rp-btn" onClick={reload} disabled={loading}><i className="fa-solid fa-rotate-right" /></button>
            <button type="button" className="acc-rp-btn is-primary" onClick={() => setEditing('new')}><i className="fa-solid fa-plus" /> {t('myPlanNew')}</button>
          </div>
        </div>
        {/* ແບ່ງຕາມຄວາມສຳຄັນ — ມຸມມອງຕາຕະລາງແບ່ງຊ່ອງໃຫ້ແລ້ວ ຈຶ່ງບໍ່ສະແດງ */}
        {view !== 'matrix' && !!data?.data.length && <QuadrantFilter items={data.data} value={quadrant} onChange={setQuadrant} />}
      </div>

      {!data ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : !data.data.length ? (
        <div className="acc-class-empty"><i className="fa-solid fa-calendar-week" /><p>{t('myNoPlans')}</p></div>
      ) : view === 'matrix' ? (
        <div className={loading ? 'is-refreshing' : ''}>
          <QuadrantBoard items={data.data} getKey={(plan) => plan._uuid}
            render={(plan) => <PlanCard plan={plan} today={data.today} inMatrix onOpen={() => setViewing(plan)} />}
          />
        </div>
      ) : view === 'agenda' ? (
        <div className={loading ? 'is-refreshing' : ''}>
          <PlanAgenda plans={shown} today={data.today} onOpen={setViewing} />
          {!shown.length && <p className="task-board-empty"><i className="fa-regular fa-folder-open" /> {t('taskQEmpty')}</p>}
        </div>
      ) : (
        <div className={`plan-cards${loading ? ' is-refreshing' : ''}`}>
          {shown.map((plan) => <PlanCard key={plan._uuid} plan={plan} today={data.today} onOpen={() => setViewing(plan)} />)}
          {!shown.length && <p className="task-board-empty is-wide"><i className="fa-regular fa-folder-open" /> {t('taskQEmpty')}</p>}
        </div>
      )}

      {viewing && <PlanDetail plan={viewing} onClose={() => setViewing(null)} onChanged={reload} onEdit={(plan) => { setViewing(null); setEditing(plan); }} />}
      {editing && <PlanForm plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  );
};

export default MyWorkPlans;
