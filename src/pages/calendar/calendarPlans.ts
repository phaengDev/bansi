import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAccountMenus, useMyEmployee } from '../account/accountMenus'
import { planHas, useCompanyPlan } from '../account/companyPlan'
import { useGetData, type Holiday } from '../hr/attendance/attendanceApi'
import { HR_MEETINGS, MY_MEETINGS, meetingListUrl, type Meeting, type MeetingBase } from '../hr/meeting/meetingApi'
import { TASK_DONE, type Task } from '../hr/task/taskApi'
import { isPlanDone, type WorkPlan, type WorkPlanPage, type WorkPlanRange } from '../me/meApi'
import { getApi, postApi } from '../../utils/configApi'
import { useDataChanged } from '../../utils/hook/useDataChanged'

const dayKeyOf = (day: Date) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
/** ທຸກວັນ first..last (YYYY-MM-DD) */
const eachDay = (first: string, last: string, visit: (key: string) => void) => {
  for (let day = new Date(`${first}T00:00:00`); ; day.setDate(day.getDate() + 1)) {
    const key = dayKeyOf(day)
    if (key > last) break
    visit(key)
  }
}

/** ແຜນຂອງມື້ໜຶ່ງ — late = ຍັງບໍ່ປິດ ແລະ ກາຍວັນສິ້ນສຸດແລ້ວ */
export type DayPlan = { plan: WorkPlan; done: boolean; late: boolean }
export type DayPlans = { list: DayPlan[]; pending: number; late: number }

const EMPTY: DayPlans = { list: [], pending: 0, late: 0 }

/** ຄ້າງ (ເກີນກຳນົດກ່ອນ, ກຳນົດໃກ້ກ່ອນ) → ສຳເລັດແລ້ວ ຢູ່ທ້າຍ */
const byUrgency = (a: DayPlan, b: DayPlan) =>
  Number(a.done) - Number(b.done) || Number(b.late) - Number(a.late) || a.plan.end_date.localeCompare(b.plan.end_date)

/**
 * ແຜນວຽກຂອງຕົນເອງໃນປະຕິທິນ — ອ່ານຜ່ານ /employee/me/workplan (ສະເພາະບັນຊີທີ່ຜູກກັບພະນັກງານ; ບໍ່ຜູກ = ບໍ່ຖາມ, linked false).
 * ແຜນໜຶ່ງນັບໃສ່ທຸກມື້ຈາກວັນເລີ່ມຫາວັນສິ້ນສຸດ; ມື້ນີ້ລວມແຜນທີ່ເກີນກຳນົດແຕ່ຍັງບໍ່ປິດນຳ (ຄືແຖບ "ກຳລັງເຮັດ" ຂອງແຜນວຽກ:
 * ຍັງຄ້າງຢູ່ຈົນກວ່າຈະປິດ). from / to = ວັນທຳອິດ / ສຸດທ້າຍທີ່ສະແດງໃນຕາຕະລາງ (YYYY-MM-DD)
 */
export const useCalendarPlans = (from: string, to: string) => {
  const me = useMyEmployee()
  const linked = !!me
  const range = useGetData<WorkPlanRange>('/employee/me/workplan', linked ? { scope: 'range', from, to } : null)
  const active = useGetData<WorkPlanPage>('/employee/me/workplan', linked ? { scope: 'active' } : null)
  const today = range.data?.today ?? active.data?.today ?? null

  const byDay = useMemo(() => {
    const days = new Map<string, DayPlan[]>()
    if (!today) return days
    const add = (key: string, plan: WorkPlan) => {
      const done = isPlanDone(plan)
      const list = days.get(key) ?? []
      if (list.some((item) => item.plan._uuid === plan._uuid)) return
      list.push({ plan, done, late: !done && plan.end_date < today })
      days.set(key, list)
    }
    for (const plan of range.data?.data ?? []) {
      eachDay(plan.start_date > from ? plan.start_date : from, plan.end_date < to ? plan.end_date : to, (key) => add(key, plan))
    }
    for (const plan of active.data?.data ?? []) if (plan.end_date < today) add(today, plan)
    return days
  }, [range.data, active.data, today, from, to])

  const plansOn = useCallback((key: string): DayPlans => {
    const list = byDay.get(key)
    if (!list) return EMPTY
    return {
      list: [...list].sort(byUrgency),
      pending: list.filter((item) => !item.done).length,
      late: list.filter((item) => item.late).length,
    }
  }, [byDay])

  const { reload: reloadRange } = range
  const { reload: reloadActive } = active
  const reload = useCallback(() => {
    reloadRange()
    reloadActive()
  }, [reloadRange, reloadActive])

  return {
    linked,
    today,
    plansOn,
    /** ທຸກແຜນທີ່ຍັງບໍ່ປິດ (ເລີ່ມແລ້ວ + ຈະມາເຖິງ) ແລະ ທີ່ເກີນກຳນົດ — ບໍ່ຈຳກັດເດືອນ */
    counts: active.data ? { open: active.data.counts.active + active.data.counts.upcoming, overdue: active.data.counts.overdue } : null,
    loading: range.loading || active.loading,
    reload,
  }
}

