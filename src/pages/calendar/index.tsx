import React, { Suspense, lazy, useMemo, useState } from 'react'
import { Calendar, InputPicker } from 'rsuite'
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi'
import './calendar.css'
import { useT } from '../../context/LanguageContext'
import { PlanDetail, PlanForm } from '../me/MyWorkPlans'
import { openMyPage } from '../me/meNav'
import type { WorkPlan } from '../me/meApi'
import type { Task } from '../hr/task/taskApi'
import { markerLabel, markersForYear, type CalendarMarker } from './calendarMarkers'
import { getLaoLunarDate, type LaoLunarDate } from './laoLunarCalendar'
import type { Meeting } from '../hr/meeting/meetingApi'
import { useCalendarHolidays, useCalendarMeetings, useCalendarPlans, useCalendarTasks, type DayMeetings, type DayPlans, type DayTasks } from './calendarPlans'
import CalendarDayPlans from './CalendarDayPlans'
import CalendarTaskModal from './CalendarTaskModal'

/** ແຜ່ນປະຊຸມ (ຟອມ, ບົດບັນທຶກ, ພິມ) — ໂຫຼດຕອນກົດເປີດ */
const MeetingSheet = lazy(() => import('../hr/meeting/MeetingSheet'))

const MONTHS = [
  'ມັງກອນ', 'ກຸມພາ', 'ມີນາ', 'ເມສາ', 'ພຶດສະພາ', 'ມິຖຸນາ',
  'ກໍລະກົດ', 'ສິງຫາ', 'ກັນຍາ', 'ຕຸລາ', 'ພະຈິກ', 'ທັນວາ',
]

const MONTH_PICKER_DATA = MONTHS.map((label, value) => ({ label, value }))
const YEAR_PICKER_DATA = Array.from({ length: 131 }, (_, index) => {
  const value = 1970 + index
  return { label: String(value), value }
})

const WEEKDAYS = ['ຈັນ', 'ອັງຄານ', 'ພຸດ', 'ພະຫັດ', 'ສຸກ', 'ເສົາ', 'ອາທິດ']

const LAO_CALENDAR_LOCALE = {
  sunday: WEEKDAYS[6],
  monday: WEEKDAYS[0],
  tuesday: WEEKDAYS[1],
  wednesday: WEEKDAYS[2],
  thursday: WEEKDAYS[3],
  friday: WEEKDAYS[4],
  saturday: WEEKDAYS[5],
  today: 'ມື້ນີ້',
  formattedMonthPattern: 'MM yyyy',
  formattedDayPattern: 'dd/MM/yyyy',
}

const pad = (value: number) => String(value).padStart(2, '0')

const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

const dateFromKey = (key: string) => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** ວັນທີ່ສະແດງໃນຕາຕະລາງຂອງເດືອນ: ຈັນກ່ອນວັນທີ 1 ຫາ ອາທິດຫຼັງວັນສຸດທ້າຍ (isoWeek) */
const gridRangeOf = (year: number, month: number) => {
  const first = new Date(year, month, 1)
  const last = new Date(year, month + 1, 0)
  const start = new Date(year, month, 1 - ((first.getDay() + 6) % 7))
  const end = new Date(year, month + 1, (7 - last.getDay()) % 7)
  return { from: toDateKey(start), to: toDateKey(end) }
}

const lunarDayText = (lunar: LaoLunarDate) => `${lunar.phase === 'waxing' ? 'ຂຶ້ນ' : 'ແຮມ'} ${lunar.phaseDay} ຄ່ຳ`
const NO_MARKERS: CalendarMarker[] = []

const WanPhraIcon = ({ className }: { className?: string }) => (
  <img className={className} src="/assets/img/calendar/wan-phra-buddha.png" alt="" aria-hidden="true" />
)

/** ປ້າຍແຜນທີ່ຍັງຄ້າງຂອງມື້ (ມຸມຂວາເທິງຂອງຊ່ອງ) — ມີອັນເກີນກຳນົດ = ສີແດງ */
const PlanBadge = ({ plans }: { plans: DayPlans }) => {
  const t = useT()
  if (!plans.pending) return null
  const label = `${t('calPlansPending')} ${plans.pending}${plans.late ? ` · ${t('myPlanOverdue')} ${plans.late}` : ''}`
  return (
    <span className={`day-plan-badge${plans.late ? ' is-late' : ''}`} title={label} aria-label={label}>
      <i className="fa-solid fa-calendar-week" />{plans.pending}
    </span>
  )
}

