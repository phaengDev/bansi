import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, Modal } from 'rsuite';
import moment from 'moment';
import { deleteApi, getApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { HrAvatar } from '../hrKit';
import { docIcon, downloadWithAuth, fileSizeText } from '../hrApi';
import { TaskCommentThread } from './TaskComments';
import { ActiveTime, DueCell, ItemPeople, PersonStatusPill, ProgressBar, QuadrantChip, TaskStatusPill, TaskStatusSelect } from './TaskBits';
import { PERSON_STATUSES, TASK_STATUSES, assigneeName, idOf, mayManage, partOf, teamOf, type Task, type TaskComment, type TaskLog } from './taskApi';

const stamp = (value: string) => moment(value).format('DD/MM/YYYY HH:mm');

const sameDay = (a: string, b: string) => moment(a).isSame(b, 'day');
/** ທຸກລາຍການໃນກຸ່ມຢູ່ມື້ດຽວກັນບໍ */
const oneDay = (group: TaskLog[]) => group.every((log) => sameDay(log.createdAt, group[0].createdAt));
const logAuthor = (log: TaskLog) => `${log.author_employee_id ?? ''}|${log.author_name}`;

/**
 * ໄທມ໌ໄລນ໌ຂອງແຕ່ລະຄົນ ຮວມເປັນກຸ່ມດຽວ (ທຸກມື້, ເຖິງມີຄົນອື່ນຄັ່ນກາງ) — ເບິ່ງງ່າຍວ່າໃຜອັບເດດຫຍັງແດ່.
 * ຄົນທີ່ເຄື່ອນໄຫວລ່າສຸດຢູ່ເທິງ; ໃນກຸ່ມ ໃໝ່ → ເກົ່າ
 */
const groupLogs = (logs: TaskLog[]) => {
  const groups = new Map<string, TaskLog[]>();
  for (const log of logs) {
    const list = groups.get(logAuthor(log));
    if (list) list.push(log);
    else groups.set(logAuthor(log), [log]);
  }
  return [...groups.values()];
};

/** ຫົວຂໍ້ຂອງແຕ່ລະ action ໃນໄທມ໌ໄລນ໌ */
const LOG_LABELS: Record<string, string> = {
  create: 'taskLogCreate',
  update: 'taskLogUpdate',
  item_done: 'taskLogItemDone',
  item_undone: 'taskLogItemUndone',
  file_add: 'taskLogFileAdd',
  file_del: 'taskLogFileDel',
  archive: 'taskArchive',
  unarchive: 'taskUnarchive',
  progress: 'taskLogProgress',
};

/** ຊື່ຊ່ອງທີ່ແກ້ (action update) */
const FIELD_LABELS: Record<string, string> = {
  title: 'taskName',
  detail: 'taskDetail',
  project: 'taskProject',
  priority: 'taskPriority',
  start_date: 'taskStart',
  due_date: 'taskDue',
  status: 'status',
  assignees: 'taskAssignees',
  items: 'taskChecklist',
  follower: 'myTaskFollower',
};

/** ໄທມ໌ໄລນ໌ ໃໝ່ → ເກົ່າ; ຜູ້ເຮັດທີ່ເປັນຫົວໜ້າວຽກ ມີມົງກຸດ */
const TaskTimeline = ({ logs, leadId }: { logs: TaskLog[]; leadId?: number }) => {
  const t = useT();
  const [open, setOpen] = useState(true);
  const detailOf = (log: TaskLog) => {
    // ອັບເດດຄວາມຄືບໜ້າ (app): status = ສະຖານະສ່ວນຂອງຕົນ, note = %
    if (log.action === 'progress') return `${t(PERSON_STATUSES[log.status ?? 1]?.label ?? 'taskPersonTodo')} · ${log.note ?? 0}%`;
    if (log.action !== 'update') return log.note;
    const fields = log.fields.map((field) => (field === 'status' && log.status && TASK_STATUSES[log.status]
      ? `${t('status')} (${t(TASK_STATUSES[log.status].label)})`
      : t(FIELD_LABELS[field] ?? field)));
    return `${t('taskLogEdited')} ${fields.join(', ')}`;
  };
  return (
    <>
      <div className="task-timeline-head">
        <h6 className="task-detail-head"><i className="fa-solid fa-clock-rotate-left" /> {t('taskTimeline')} <em>{logs.length}</em></h6>
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{t(open ? 'taskTimelineHide' : 'taskTimelineShow')}</button>
      </div>
      {open && (
        <ol className="task-timeline">
          {groupLogs(logs).map((group, index) => {
            const [log] = group;
            const avatar = (
              <span className="task-avatar">
                {log.author_employee_id !== null && log.author_employee_id === leadId && <i className="fa-solid fa-crown" />}
                <HrAvatar url={log.author_photo} name={log.author_name} />
              </span>
            );
            return (
              <li key={`${log._uuid}-${log.createdAt}`} className={index === 0 ? 'is-latest' : ''}>
                {group.length === 1 ? (
                  <div className="task-timeline-card">
                    {avatar}
                    <span className="task-timeline-body">
                      <em>{t(LOG_LABELS[log.action] ?? log.action)}</em>
                      <b>{log.author_name}</b>
                      {detailOf(log) && <small>{detailOf(log)}</small>}
                    </span>
                    <time>{stamp(log.createdAt)}</time>
                  </div>
                ) : (
                  // ຄົນດຽວກັນເຮັດຫຼາຍຢ່າງ — ຊື່ເທື່ອດຽວ ແລ້ວລາຍການສິ່ງທີ່ເຮັດ. ທຸກອັນມື້ດຽວກັນ = ວັນທີຢູ່ຫົວບັດ, ແຕ່ລະແຖວມີແຕ່ເວລາ;
                  // ຫຼາຍມື້ = ຫົວບັດເປັນຊ່ວງວັນທີ, ທຸກແຖວມີວັນທີ + ເວລາ
                  <div className="task-timeline-card is-group">
                    {avatar}
                    <span className="task-timeline-body">
                      <span className="task-timeline-who">
                        <b>{log.author_name}</b>
                        <span className="task-timeline-count">{group.length} {t('taskLogTimes')}</span>
                        <time>{oneDay(group) ? moment(log.createdAt).format('DD/MM/YYYY') : `${moment(group[group.length - 1].createdAt).format('DD/MM/YYYY')} – ${moment(log.createdAt).format('DD/MM/YYYY')}`}</time>
                      </span>
                      <ul className="task-timeline-steps">
                        {group.map((step) => {
                          const detail = detailOf(step);
                          return (
                            <li key={`${step._uuid}-${step.createdAt}`}>
                              <span>
                                <em>{t(LOG_LABELS[step.action] ?? step.action)}</em>
                                {detail && <small>{detail}</small>}
                              </span>
                              <time>{moment(step.createdAt).format(oneDay(group) ? 'HH:mm' : 'DD/MM/YYYY HH:mm')}</time>
                            </li>
                          );
                        })}
                      </ul>
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
};

/**
 * ລາຍລະອຽດວຽກ (ກົດແຖວໃນລາຍການ) — ຂໍ້ມູນ, ຜູ້ຮັບຜິດຊອບ, ລາຍການຍ່ອຍ, ເອກະສານ, ໄທມ໌ໄລນ໌ ແລະ ຄອມເມັນ; ລຶບ / ສຳເນົາ / ແກ້ໄຂ ຢູ່ທ້າຍກ່ອງ.
 * ຄອມເມັນໃໝ່ແຈ້ງເຕືອນຜູ້ຮັບຜິດຊອບ (backend ສົ່ງ); ກຳລັງພິມຄອມເມັນຢູ່ = ກົດນອກກ່ອງ / Esc ບໍ່ປິດ ຂໍ້ຄວາມຈະບໍ່ຫາຍ
 */
const TaskDetail = ({ task: initial, onClose, onEdit, onCopy, onDelete, onChanged }: {
  task: Task;
  onClose: () => void;
  onEdit: (task: Task) => void;
  onCopy: (task: Task) => void;
  onDelete: (task: Task) => void;
  /** ສະຖານະ / ລາຍການຍ່ອຍ / ຄອມເມັນປ່ຽນ — ໃຫ້ລາຍການໂຫຼດຄືນ */
  onChanged: () => void;
}) => {
  const t = useT();
  const [task, setTask] = useState(initial);
  const [comments, setComments] = useState<TaskComment[] | null>(null);
  /** ກຳລັງພິມຄອມເມັນຢູ່ — ກົດນອກກ່ອງ / Esc ບໍ່ປິດ */
  const [hasDraft, setHasDraft] = useState(false);
  const [busy, setBusy] = useState(false);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const archived = Number(task.archived) === 1;
  const manageable = mayManage(task);
  const editable = canEdit && manageable && !archived;
  const team = teamOf(task);

  useEffect(() => {
    let alive = true;
    getApi(`/task/${idOf(initial)}`)
      .then((res) => {
        if (!alive) return;
        const full: Task = res.data?.data;
        setTask(full);
        setComments(full.comments ?? []);
      })
      .catch((error) => {
        Notific.error(getErrorMessage(error));
        closeRef.current();
      });
    return () => {
      alive = false;
    };
  }, [initial]);

  /** ອັບເດດສະຖານະ / ລາຍການຍ່ອຍ — backend ຄືນວຽກລ່າສຸດ (ບໍ່ມີຊື່ຜູ້ສ້າງ ຈຶ່ງຮວມກັບຂອງເດີມ) */
  const update = async (path: string, body: object) => {
    try {
      setBusy(true);
      const res = await putApi(path, body);
      setTask((current) => ({ ...current, ...res.data.data }));
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  /** ເອົາອອກຈາກຄັງ — ກ່ອງຄອມເມັນ ແລະ ການແກ້ໄຂກັບມາໃຊ້ໄດ້ທັນທີ */
  const restore = async () => {
    try {
      setBusy(true);
      await postApi('/task/bulk', { ids: [task._uuid], action: 'unarchive' });
      const res = await getApi(`/task/${idOf(task)}`);
      setTask(res.data.data);
      Notific.success('saveSuccessDone');
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const send = async (body: string, to: number[]) => {
    try {
      const res = await postApi(`/task/comment/${idOf(task)}`, { body, to });
      setComments(res.data.data);
      onChanged();
      return true;
    } catch (error) {
      Notific.error(getErrorMessage(error));
      return false;
    }
  };
  const removeComment = (comment: TaskComment) => Notific.confirm(`${t('taskCommentDelete')} ${comment.body.slice(0, 60)}`, async () => {
    try {
      const res = await deleteApi(`/task/comment/${idOf(comment)}`);
      setComments(res.data.data);
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });

  const facts: [string, ReactNode][] = [
    [t('taskProject'), task.project ? <span className="task-project"><i style={{ background: task.project.color }} />{task.project.name}</span> : '—'],
    [t('taskStart'), task.start_date ? moment(task.start_date, 'YYYY-MM-DD').format('DD/MM/YYYY') : '—'],
    [t('taskDue'), <DueCell key="due" task={task} />],
    [t('taskCreated'), <>{stamp(task.createdAt)}{task.createdby_name && <small className="acc-gl-ref">{task.createdby_name}</small>}</>],
    ...(task.follower
      ? [[t('myTaskFollower'), <span key="follower" className="task-follower"><HrAvatar url={task.follower.profile_url} name={task.follower.name} size="sm" /> {task.follower.name}</span>] as [string, ReactNode]]
      : []),
    ...(task.done_at ? [[t('taskDone'), stamp(task.done_at)] as [string, ReactNode]] : []),
  ];

  return (
    <Modal open onClose={onClose} size="lg" keyboard={!hasDraft} backdrop={hasDraft ? 'static' : true} className="acc-gl-ledger-modal task-detail-modal">
      <Modal.Header>
        <div className="acc-gl-ledger-head">
          <span className="acc-gl-group-icon acc-tone is-blue"><i className="fa-solid fa-list-check" /></span>
          <span>
            <Modal.Title>{task.title}</Modal.Title>
            <small>{archived ? t('taskArchiveView') : t('taskDetailHint')}</small>
          </span>
        </div>
      </Modal.Header>
      <Modal.Body>
        <div className="task-view">
          <div className="task-view-main">
            {!manageable && <p className="acc-bg-note"><i className="fa-solid fa-eye" /> {t('taskViewOnly')}</p>}
            <div className="task-detail-status">
              {editable
                ? <TaskStatusSelect status={task.status} disabled={busy} onChange={(status) => update(`/task/status/${idOf(task)}`, { status })} />
                : <TaskStatusPill status={task.status} />}
              <QuadrantChip task={task} />
              {task.overdue && <span className="acs-chip task-prio is-urgent"><i className="fa-solid fa-circle-exclamation" /> {t('taskOverdue')}</span>}
            </div>

            <dl className="task-facts">
              {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>

            <h6 className="task-detail-head"><i className="fa-solid fa-align-left" /> {t('taskDetail')}</h6>
            {task.detail ? <p className="task-detail-text">{task.detail}</p> : <p className="acc-arap-empty">{t('taskNoDetail')}</p>}

            <h6 className="task-detail-head">
              <i className="fa-solid fa-user-group" /> {t('taskAssignees')} <em>{task.assignees.length}</em>
              <span className="task-team-sum">
                <i className="fa-solid fa-user-check" /> {t('taskPersonDone')} {team.done}/{team.total}
                <ProgressBar value={team.progress} compact />
              </span>
            </h6>
            {/* ຄວາມຄືບໜ້າສ່ວນຂອງແຕ່ລະຄົນ — ພະນັກງານອັບເດດເອງໃນ app */}
            <ul className="task-progress-list">
              {task.assignees.map((a) => {
                const part = partOf(task, a);
                return (
                  <li key={a.employee_id} className={Number(a.work_status) === 2 ? 'is-resigned' : ''}>
                    <span className="task-avatar" title={a.is_lead ? t('taskLead') : undefined}>
                      {a.is_lead && <i className="fa-solid fa-crown" />}
                      <HrAvatar url={a.profile_url} name={a.first_name} size="sm" />
                    </span>
                    <span className="task-progress-who">
                      <b>{assigneeName(a)}</b>
                      <small>{t('taskLastUpdate')} <ActiveTime value={a.active_at} /></small>
                    </span>
                    <PersonStatusPill status={part.status} reported={part.reported} />
                    <ProgressBar value={part.progress} />
                  </li>
                );
              })}
            </ul>
            <p className="task-progress-hint"><i className="fa-solid fa-mobile-screen-button" /> {t('taskProgressHint')}</p>

            {!!task.items?.length && (
              <>
                <h6 className="task-detail-head">
                  <i className="fa-solid fa-list-check" /> {t('taskChecklist')} <em>{task.items.filter((i) => i.done).length}/{task.items.length}</em>
                </h6>
                <ul className="task-detail-checks">
                  {task.items.map((item) => (
                    <li key={item._uuid} className={item.done ? 'is-done' : ''}>
                      <button type="button" className="task-check" disabled={!editable || busy} aria-pressed={item.done} aria-label={item.title}
                        onClick={() => update(`/task/item/${btoa(String(item._uuid))}`, { done: !item.done })}
                      >
                        <i className={`fa-${item.done ? 'solid fa-square-check' : 'regular fa-square'}`} />
                      </button>
                      <span>{item.title}</span>
                      <ItemPeople ids={item.assignee_ids ?? []} people={task.assignees} />
                    </li>
                  ))}
                </ul>
              </>
            )}

            {!!task.files?.length && (
              <>
                <h6 className="task-detail-head"><i className="fa-solid fa-paperclip" /> {t('hrDocuments')} <em>{task.files.length}</em></h6>
                <ul className="hr-docs">
                  {task.files.map((file) => (
                    <li key={file._uuid}>
                      <i className={`fa-solid ${docIcon(file)}`} />
                      <span>
                        <b>{file.original_name}</b>
                        <small>{fileSizeText(file.file_size)} · {moment(file.createdAt).format('DD/MM/YYYY')}</small>
                      </span>
                      <button type="button" className="acc-gl-act" title={t('hrDownload')} aria-label={t('hrDownload')}
                        onClick={() => downloadWithAuth(`/task/file/download/${idOf(file)}`, file.original_name)}
                      >
                        <i className="fa-solid fa-download" />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {!!task.timeline?.length && <TaskTimeline logs={task.timeline} leadId={task.assignees.find((a) => a.is_lead)?.employee_id} />}
          </div>

          <TaskCommentThread comments={comments} total={task.comments_total} pickTo={task} canDeleteAll={canDelete && manageable} onSend={send} onDelete={removeComment}
            onDraftChange={setHasDraft}
            closed={archived ? (
              <div className="task-comment-archived">
                <p className="acc-bg-note"><i className="fa-solid fa-box-archive" /> {t('taskCommentArchived')}</p>
                {canEdit && manageable && (
                  <button type="button" className="acc-rp-btn" disabled={busy} onClick={restore}>
                    <i className="fa-solid fa-box-open" /> {t('taskUnarchive')}
                  </button>
                )}
              </div>
            ) : undefined}
          />
        </div>
      </Modal.Body>
      <Modal.Footer>
        {canDelete && manageable && (
          <button type="button" className="acc-rp-btn is-danger hr-status-btn" onClick={() => onDelete(task)}>
            <i className="fa-solid fa-trash" /> {t('delete')}
          </button>
        )}
        {canCreate && (
          <button type="button" className="acc-rp-btn" onClick={() => onCopy(task)}>
            <i className="fa-regular fa-copy" /> {t('taskCopy')}
          </button>
        )}
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{t('close')}</Button>
        {canEdit && manageable && <Button appearance="primary" startIcon={<i className="fa-solid fa-pen" />} className="acc-book-btn is-save" onClick={() => onEdit(task)}>{t('edit')}</Button>}
      </Modal.Footer>
    </Modal>
  );
};

export default TaskDetail;