/** ວຽກມອບໝາຍຂອງມື້ໜຶ່ງ — late = ຍັງບໍ່ສຳເລັດ ແລະ ກາຍວັນກຳນົດແລ້ວ */
export type DayTask = { task: Task; done: boolean; late: boolean }
export type DayTasks = { list: DayTask[]; pending: number; done: number; late: number }
const NO_TASKS: DayTasks = { list: [], pending: 0, done: 0, late: 0 }
const taskOrder = (a: DayTask, b: DayTask) =>
  Number(a.done) - Number(b.done) || Number(b.late) - Number(a.late) || (a.task.due_date ?? '9').localeCompare(b.task.due_date ?? '9')

/** ຊ່ວງວັນຂອງວຽກ: ເລີ່ມ (ບໍ່ມີ = ວັນສ້າງ) → ກຳນົດ (ບໍ່ມີ = ວັນເລີ່ມ) */
const taskSpan = (task: Task) => {
  const start = task.start_date ?? String(task.createdAt).slice(0, 10)
  const end = task.due_date && task.due_date >= start ? task.due_date : start
  return { start, end }
}

/**
 * ວຽກທີ່ມອບໝາຍໃນປະຕິທິນ: ມີສິດເມນູ ມອບໝາຍວຽກ = ທຸກວຽກໃນກະດານ (POST /task/fetch, ບໍ່ລວມຄັງເກັບ);
 * ບໍ່ມີສິດ ແຕ່ຜູກກັບພະນັກງານ (ບໍລິສັດມີໂມດູນ HR) = ວຽກທີ່ຂ້ອຍມອບໝາຍໃຫ້ລູກທີມໃນພື້ນທີ່ຂອງຂ້ອຍ (/task/me/assigned).
 * ວຽກນັບໃສ່ທຸກມື້ຈາກວັນເລີ່ມຫາວັນກຳນົດ (ທັງຄ້າງ ແລະ ສຳເລັດ); ມື້ນີ້ລວມວຽກທີ່ເກີນກຳນົດແຕ່ຍັງບໍ່ສຳເລັດນຳ
 */
export const useCalendarTasks = (from: string, to: string) => {
  const board = useAccountMenus().some((menu) => menu.id === 'tasks')
  const me = useMyEmployee()
  const hr = planHas(useCompanyPlan(), 'hr')
  const source: 'board' | 'mine' | null = board ? 'board' : me && hr ? 'mine' : null
  const [data, setData] = useState<{ source: 'board' | 'mine'; rows: Task[]; today: string } | null>(null)
  const [loading, setLoading] = useState(false)

  const reload = useCallback(async () => {
    if (!source) return
    try {
      setLoading(true)
      const res = source === 'board' ? await postApi('/task/fetch', { archived: 0 }) : await getApi('/task/me/assigned')
      setData({ source, rows: res.data?.data ?? [], today: res.data?.today })
    } catch (error) {
      // ປະຕິທິນເປີດໄດ້ທຸກຄົນ — ໂຫຼດວຽກບໍ່ໄດ້ ບໍ່ຕ້ອງເດັ້ງແຈ້ງເຕືອນ, ພຽງບໍ່ສະແດງ
      console.error(error)
    } finally {
      setLoading(false)
    }
  }, [source])
  useEffect(() => {
    reload()
  }, [reload])
  useDataChanged('task', reload)

  const rows = data && data.source === source ? data.rows : null
  const today = data?.today ?? null
  const byDay = useMemo(() => {
    const days = new Map<string, DayTask[]>()
    if (!rows || !today) return days
    const add = (key: string, task: Task, done: boolean, late: boolean) => {
      const list = days.get(key) ?? []
      if (!list.some((item) => item.task._uuid === task._uuid)) list.push({ task, done, late })
      days.set(key, list)
    }
    for (const task of rows) {
      const { start, end } = taskSpan(task)
      const done = Number(task.status) === TASK_DONE
      const late = !done && !!task.due_date && task.due_date < today
      if (end >= from && start <= to) eachDay(start > from ? start : from, end < to ? end : to, (key) => add(key, task, done, late))
      if (late) add(today, task, done, late)
    }
    return days
  }, [rows, today, from, to])

  const tasksOn = useCallback((key: string): DayTasks => {
    const list = byDay.get(key)
    if (!list) return NO_TASKS
    return {
      list: [...list].sort(taskOrder),
      pending: list.filter((item) => !item.done).length,
      done: list.filter((item) => item.done).length,
      late: list.filter((item) => item.late).length,
    }
  }, [byDay])

  const counts = useMemo(() => {
    if (!rows || !today) return null
    const open = rows.filter((task) => Number(task.status) !== TASK_DONE)
    return { open: open.length, done: rows.length - open.length, overdue: open.filter((task) => !!task.due_date && task.due_date < today).length }
  }, [rows, today])

  return { source, tasksOn, counts, loading, reload }
}