/** ປ້າຍວຽກທີ່ມອບໝາຍຂອງມື້: ຄ້າງ = ມ່ວງ (ເກີນກຳນົດ = ແດງ); ບໍ່ມີຄ້າງ ແຕ່ມີສຳເລັດ = ຂຽວ ✓ */
const TaskBadge = ({ tasks }: { tasks: DayTasks }) => {
  const t = useT()
  if (!tasks.list.length) return null
  const label = [
    tasks.pending ? `${t('calAssigned')}: ${t('calPending')} ${tasks.pending}` : '',
    tasks.late ? `${t('myPlanOverdue')} ${tasks.late}` : '',
    tasks.done ? `${t('calDone')} ${tasks.done}` : '',
  ].filter(Boolean).join(' · ')
  if (!tasks.pending) {
    return <span className="day-task-badge is-done" title={label} aria-label={label}><i className="fa-solid fa-check" />{tasks.done}</span>
  }
  return (
    <span className={`day-task-badge${tasks.late ? ' is-late' : ''}`} title={label} aria-label={label}>
      <i className="fa-solid fa-list-check" />{tasks.pending}
    </span>
  )
}

/** ປ້າຍປະຊຸມຂອງມື້ — ມີອັນທີ່ລໍຂ້ອຍ (ຕອບຮັບ, ບົດບັນທຶກ) = ສີເຂັ້ມ */
const MeetingBadge = ({ meetings }: { meetings: DayMeetings }) => {
  const t = useT()
  if (!meetings.list.length) return null
  const label = [`${t('accountAppMeetings')} ${meetings.list.length}`, ...meetings.list.map((m) => `${m.start_time} ${m.restricted ? t('mtgPrivateTitle') : m.title}`)].join('\n')
  return (
    <span className={`day-meeting-badge${meetings.waiting ? ' is-waiting' : ''}`} title={label} aria-label={label}>
      <i className="fa-solid fa-people-arrows" />{meetings.list.length}
    </span>
  )
}

