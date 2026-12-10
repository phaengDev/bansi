import type { ReactNode } from 'react'
import { Button, Modal } from 'rsuite'
import { useT } from '../../context/LanguageContext'
import { AssigneeStack, DueRow, TaskStatusPill, dueOfTeamTask, dueRangeText } from '../hr/task/TaskBits'
import type { Task } from '../hr/task/taskApi'
import { openMyPage } from '../me/meNav'
import { dueOfPlan, type WorkPlan } from '../me/meApi'
import type { DayPlans, DayTasks } from './calendarPlans'

/** ຫົວຂອງແຕ່ລະສ່ວນ: ຊື່ + ຈຳນວນ ຄ້າງ / ເກີນກຳນົດ / ສຳເລັດ */
const SectionHead = ({ icon, title, pending, late, done }: { icon: string; title: string; pending: number; late: number; done?: number }) => {
  const t = useT()
  return (
    <div className="cal-day-section-head">
      <h6><i className={icon} /> {title}</h6>
      <span className="cal-day-plans-counts">
        {!!pending && <em>{t('calPending')} {pending}</em>}
        {!!late && <em className="is-late"><i className="fa-solid fa-triangle-exclamation" /> {t('myPlanOverdue')} {late}</em>}
        {!!done && <em className="is-done"><i className="fa-solid fa-check" /> {t('calDone')} {done}</em>}
      </span>
    </div>
  )
}

/**
 * ກົດວັນໃນປະຕິທິນ (popup — ປະຕິທິນບໍ່ມີແຜງຂ້າງ): ແຜນວຽກຂອງຂ້ອຍ ແລະ ວຽກທີ່ມອບໝາຍ ຂອງວັນນັ້ນ — ຄ້າງ/ເກີນກຳນົດກ່ອນ,
 * ສຳເລັດແລ້ວຢູ່ທ້າຍ. ກົດແຜນ = ລາຍລະອຽດແຜນ; ກົດວຽກ = ລາຍລະອຽດວຽກ; ເພີ່ມແຜນເລີ່ມວັນນີ້
 */
const CalendarDayPlans = ({ title, sub, plans, tasks, today, showPlans, onOpenPlan, onOpenTask, onAdd, onClose }: {
  title: string
  sub: ReactNode
  plans: DayPlans
  tasks: DayTasks
  today: string
  /** ບັນຊີຜູກກັບພະນັກງານ (ມີແຜນວຽກຂອງຕົນເອງ) */
  showPlans: boolean
  onOpenPlan: (plan: WorkPlan) => void
  onOpenTask: (task: Task) => void
  onAdd: () => void
  onClose: () => void
}) => {
  const t = useT()
  return (
    <Modal open onClose={onClose} size="md" className="acc-gl-ledger-modal cal-day-plans-modal">
      <Modal.Header>
        <div className="acc-gl-ledger-head">
          <span className="acc-gl-group-icon acc-tone is-blue"><i className="fa-regular fa-calendar-days" /></span>
          <span>
            <Modal.Title>{title}</Modal.Title>
            <small>{sub}</small>
          </span>
        </div>
      </Modal.Header>
      <Modal.Body>
        {showPlans && (
          <section className="cal-day-section">
            <SectionHead icon="fa-solid fa-calendar-week" title={t('calMyPlans')} pending={plans.pending} late={plans.late} done={plans.list.length - plans.pending} />
            {plans.list.length ? (
              <div className="day-plan-list">
                {plans.list.map(({ plan }) => (
                  <DueRow key={plan._uuid} item={plan} title={plan.title} due={dueOfPlan(plan)} today={today} onOpen={() => onOpenPlan(plan)}
                    sub={<><i className="fa-regular fa-calendar" /> {dueRangeText(dueOfPlan(plan))}</>}
                  />
                ))}
              </div>
            ) : <p className="day-plans-empty">{t('calPlansNone')}</p>}
          </section>
        )}
        {!!tasks.list.length && (
          <section className="cal-day-section is-tasks">
            <SectionHead icon="fa-solid fa-list-check" title={t('calAssigned')} pending={tasks.pending} late={tasks.late} done={tasks.done} />
            <div className="day-plan-list is-tasks">
              {tasks.list.map(({ task }) => (
                <DueRow key={task._uuid} item={task} title={task.title} due={dueOfTeamTask(task)} today={today} onOpen={() => onOpenTask(task)}
                  sub={<>
                    {task.project && <span className="task-project"><i style={{ background: task.project.color }} />{task.project.name} · </span>}
                    <i className="fa-regular fa-calendar" /> {dueRangeText(dueOfTeamTask(task)) ?? '—'}
                  </>}
                  extra={<><AssigneeStack assignees={task.assignees} task={task} max={3} /><TaskStatusPill status={task.status} /></>}
                />
              ))}
            </div>
          </section>
        )}
      </Modal.Body>
      <Modal.Footer>
        {showPlans && (
          <button type="button" className="acc-rp-btn cal-day-plans-all" onClick={() => { onClose(); openMyPage('workplans') }}>
            <i className="fa-solid fa-up-right-from-square" /> {t('calPlansAll')}
          </button>
        )}
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{t('close')}</Button>
        {showPlans && <Button appearance="primary" className="acc-book-btn is-save" startIcon={<i className="fa-solid fa-plus" />} onClick={onAdd}>{t('calPlansAdd')}</Button>}
      </Modal.Footer>
    </Modal>
  )
}

export default CalendarDayPlans