/** ປະຊຸມຂອງມື້ໜຶ່ງ — waiting = ລໍຂ້ອຍ (ຕອບຮັບ, ບົດບັນທຶກ, ຮັບຊາບ) */
export type DayMeetings = { list: Meeting[]; waiting: number }
const NO_MEETINGS: DayMeetings = { list: [], waiting: 0 }

/**
 * ປະຊຸມໃນປະຕິທິນ: ຜູກກັບພະນັກງານ = ປະຊຸມຂອງຂ້ອຍ (/meeting/me); ບໍ່ຜູກ ແຕ່ມີເມນູ "ການປະຊຸມ" = ທຸກປະຊຸມຂອງບໍລິສັດ.
 * ນັດທີ່ຍົກເລີກບໍ່ສະແດງ; ໂຫຼດບໍ່ໄດ້ = ບໍ່ສະແດງ (ບໍ່ເດັ້ງແຈ້ງເຕືອນ ຄືວຽກມອບໝາຍ)
 */
export const useCalendarMeetings = (from: string, to: string) => {
  const menu = useAccountMenus().some((item) => item.id === 'meetings')
  const me = useMyEmployee()
  const hr = planHas(useCompanyPlan(), 'hr')
  const base: MeetingBase | null = !hr ? null : me ? MY_MEETINGS : menu ? HR_MEETINGS : null
  const [rows, setRows] = useState<Meeting[]>([])

  const reload = useCallback(async () => {
    if (!base) return setRows([])
    try {
      const res = await getApi(meetingListUrl(base), { params: { from, to } })
      setRows(res.data?.data ?? [])
    } catch (error) {
      console.error(error)
    }
  }, [base, from, to])
  useEffect(() => {
    reload()
  }, [reload])

  const byDay = useMemo(() => {
    const days = new Map<string, Meeting[]>()
    for (const meeting of rows) {
      if (meeting.state === 'cancelled') continue
      days.set(meeting.meeting_date, [...(days.get(meeting.meeting_date) ?? []), meeting])
    }
    return days
  }, [rows])
  const meetingsOn = useCallback((key: string): DayMeetings => {
    const list = byDay.get(key)
    return list ? { list, waiting: list.filter((m) => m.needs.length).length } : NO_MEETINGS
  }, [byDay])

  return { base, meetingsOn, reload }
}

/**
 * ວັນພັກທີ່ HR ບັນທຶກໄວ້ (GET /holiday/fetch, ທຸກບໍລິສັດ ບໍ່ຂຶ້ນກັບແພັກເກດ) ຂອງແຕ່ລະປີໃນຕາລາງ — ຖາມປີລະເທື່ອ ຕອນເປີດປະຕິທິນ.
 * ຜົນ: ປີ → ລາຍການ; ບໍ່ມີ key = ກຳລັງໂຫຼດ, null = ໂຫຼດບໍ່ໄດ້ (ບໍ່ເດັ້ງແຈ້ງເຕືອນ ຄືວຽກມອບໝາຍ)
 */
export const useCalendarHolidays = (years: number[]) => {
  const [byYear, setByYear] = useState<Record<number, Holiday[] | null>>({})
  const asked = useRef(new Set<number>())
  const key = [...new Set(years)].sort().join(',')

  useEffect(() => {
    key.split(',').map(Number).forEach((year) => {
      if (asked.current.has(year)) return
      asked.current.add(year)
      getApi('/holiday/fetch', { params: { year } })
        .then((res) => setByYear((prev) => ({ ...prev, [year]: res.data?.data ?? [] })))
        .catch((error) => {
          console.error(error)
          setByYear((prev) => ({ ...prev, [year]: null }))
        })
    })
  }, [key])

  return byYear
}