const CalendarPage: React.FC = () => {
  const t = useT()
  const today = useMemo(() => new Date(), [])
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [selectedDate, setSelectedDate] = useState(() => toDateKey(today))
  const [viewing, setViewing] = useState<WorkPlan | null>(null)
  const [editing, setEditing] = useState<WorkPlan | 'new' | null>(null)
  /** ວັນທີ່ເປີດ popup (ກົດວັນທີ່ມີແຜນ / ວຽກມອບໝາຍ) */
  const [planDay, setPlanDay] = useState<string | null>(null)
  /** ວຽກຂອງກະດານ ມອບໝາຍວຽກ ທີ່ເປີດລາຍລະອຽດ */
  const [viewingTask, setViewingTask] = useState<Task | null>(null)
  const [viewingMeeting, setViewingMeeting] = useState<Meeting | null>(null)

  const currentYear = visibleMonth.getFullYear()
  const currentMonth = visibleMonth.getMonth()
  const { from, to } = useMemo(() => gridRangeOf(currentYear, currentMonth), [currentYear, currentMonth])
  // ຕາລາງອາດຂ້າມປີ (ທ້າຍທັນວາ / ຕົ້ນມັງກອນ) — ວັນພັກ HR ຂອງທຸກປີທີ່ເຫັນ
  const gridYears = useMemo(() => [...new Set([Number(from.slice(0, 4)), Number(to.slice(0, 4))])], [from, to])
  const holidays = useCalendarHolidays(gridYears)
  const markersByDay = useMemo(() => {
    const days = new Map<string, CalendarMarker[]>()
    for (const year of gridYears) {
      for (const marker of markersForYear(year, holidays[year])) days.set(marker.date, [...(days.get(marker.date) ?? []), marker])
    }
    return days
  }, [gridYears, holidays])
  const markersOn = (key: string) => markersByDay.get(key) ?? NO_MARKERS
  const plans = useCalendarPlans(from, to)
  const tasks = useCalendarTasks(from, to)
  const meetings = useCalendarMeetings(from, to)
  const todayKey = plans.today ?? toDateKey(today)

  const selectedDateValue = dateFromKey(selectedDate)
  const monthKey = `${currentYear}-${pad(currentMonth + 1)}`
  const monthMarkers = [...markersByDay.entries()].filter(([key]) => key.startsWith(monthKey)).flatMap(([, list]) => list)
  // ເດືອນລາວທີ່ຢູ່ໃນເດືອນນີ້ (ເຊັ່ນ ດ. 12 – ດ. 1)
  const lunarMonths = [
    getLaoLunarDate(visibleMonth).monthLabel,
    getLaoLunarDate(new Date(currentYear, currentMonth + 1, 0)).monthLabel,
  ].filter((label, index, all) => all.indexOf(label) === index)

  const handleDateSelect = (date: Date) => {
    const dateKey = toDateKey(date)
    setSelectedDate(dateKey)
    if (date.getMonth() !== currentMonth || date.getFullYear() !== currentYear) {
      setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    }
  }
  /** ກົດວັນໃນຕາລາງ — ມີປະຊຸມ / ແຜນວຽກ / ວຽກມອບໝາຍ = ເປີດ popup ຂອງວັນນັ້ນ */
  const handleCellSelect = (date: Date) => {
    handleDateSelect(date)
    const key = toDateKey(date)
    if (plans.plansOn(key).list.length || tasks.tasksOn(key).list.length || meetings.meetingsOn(key).list.length) setPlanDay(key)
  }
  /** ກົດວຽກໃນ popup: ກະດານ = ລາຍລະອຽດຢູ່ນີ້; ວຽກທີ່ຂ້ອຍມອບໝາຍໃນພື້ນທີ່ຂອງຂ້ອຍ = ເປີດໜ້ານັ້ນ */
  const openTask = (task: Task) => {
    if (tasks.source === 'board') setViewingTask(task)
    else {
      setPlanDay(null)
      openMyPage('assigned', { action: 'open', id: task._uuid })
    }
  }

  const showMonth = (year: number, month: number) => {
    const next = new Date(year, month, 1)
    setVisibleMonth(next)
    // ເດືອນຂອງມື້ນີ້ = ເລືອກມື້ນີ້, ເດືອນອື່ນ = ວັນທີ 1
    setSelectedDate(year === today.getFullYear() && month === today.getMonth() ? toDateKey(today) : toDateKey(next))
  }
  const moveMonth = (amount: number) => showMonth(currentYear, currentMonth + amount)
  const goToToday = () => handleDateSelect(dateFromKey(todayKey))
  const reloadAll = () => {
    plans.reload()
    tasks.reload()
  }
  const showLatePlans = () => {
    goToToday()
    setPlanDay(todayKey)
  }

  const renderCalendarCell = (date: Date) => {
    const key = toDateKey(date)
    const dayMarkers = markersOn(key)
    const lunar = getLaoLunarDate(date)
    // ເດືອນລາວສະແດງສະເພາະ ຂຶ້ນ 1 ຄ່ຳ (ຕົ້ນເດືອນລາວ) ແລະ ວັນທີ 1 — ມື້ອື່ນຢູ່ໃນ tooltip
    const showLunarMonth = (lunar.phase === 'waxing' && lunar.phaseDay === 1) || date.getDate() === 1
    const dayPlans = plans.plansOn(key)

    return (
      <span className="day-content">
        <span className="day-badges">
          {lunar.isWanPhra && <span className="wan-phra-mark" title="ວັນພຣະ / ວັນສິນ"><WanPhraIcon /></span>}
          <MeetingBadge meetings={meetings.meetingsOn(key)} />
          <PlanBadge plans={dayPlans} />
          <TaskBadge tasks={tasks.tasksOn(key)} />
        </span>
        <span className="lunar-date-row" title={`${lunarDayText(lunar)} ເດືອນ ${lunar.monthLabel}`}>
          {lunarDayText(lunar)}
          {showLunarMonth && <span className="lunar-month">ດ.{lunar.monthLabel}</span>}
        </span>
        {dayMarkers.slice(0, 1).map((marker) => (
          <span key={`${marker.date}-${marker.title}`} className={`day-marker ${marker.type}`} title={dayMarkers.map((item) => item.title).join('\n')}>
            <span className="day-marker-text">{marker.title}</span>
            {dayMarkers.length > 1 && <em className="more-count">+{dayMarkers.length - 1}</em>}
          </span>
        ))}
      </span>
    )
  }

  const getCalendarCellClass = (date: Date) => {
    const key = toDateKey(date)
    const busy = plans.plansOn(key).list.length || tasks.tasksOn(key).list.length || meetings.meetingsOn(key).list.length
    return [
      date.getDay() === 0 || date.getDay() === 6 ? 'rsuite-calendar-weekend' : '',
      markersOn(key).some((marker) => marker.type === 'official') ? 'rsuite-calendar-official' : '',
      markersOn(key).some((marker) => marker.type === 'company') ? 'rsuite-calendar-company' : '',
      getLaoLunarDate(date).isWanPhra ? 'rsuite-calendar-wan-phra' : '',
      busy ? 'rsuite-calendar-has-work' : '',
    ].filter(Boolean).join(' ') || undefined
  }

  // popup ແຜນວຽກຂອງວັນທີ່ກົດ: ຫົວ = ວັນທີ, ຂຶ້ນ/ແຮມ + ວັນສຳຄັນ
  const planDate = planDay ? dateFromKey(planDay) : null
  const planDayLunar = planDate ? getLaoLunarDate(planDate) : null
  const planDaySub = planDate && planDayLunar
    ? [`${WEEKDAYS[(planDate.getDay() + 6) % 7]}`, `${lunarDayText(planDayLunar)} ເດືອນ ${planDayLunar.monthLabel}`, ...markersOn(planDay!).map((marker) => marker.title)].join(' · ')
    : ''

  return (
    <div className="work-calendar-page">
      <section className="calendar-main-card">
        <header className="calendar-toolbar">
          <div className="month-navigation">
            <button type="button" className="icon-button" onClick={() => moveMonth(-1)} aria-label="ເດືອນກ່ອນ">
              <FiChevronLeft />
            </button>
            <div className="calendar-period-selectors" aria-live="polite">
              <InputPicker
                block
                cleanable={false}
                searchable={false}
                data={MONTH_PICKER_DATA}
                value={currentMonth}
                className="calendar-period-picker is-month"
                popupClassName="calendar-input-picker-menu"
                aria-label="ເລືອກເດືອນ"
                onChange={(value) => {
                  if (typeof value === 'number') showMonth(currentYear, value)
                }}
              />
              <InputPicker
                block
                cleanable={false}
                data={YEAR_PICKER_DATA}
                value={currentYear}
                className="calendar-period-picker is-year"
                popupClassName="calendar-input-picker-menu"
                aria-label="ເລືອກປີ"
                onChange={(value) => {
                  if (typeof value === 'number') showMonth(value, currentMonth)
                }}
              />
            </div>
            <button type="button" className="icon-button" onClick={() => moveMonth(1)} aria-label="ເດືອນຖັດໄປ">
              <FiChevronRight />
            </button>
            <span className="calendar-period-note">
              <b>ພ.ສ. {currentYear + 543}</b>
              <small>ເດືອນລາວ {lunarMonths.map((label) => `ດ.${label}`).join(' – ')}</small>
            </span>
          </div>
          <div className="calendar-toolbar-end">
            {plans.counts && (
              <span className="calendar-plan-summary">
                <button type="button" title={t('calPlansOpenHint')} onClick={() => openMyPage('workplans')}>
                  <i className="fa-solid fa-list-check" /> {t('calPlansPending')} <b>{plans.counts.open}</b>
                </button>
                {!!plans.counts.overdue && (
                  <button type="button" className="is-late" title={t('calPlansLateHint')} onClick={showLatePlans}>
                    <i className="fa-solid fa-triangle-exclamation" /> {t('myPlanOverdue')} <b>{plans.counts.overdue}</b>
                  </button>
                )}
              </span>
            )}
            {tasks.counts && (
              <span className="calendar-plan-summary is-tasks">
                <button type="button" title={t('calAssignedHint')} onClick={showLatePlans}>
                  <i className="fa-solid fa-list-check" /> {t('calAssigned')} <b>{tasks.counts.open}</b>
                  {!!tasks.counts.overdue && <em className="is-late">{t('myPlanOverdue')} {tasks.counts.overdue}</em>}
                  <em className="is-done"><i className="fa-solid fa-check" /> {tasks.counts.done}</em>
                </button>
              </span>
            )}
            <button type="button" className="today-button" onClick={goToToday}>
              <span /> ກັບໄປມື້ນີ້
            </button>
          </div>
        </header>

        <div className="calendar-grid-wrap">
          <Calendar
            bordered
            isoWeek
            className="work-rsuite-calendar"
            value={selectedDateValue}
            locale={LAO_CALENDAR_LOCALE}
            renderCell={renderCalendarCell}
            cellClassName={getCalendarCellClass}
            onSelect={handleCellSelect}
          />
        </div>

        <footer className="calendar-legend">
          <span><WanPhraIcon className="wan-phra-legend-icon" /> ວັນພຣະ/ວັນສິນ</span>
          <span><i className="official" /> ວັນພັກທາງການ</span>
          <span><i className="company" /> ວັນພັກບໍ່ເປັນທາງການ</span>
          <span><i className="important" /> ວັນສຳຄັນ</span>
          <span><i className="festival" /> ວັນບຸນປະເພນີ</span>
          {!!meetings.base && <span><em className="day-meeting-badge"><i className="fa-solid fa-people-arrows" />1</em> {t('accountAppMeetings')}</span>}
          {plans.linked && (
            <>
              <span><em className="day-plan-badge"><i className="fa-solid fa-calendar-week" />2</em> {t('calPlansPending')}</span>
            </>
          )}
          {!!tasks.source && (
            <>
              <span><em className="day-task-badge"><i className="fa-solid fa-list-check" />2</em> {t('calAssignedPending')}</span>
              <span><em className="day-task-badge is-done"><i className="fa-solid fa-check" />1</em> {t('calAssignedDone')}</span>
            </>
          )}
          {(plans.linked || !!tasks.source) && (
            <>
              <span><em className="day-plan-badge is-late"><i className="fa-solid fa-list-check" />1</em> {t('calLate')}</span>
              <span className="calendar-legend-hint">{t('calPlansClickHint')}</span>
            </>
          )}
        </footer>

        <div className="month-important-section">
          <div className="section-title-row">
            <h3>ວັນສຳຄັນໃນເດືອນ{MONTHS[currentMonth]}</h3>
            <span className="month-marker-count">{monthMarkers.length}</span>
          </div>
          {monthMarkers.length ? (
            <div className="month-marker-list">
              {monthMarkers.map((marker) => (
                <button type="button" key={`${marker.date}-${marker.title}`} className={marker.date === selectedDate ? 'is-active' : ''}
                  onClick={() => handleDateSelect(dateFromKey(marker.date))}
                >
                  <span className={`marker-date ${marker.type}`}>{marker.date.slice(8, 10)}</span>
                  <span><strong>{marker.title}</strong><small>{marker.detail || markerLabel[marker.type]}</small></span>
                  <FiChevronRight />
                </button>
              ))}
            </div>
          ) : <p className="empty-month-marker">ເດືອນນີ້ບໍ່ມີວັນພັກ ຫຼື ວັນສຳຄັນ</p>}
        </div>
      </section>

      {planDay && planDate && (
        <CalendarDayPlans title={`${planDate.getDate()} ${MONTHS[planDate.getMonth()]} ${planDate.getFullYear()}`} sub={planDaySub}
          meetings={meetings.meetingsOn(planDay)} onOpenMeeting={setViewingMeeting} plans={plans.plansOn(planDay)} tasks={tasks.tasksOn(planDay)} today={todayKey} showPlans={plans.linked}
          onOpenPlan={setViewing} onOpenTask={openTask} onAdd={() => setEditing('new')} onClose={() => setPlanDay(null)}
        />
      )}
      {viewingMeeting && meetings.base && (
        <Suspense fallback={null}>
          <MeetingSheet key={viewingMeeting._uuid} id={viewingMeeting._uuid} base={meetings.base} onClose={() => setViewingMeeting(null)} onChanged={meetings.reload} />
        </Suspense>
      )}
      {viewingTask && <CalendarTaskModal task={viewingTask} onClose={() => setViewingTask(null)} onChanged={tasks.reload} />}
      {viewing && (
        <PlanDetail plan={viewing} onClose={() => setViewing(null)} onChanged={plans.reload}
          onEdit={(plan) => { setViewing(null); setEditing(plan) }}
        />
      )}
      {editing && (
        <PlanForm plan={editing === 'new' ? null : editing} date={editing === 'new' ? (planDay ?? selectedDate) : undefined}
          onClose={() => setEditing(null)} onSaved={reloadAll}
        />
      )}
    </div>
  )
}

export default CalendarPage
