import { useEffect, useMemo, useState } from 'react';
import { DatePicker, Form, Input, Loader } from 'rsuite';
import moment from 'moment';
import { postApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import ViewSwitch, { useSavedView } from '../../components/Elements/ViewSwitch';
import { HrAvatar } from '../hr/hrKit';
import { useGetData } from '../hr/attendance/attendanceApi';
import {
  AssigneeStack, DUE_VIEWS, DueAgenda, DueCard, DueRow, PersonStatusPill, QuadrantBoard, QuadrantFilter, QuadrantPicker, TaskChecklistEditor,
  TaskCounts, TaskStatusPill, checklistBody, quadrantKeyOf, type ChecklistRow, type DueInput, type DueView, type QuadrantKey,
} from '../hr/task/TaskBits';
import TaskAssigneePicker from '../hr/task/TaskAssigneePicker';
import { PERSON_DONE, TASK_DONE, assigneeName, partOf, teamOf, type TaskPerson } from '../hr/task/taskApi';
import { FormStep, SettingModal } from '../account/setting/settingKit';
import { useMyEmployee } from '../account/accountMenus';
import MyTaskDetail from './MyTaskDetail';
import { FollowTag, FollowerSwitch } from './MyTaskFollower';
import type { MyBoss, MyIntent, MyOpen, MyTask, MyTasksData, MyTeamMember } from './meApi';

type Filter = 'open' | 'done' | 'all';
const toDay = (value: Date | null) => (value ? moment(value).format('YYYY-MM-DD') : null);

/** ລູກທີມ → ຄົນໃນຕົວເລືອກຜູ້ຮັບຜິດຊອບ (API ສົ່ງພະແນກເປັນຊື່ → ໃຫ້ເລກລຳດັບຂອງຊື່ເປັນ id ສຳລັບຕົວກັ່ນ) */
const toPeople = (team: MyTeamMember[]): TaskPerson[] => {
  const deptIds = new Map([...new Set(team.map((m) => m.department).filter(Boolean) as string[])].map((name, i) => [name, i + 1]));
  return team.map((m) => ({
    employee_id: m._uuid,
    emp_code: m.emp_code,
    first_name: m.first_name,
    last_name: m.last_name,
    profile_url: m.profile_url,
    department: m.department ? { _uuid: deptIds.get(m.department)!, depart_name: m.department } : null,
    branch: m.branch ?? null,
  }));
};

/**
 * ມອບໝາຍວຽກໃຫ້ລູກທີມ 4 ຂັ້ນ — ວຽກ (ຊື່ + ລາຍລະອຽດ), ຄວາມສຳຄັນ + ກຳນົດ, ຜູ້ຮັບຜິດຊອບ (ສະເພາະລູກທີມຕາມໂຄງຮ່າງ, ມົງກຸດ = ຫົວໜ້າວຽກ;
 * ມີຫົວໜ້າ = ເລືອກໃຫ້ຫົວໜ້າຂັ້ນ 1 ຂອງຂ້ອຍຕິດຕາມນຳໄດ້), ລາຍການຍ່ອຍ → POST /task/me/assigned (ແຈ້ງເຕືອນຜູ້ຮັບຜິດຊອບ + ຜູ້ຕິດຕາມທັນທີ)
 */
const AssignForm = ({ team, boss, onClose, onSaved }: { team: MyTeamMember[]; boss: MyBoss | null; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const people = useMemo(() => toPeople(team), [team]);
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [important, setImportant] = useState<boolean | null>(true);
  const [urgent, setUrgent] = useState<boolean | null>(false);
  const [start, setStart] = useState<Date | null>(new Date());
  const [due, setDue] = useState<Date | null>(null);
  const [ids, setIds] = useState<number[]>([]);
  const [leadId, setLeadId] = useState<number | null>(null);
  const [items, setItems] = useState<ChecklistRow[]>([]);
  const [picking, setPicking] = useState(false);
  const [followBoss, setFollowBoss] = useState(false);
  const [saving, setSaving] = useState(false);
  const lead = leadId && ids.includes(leadId) ? leadId : ids[0] ?? null;

  const submit = async () => {
    if (!title.trim()) return Notific.warning('myTaskTitleRequired');
    if (!ids.length) return Notific.warning('myTaskPickPeople');
    try {
      setSaving(true);
      const res = await postApi('/task/me/assigned', {
        title: title.trim(), detail: detail.trim() || null, important, urgent,
        start_date: toDay(start), due_date: toDay(due), assignee_ids: ids, lead_id: lead,
        items: checklistBody(items, ids).map(({ title, assignee_ids }) => ({ title, assignee_ids })),
        ...(followBoss && boss ? { follow_boss: true } : {}),
      });
      Notific.success(res.data?.message ?? 'saveSuccessDone');
      onSaved();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SettingModal title={t('myTaskAssign')} hint={t('myTaskAssignHint')} icon="fa-list-check" saving={saving} onClose={onClose} onSubmit={submit}
        wide keyboard={false} className="is-steps" submit={{ label: t('myTaskAssignSend'), icon: 'fa-paper-plane' }}
      >
        <Form fluid>
          <FormStep no={1} done={!!title.trim()} title={t('myTaskStepWhat')}>
            <div className="rs-form-group is-wide">
              <label className="form-label">{t('taskName')}<span className="text-danger">*</span></label>
              <Input value={title} onChange={setTitle} maxLength={255} />
            </div>
            <div className="rs-form-group is-wide">
              <label className="form-label">{t('taskDetail')}</label>
              <Input as="textarea" rows={3} value={detail} onChange={setDetail} maxLength={5000} />
            </div>
          </FormStep>
          <FormStep no={2} done={!!due} title={t('myTaskStepWhen')}>
            <div className="is-wide">
              <QuadrantPicker important={important} urgent={urgent} onChange={(i, u) => { setImportant(i); setUrgent(u); }} />
            </div>
            <div className="rs-form-group">
              <label className="form-label">{t('taskStart')}</label>
              <DatePicker value={start} onChange={setStart} format="dd/MM/yyyy" oneTap block />
            </div>
            <div className="rs-form-group">
              <label className="form-label">{t('taskDue')}</label>
              <DatePicker value={due} onChange={setDue} format="dd/MM/yyyy" oneTap block shouldDisableDate={(d) => !!start && moment(d).isBefore(start, 'day')} />
            </div>
          </FormStep>
          <FormStep no={3} done={!!ids.length} title={t('taskAssignees')} hint={t('myTaskTeamOnly')}
            note={ids.length ? <><i className="fa-solid fa-users" /> {ids.length}</> : undefined}
          >
            <div className="is-wide my-assignees">
              {ids.map((id) => {
                const p = people.find((x) => x.employee_id === id);
                if (!p) return null;
                return (
                  <button key={id} type="button" className={`my-assignee${lead === id ? ' is-lead' : ''}`} title={t('taskLeadHint')} onClick={() => setLeadId(id)}>
                    {lead === id && <i className="fa-solid fa-crown" />}
                    <HrAvatar url={p.profile_url} name={p.first_name} size="sm" />
                    <span>{p.first_name} {p.last_name ?? ''}</span>
                  </button>
                );
              })}
              <button type="button" className="my-file-add" onClick={() => setPicking(true)}>
                <i className="fa-solid fa-user-plus" /> {t('myTaskPickPeople')}
              </button>
            </div>
            {boss && (
              <div className="is-wide my-follower-field">
                <label className="form-label">{t('myTaskFollowerOptional')}</label>
                <FollowerSwitch name={[boss.first_name, boss.last_name].filter(Boolean).join(' ')} photo={boss.profile_url}
                  caption={[t('myTaskYourBoss'), boss.position].filter(Boolean).join(' · ')} checked={followBoss} onChange={setFollowBoss}
                />
                <small className="pay-field-hint">{t('myTaskFollowBossHint')}</small>
              </div>
            )}
          </FormStep>
          <FormStep no={4} done={items.some((i) => i.title.trim())} title={t('taskChecklist')}>
            <TaskChecklistEditor items={items} onChange={setItems} checkable={false} onAddPeople={() => setPicking(true)}
              people={ids.map((id) => people.find((p) => p.employee_id === id)).filter((p): p is (typeof people)[number] => !!p)}
            />
            <small className="is-wide pay-field-hint">{t('taskItemPeopleHint')}</small>
          </FormStep>
        </Form>
      </SettingModal>
      {picking && (
        <TaskAssigneePicker people={people} value={ids} lead={lead} onChange={setIds} onLead={setLeadId} onClose={() => setPicking(false)} />
      )}
    </>
  );
};

/**
 * ວຽກຂອງຂ້ອຍ — received: ວຽກທີ່ໄດ້ຮັບມອບໝາຍ (ສ່ວນຂອງຕົນ + ຄວາມຄືບໜ້າ); assigned: ວຽກທີ່ຂ້ອຍມອບໝາຍໃຫ້ລູກທີມ (ຄວາມຄືບໜ້າຂອງທີມ,
 * ມອບໝາຍໃໝ່ໄດ້ ຖ້າມີລູກທີມ). ກົດບັດ = ລາຍລະອຽດ (ອັບເດດ, ລາຍການຍ່ອຍ, ເອກະສານ, ຄອມເມັນ)
 */
type Mode = 'received' | 'assigned';

/**
 * ເວລາຂອງວຽກ: ເລີ່ມ (ວັນເລີ່ມ ຫຼື ວັນສ້າງ) → ກຳນົດສົ່ງ; ຄວາມຄືບໜ້າ = ສ່ວນຂອງຂ້ອຍ (ວຽກທີ່ໄດ້ຮັບ) ຫຼື ສະເລ່ຍຂອງທີມ
 * (ວຽກທີ່ຂ້ອຍມອບໝາຍ); ສຳເລັດ = ວຽກປິດແລ້ວ ຫຼື ສ່ວນຂອງຂ້ອຍສຳເລັດແລ້ວ
 */
const dueOfTask = (task: MyTask, mode: Mode, meId: number): DueInput => {
  const mine = mode === 'received' ? task.assignees.find((a) => a.employee_id === meId) : null;
  const part = mine ? partOf(task, mine) : null;
  return {
    start: task.start_date ?? (task.createdAt ? String(task.createdAt).slice(0, 10) : null),
    end: task.due_date,
    done: task.status === TASK_DONE || part?.status === PERSON_DONE,
    progress: part ? part.progress : teamOf(task).progress,
  };
};

/** ຜູ້ມອບໝາຍ (ວຽກທີ່ໄດ້ຮັບ) ຫຼື ຊື່ຜູ້ຮັບຜິດຊອບ (ວຽກທີ່ຂ້ອຍມອບໝາຍ; ວຽກທີ່ຕິດຕາມ = "ຜູ້ມອບໝາຍ → ຜູ້ຮັບຜິດຊອບ") — ແຖວນ້ອຍຂອງ ຕາມກຳນົດ */
const whoText = (task: MyTask, mode: Mode, followed = false, followLabel = '') => {
  if (mode === 'received') return task.assigned_by?.name ?? null;
  const people = task.assignees.slice(0, 3).map((a) => assigneeName(a)).join(', ') + (task.assignees.length > 3 ? ` +${task.assignees.length - 3}` : '');
  return followed ? [followLabel, task.assigned_by ? `${task.assigned_by.name} → ${people}` : people].filter(Boolean).join(' · ') : people;
};

/**
 * ບັດວຽກ (ບັດແບບດຽວກັນທຸກໜ້າ — TaskBits.DueCard) + ຜູ້ມອບໝາຍ (ວຽກທີ່ໄດ້ຮັບ) / ຜູ້ຮັບຜິດຊອບ (ວຽກທີ່ຂ້ອຍມອບໝາຍ),
 * ສະຖານະສ່ວນຂອງຂ້ອຍ / ຂອງວຽກ ແລະ ຈຳນວນລາຍການຍ່ອຍ / ໄຟລ໌ / ຄຳເຫັນ
 */
const TaskCard = ({ task, mode, meId, today, inMatrix, followed, onOpen }: {
  task: MyTask; mode: Mode; meId: number; today: string; inMatrix?: boolean;
  /** ວຽກທີ່ລູກທີມມອບໝາຍ ແລະ ໃຫ້ຂ້ອຍຕິດຕາມ */
  followed?: boolean;
  onOpen: () => void;
}) => {
  const t = useT();
  const mine = task.assignees.find((a) => a.employee_id === meId);
  const part = mode === 'received' && mine ? partOf(task, mine) : null;
  return (
    <DueCard item={task} title={task.title} due={dueOfTask(task, mode, meId)} today={today} inMatrix={inMatrix} onOpen={onOpen}>
      {followed && (
        <span className="plan-card-foot">
          <FollowTag />
          {task.assigned_by && <span className="my-task-by"><HrAvatar url={task.assigned_by.profile_url} name={task.assigned_by.name} size="sm" /> {task.assigned_by.name}</span>}
        </span>
      )}
      <span className="plan-card-foot">
        {mode === 'received'
          ? task.assigned_by && <span className="my-task-by"><HrAvatar url={task.assigned_by.profile_url} name={task.assigned_by.name} size="sm" /> {task.assigned_by.name}</span>
          : <AssigneeStack assignees={task.assignees} task={task} max={4} />}
        {/* ວຽກທີ່ຂ້ອຍມອບໝາຍ ແລະ ມີຫົວໜ້າຕິດຕາມ */}
        {!followed && mode === 'assigned' && task.follower && (
          <span className="my-follow-mini" title={`${t('myTaskFollower')}: ${task.follower.name}`}><i className="fa-solid fa-eye" /></span>
        )}
        {part ? <PersonStatusPill status={part.status} reported={part.reported} /> : <TaskStatusPill status={task.status} />}
      </span>
      <TaskCounts items={task.items?.length ?? task.items_total} itemsDone={task.items?.filter((i) => i.done).length ?? task.items_done}
        files={task.files?.length ?? task.files_total} comments={task.comments_total}
      />
    </DueCard>
  );
};

const MyTasks = ({ mode, intent, onIntentDone, onOpen }: {
  mode: 'received' | 'assigned';
  /** open = ເປີດວຽກ id (ຈາກແຈ້ງເຕືອນ) — ບໍ່ຢູ່ໃນວຽກທີ່ໄດ້ຮັບ = ລອງວຽກທີ່ຂ້ອຍມອບໝາຍ */
  intent?: MyIntent | null;
  onIntentDone?: () => void;
  onOpen?: MyOpen;
}) => {
  const t = useT();
  const me = useMyEmployee();
  const [filter, setFilter] = useState<Filter>('open');
  const [quadrant, setQuadrant] = useState<QuadrantKey | null>(null);
  // ຕາມກຳນົດ = ຄ່າຕັ້ງຕົ້ນ (key ໃໝ່ — ຄ່າທີ່ຈື່ໄວ້ກ່ອນມີມຸມມອງນີ້ບໍ່ໃຊ້)
  const [view, setView] = useSavedView<DueView>('myTaskView2', DUE_VIEWS, 'agenda');
  const [viewing, setViewing] = useState<MyTask | null>(null);
  const [assigning, setAssigning] = useState(false);
  const { data, loading, reload } = useGetData<MyTasksData>(mode === 'received' ? '/task/me' : '/task/me/assigned');

  useEffect(() => {
    if (intent?.action !== 'open' || !data) return;
    const task = [...data.data, ...(data.following ?? [])].find((row) => row._uuid === intent.id);
    onIntentDone?.();
    if (task) setViewing(task);
    else if (mode === 'received' && onOpen) onOpen('assigned', intent);
    else Notific.warning('myTaskNotFound');
  }, [intent, data, mode, onIntentDone, onOpen]);
  const meId = Number(me?._uuid) || 0;
  const team = data?.team ?? [];
  // ວຽກທີ່ຂ້ອຍມອບໝາຍ + ວຽກທີ່ລູກທີມມອບໝາຍ ແລະ ໃຫ້ຂ້ອຍຕິດຕາມ (ບໍ່ຊ້ຳ)
  const followIds = useMemo(() => {
    const own = new Set((data?.data ?? []).map((r) => r._uuid));
    return new Set((data?.following ?? []).map((r) => r._uuid).filter((id) => !own.has(id)));
  }, [data]);
  const all = useMemo(() => [...(data?.data ?? []), ...(data?.following ?? []).filter((r) => followIds.has(r._uuid))], [data, followIds]);

  const rows = all.filter((r) => (filter === 'all' ? true : filter === 'done' ? r.status === TASK_DONE : r.status !== TASK_DONE));
  // ກັ່ນຕາມຄວາມສຳຄັນ — ບັດ ແລະ ຕາມກຳນົດ (ຕາຕະລາງ 4 ຊ່ອງແບ່ງໃຫ້ແລ້ວ)
  const shown = view !== 'matrix' && quadrant ? rows.filter((r) => quadrantKeyOf(r) === quadrant) : rows;
  const today = data?.today ?? moment().format('YYYY-MM-DD');
  const counts = {
    open: all.filter((r) => r.status !== TASK_DONE).length,
    done: all.filter((r) => r.status === TASK_DONE).length,
    all: all.length,
  };

  return (
    <div className="acc-rp att-page my-page">
      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          <div className="acc-type-segment" role="tablist">
            {(['open', 'done', 'all'] as Filter[]).map((key) => (
              <button key={key} type="button" role="tab" aria-selected={filter === key} className={filter === key ? 'is-active' : ''} onClick={() => setFilter(key)}>
                {t(key === 'open' ? 'myTaskOpen' : key === 'done' ? 'myTaskDone' : 'all')} <em>{counts[key]}</em>
              </button>
            ))}
          </div>
          <div className="acc-rp-actions">
            <ViewSwitch views={DUE_VIEWS} value={view} onChange={setView} label="taskViewLabel" />
            <button type="button" className="acc-rp-btn" onClick={reload} disabled={loading}><i className="fa-solid fa-rotate-right" /></button>
            {mode === 'assigned' && (
              <button type="button" className="acc-rp-btn is-primary" disabled={!team.length} title={team.length ? undefined : t('myTaskNoTeam')} onClick={() => setAssigning(true)}>
                <i className="fa-solid fa-plus" /> {t('myTaskAssign')}
              </button>
            )}
          </div>
        </div>
        {view !== 'matrix' && !!rows.length && <QuadrantFilter items={rows} value={quadrant} onChange={setQuadrant} />}
      </div>
      {mode === 'assigned' && data && !team.length && <p className="acc-bg-note"><i className="fa-solid fa-circle-info" /> {t('myTaskNoTeam')}</p>}

      {!data ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : !rows.length ? (
        <div className="acc-class-empty"><i className="fa-solid fa-list-check" /><p>{t(mode === 'received' ? 'myNoTasks' : 'myNoAssigned')}</p></div>
      ) : view === 'matrix' ? (
        <div className={loading ? 'is-refreshing' : ''}>
          <QuadrantBoard items={rows} getKey={(task) => task._uuid}
            render={(task) => <TaskCard task={task} mode={mode} meId={meId} today={today} inMatrix followed={followIds.has(task._uuid)} onOpen={() => setViewing(task)} />}
          />
        </div>
      ) : view === 'agenda' ? (
        <div className={loading ? 'is-refreshing' : ''}>
          <DueAgenda items={shown} today={today} dueOf={(task) => dueOfTask(task, mode, meId)} getKey={(task) => task._uuid}
            render={(task) => (
              <DueRow item={task} title={task.title} due={dueOfTask(task, mode, meId)} today={today} onOpen={() => setViewing(task)}
                sub={whoText(task, mode, followIds.has(task._uuid)) && (
                  <><i className={`fa-solid ${mode === 'received' ? 'fa-user-pen' : followIds.has(task._uuid) ? 'fa-eye' : 'fa-user-group'}`} /> {whoText(task, mode, followIds.has(task._uuid), t('myTaskFollowing'))}</>
                )}
              />
            )}
          />
          {!shown.length && <p className="task-board-empty"><i className="fa-regular fa-folder-open" /> {t('taskQEmpty')}</p>}
        </div>
      ) : (
        <div className={`plan-cards${loading ? ' is-refreshing' : ''}`}>
          {shown.map((task) => <TaskCard key={task._uuid} task={task} mode={mode} meId={meId} today={today} followed={followIds.has(task._uuid)} onOpen={() => setViewing(task)} />)}
          {!shown.length && <p className="task-board-empty is-wide"><i className="fa-regular fa-folder-open" /> {t('taskQEmpty')}</p>}
        </div>
      )}

      {viewing && (
        <MyTaskDetail task={viewing} mode={mode === 'assigned' && followIds.has(viewing._uuid) ? 'follow' : mode} meId={meId}
          boss={data?.boss ?? null} onClose={() => setViewing(null)} onChanged={reload}
        />
      )}
      {assigning && <AssignForm team={team} boss={data?.boss ?? null} onClose={() => setAssigning(false)} onSaved={reload} />}
    </div>
  );
};

export default MyTasks;
