import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DatePicker, Form, Input, InputNumber, Loader, SelectPicker, TimePicker } from 'rsuite';
import moment from 'moment';
import { getApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { useMyBranches } from '../../account/accountMenus';
import { ChoiceTiles, FilterSelect, FormStep, SettingModal, SwitchRow } from '../../account/setting/settingKit';
import { toApiDate } from '../../account/setting/settingApi';
import { toHHmm, toTime } from '../workTimeKit';
import { HrAvatar, employeeLabel } from '../hrKit';
import { personName } from '../appraisal/appraisalApi';
import TaskAssigneePicker from '../task/TaskAssigneePicker';
import type { TaskPerson } from '../task/taskApi';
import FileDropField, { useFileDrop } from '../FileDrop';
import {
  FORMATS, FORMAT_ONLINE, FORMAT_OUTSIDE, FORMAT_ROOM, MAX_MEETING_FILES, MAX_MEETING_PEOPLE, MEETING_KINDS, REPEATS, day, durationText, meetingCreateUrl,
  meetingUrl, weekdayDate, type MeetingBase, type MeetingCheck, type MeetingDetail, type MeetingEmployee, type MeetingOptions, type RepeatRule,
} from './meetingApi';

type Guest = { key: number; _uuid?: number; name: string; organization: string; phone: string };
type Agenda = { key: number; _uuid?: number; title: string; presenter_id: number | null; minutes: number | null };
type Scope = 'one' | 'following';

let nextKey = 1;
const newGuest = (g?: Partial<Guest>): Guest => ({ key: nextKey++, name: '', organization: '', phone: '', ...g });
const newAgenda = (a?: Partial<Agenda>): Agenda => ({ key: nextKey++, title: '', presenter_id: null, minutes: null, ...a });

const LENGTHS = [30, 60, 90, 120];
const minutesOf = (value: Date | null) => (value ? value.getHours() * 60 + value.getMinutes() : 0);
const plusMinutes = (value: Date | null, minutes: number) => {
  const total = Math.min(minutesOf(value) + minutes, 23 * 60 + 55);
  return toTime(`${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`, '10:00');
};
/** ເວລາເລີ່ມທີ່ແນະນຳ: ຊົ່ວໂມງຖັດໄປ (ໃນເວລາວຽກ) ຖ້າເປັນມື້ນີ້, ຖ້າບໍ່ແມ່ນ 09:00 */
const firstStart = () => {
  const hour = moment().hour() + 1;
  return hour >= 8 && hour <= 16 ? toTime(`${String(hour).padStart(2, '0')}:00`, '09:00') : toTime('09:00', '09:00');
};
const firstDay = () => (moment().hour() >= 16 ? moment().add(1, 'day') : moment()).toDate();

const Field = ({ label, required, className = '', children }: { label: string; required?: boolean; className?: string; children: ReactNode }) => (
  <div className={`rs-form-group ${className}`}>
    <label className="form-label">{label}{required && <span className="text-danger">*</span>}</label>
    {children}
  </div>
);

/**
 * ນັດປະຊຸມ / ແກ້ນັດ (5 ຂັ້ນ) — 1 ເລື່ອງ ແລະ ເວລາ (+ ນັດຊ້ຳ), 2 ບ່ອນປະຊຸມ (ຫ້ອງທີ່ບໍ່ຫວ່າງ ກົດບໍ່ໄດ້), 3 ຄົນ (ປະທານ, ເລຂາ, ຜູ້ເຂົ້າຮ່ວມ, ແຂກ),
 * 4 ວາລະ, 5 ເອກະສານ (ຕອນນັດໃໝ່). ຂະນະທີ່ປ້ອນ ລະບົບກວດໃຫ້ເອງ (POST …/check): ຫ້ອງຫວ່າງບໍ, ໃຜຕິດປະຊຸມອື່ນ / ລາ / ພັກ, ກົງວັນພັກບໍ —
 * ຄົນຕິດ = ເຕືອນເທົ່ານັ້ນ, ຫ້ອງບໍ່ຫວ່າງ = ບັນທຶກບໍ່ໄດ້
 */
const MeetingForm = ({ base, meeting, defaultDate, onClose, onSaved }: {
  base: MeetingBase;
  /** null = ນັດໃໝ່ */
  meeting: MeetingDetail | null;
  defaultDate?: string;
  onClose: () => void;
  onSaved: (id: number) => void;
}) => {
  const t = useT();
  const [options, setOptions] = useState<MeetingOptions | null>(null);
  const branches = options?.branches ?? [];
  // ບັນຊີຂອງສາຂາ: API ສົ່ງມາສະເພາະພະນັກງານຂອງສາຂາຕົນ
  const limited = !!useMyBranches();
  const [title, setTitle] = useState(meeting?.title ?? '');
  const [detail, setDetail] = useState(meeting?.detail ?? '');
  const [kind, setKind] = useState(meeting?.kind ?? 'general');
  const [date, setDate] = useState<Date | null>(meeting ? moment(meeting.meeting_date).toDate() : defaultDate ? moment(defaultDate).toDate() : firstDay());
  const [start, setStart] = useState<Date | null>(() => (meeting ? toTime(meeting.start_time, '09:00') : defaultDate && defaultDate !== moment().format('YYYY-MM-DD') ? toTime('09:00', '09:00') : firstStart()));
  const [end, setEnd] = useState<Date | null>(() => (meeting ? toTime(meeting.end_time, '10:00') : null));
  const [isPrivate, setIsPrivate] = useState(meeting?.is_private ?? false);
  const [repeat, setRepeat] = useState<RepeatRule | 'none'>('none');
  const [until, setUntil] = useState<Date | null>(null);
  const [scope, setScope] = useState<Scope>('one');
  const [format, setFormat] = useState(meeting?.format ?? FORMAT_ROOM);
  const [roomId, setRoomId] = useState<number | null>(meeting?.room_id ?? null);
  const [place, setPlace] = useState(meeting?.place ?? '');
  const [link, setLink] = useState(meeting?.link ?? '');
  const [chairId, setChairId] = useState<number | null>(meeting?.chair_id ?? null);
  const [secretaryId, setSecretaryId] = useState<number | null>(meeting?.secretary_id ?? null);
  // ຄົນແທນ (substitute_for_id) ບໍ່ສົ່ງຄືນ — API ຮັກສາໄວ້ໃຫ້ຕາບໃດທີ່ເຈົ້າຂອງຍັງຢູ່ໃນລາຍຊື່
  const [people, setPeople] = useState<{ id: number; required: boolean }[]>(() =>
    (meeting?.people ?? []).filter((p) => !p.substitute_for_id).map((p) => ({ id: p.employee_id, required: p.required })));
  const [guests, setGuests] = useState<Guest[]>(() =>
    (meeting?.guests ?? []).map((g) => newGuest({ _uuid: g._uuid, name: g.name, organization: g.organization ?? '', phone: g.phone ?? '' })));
  const [agenda, setAgenda] = useState<Agenda[]>(() =>
    (meeting?.agenda.length ? meeting.agenda.map((a) => newAgenda({ _uuid: a._uuid, title: a.title, presenter_id: a.presenter_id, minutes: a.minutes })) : [newAgenda()]));
  const [files, setFiles] = useState<File[]>([]);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [check, setCheck] = useState<MeetingCheck | null>(null);
  const [checking, setChecking] = useState(false);

  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    let alive = true;
    getApi(`${base}/options`)
      .then((res) => {
        if (!alive) return;
        const data: MeetingOptions = res.data.data;
        setOptions(data);
        // ນັດໃໝ່: ຜູ້ນັດເປັນປະທານໄວ້ກ່ອນ (ປ່ຽນໄດ້)
        if (!meeting && data.me) setChairId((cur) => cur ?? data.me);
        if (!meeting && data.rooms.length === 1) setRoomId((cur) => cur ?? data.rooms[0]._uuid);
        if (!meeting && !data.rooms.length) setFormat((cur) => (cur === FORMAT_ROOM ? FORMAT_OUTSIDE : cur));
      })
      .catch((error) => {
        Notific.error(getErrorMessage(error));
        closeRef.current();
      });
    return () => {
      alive = false;
    };
  }, [base, meeting]);

  const endValue = end ?? plusMinutes(start, 60);
  const startText = toHHmm(start);
  const endText = toHHmm(endValue);
  const length = minutesOf(endValue) - minutesOf(start);
  const dateText = toApiDate(date);
  const untilText = toApiDate(until);
  const repeating = !meeting && repeat !== 'none';
  /** ເປີດປະຊຸມແລ້ວ — ປ່ຽນເວລານັດບໍ່ໄດ້ (ເວລາຈິງ ແກ້ຢູ່ແຜ່ນປະຊຸມ) */
  const timeLocked = !!meeting?.actual_start;

  // ຄົນທັງໝົດທີ່ຮູ້ຈັກ: ພະນັກງານທີ່ເຮັດວຽກຢູ່ + ຄົນໃນນັດເກົ່າທີ່ລາອອກແລ້ວ
  const known = useMemo(() => {
    const map = new Map<number, MeetingEmployee>((options?.employees ?? []).map((e) => [e._uuid, e]));
    for (const p of meeting?.people ?? []) {
      if (!map.has(p.employee_id)) map.set(p.employee_id, { ...p, _uuid: p.employee_id, department_id: null, branch_id: null });
    }
    return map;
  }, [options, meeting]);

  // ປະທານ ແລະ ເລຂາ ເຂົ້າຮ່ວມສະເໝີ (ຕ້ອງເຂົ້າ) ແລະ ຢູ່ແຖວເທິງ
  const leads = [chairId, secretaryId].filter((id): id is number => !!id);
  const rows = [
    ...leads.map((id) => ({ id, required: true })),
    ...people.filter((p) => !leads.includes(p.id)),
  ];
  const ids = rows.map((r) => r.id);
  const addPeople = (added: number[]) => {
    const fresh = added.filter((id) => !ids.includes(id));
    if (!fresh.length) return Notific.warning('mtgAllAdded');
    if (ids.length + fresh.length > MAX_MEETING_PEOPLE) return Notific.warning('mtgPeopleMax');
    setPeople([...people, ...fresh.map((id) => ({ id, required: true }))]);
  };
  const removePerson = (id: number) => setPeople(people.filter((p) => p.id !== id));
  const employees = options?.employees ?? [];
  // ປຸ່ມ "ທັງພະແນກ / ທັງສາຂາ" ມີສະເພາະບ່ອນທີ່ມີຄົນໃຫ້ເລືອກ
  const departmentsToAdd = (options?.departments ?? []).filter((d) => employees.some((e) => e.department_id === d._uuid));
  const branchesToAdd = branches.filter((b) => employees.some((e) => e.branch_id === b._uuid));

  // ກວດຫ້ອງ / ຄົນຕິດ ເອງ ຫຼັງປ້ອນຢຸດ 400ms
  const checkable = !!options && !!dateText && !!startText && endText > startText && (!repeating || (!!untilText && untilText > dateText));
  const checkBody = checkable ? JSON.stringify({
    id: meeting?._uuid, meeting_date: dateText, start_time: startText, end_time: endText, room_id: format === FORMAT_ROOM ? roomId : null, employee_ids: ids,
    ...(repeating ? { repeat_rule: repeat, repeat_until: untilText } : {}),
  }) : null;
  useEffect(() => {
    if (!checkBody) {
      setCheck(null);
      return undefined;
    }
    let alive = true;
    const timer = window.setTimeout(async () => {
      try {
        setChecking(true);
        const res = await postApi(`${base}/check`, JSON.parse(checkBody));
        if (alive) setCheck(res.data.data);
      } catch {
        // ກວດບໍ່ໄດ້ = ບໍ່ເຕືອນ; ຕອນບັນທຶກ API ກວດຄືນອີກເທື່ອ
        if (alive) setCheck(null);
      } finally {
        if (alive) setChecking(false);
      }
    }, 400);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [base, checkBody]);

  const busyRoom = (id: number) => check?.busy_rooms.find((r) => r.room_id === id);
  const reasonsOf = (id: number) => check?.people.find((p) => p.employee_id === id)?.reasons ?? [];
  const conflicts = check?.people.length ?? 0;
  const roomBusy = format === FORMAT_ROOM && !!roomId && !!check?.room_dates.length;

  const written = agenda.filter((a) => a.title.trim());
  const agendaMinutes = written.reduce((sum, a) => sum + (a.minutes ?? 0), 0);
  const setAgendaRow = (key: number, patch: Partial<Agenda>) => setAgenda(agenda.map((a) => (a.key === key ? { ...a, ...patch } : a)));
  const moveAgenda = (index: number, by: number) => {
    const next = [...agenda];
    const [row] = next.splice(index, 1);
    next.splice(index + by, 0, row);
    setAgenda(next);
  };
  const setGuestRow = (key: number, patch: Partial<Guest>) => setGuests(guests.map((g) => (g.key === key ? { ...g, ...patch } : g)));

  const drop = useFileDrop({ saved: 0, pending: files, max: MAX_MEETING_FILES, maxWarning: 'mtgFileMax', onAdd: (added) => setFiles([...files, ...added]) });

  const placeDone = format === FORMAT_ROOM ? !!roomId && !roomBusy : format === FORMAT_ONLINE ? true : !!place.trim();
  const peopleDone = !!chairId && ids.length + guests.filter((g) => g.name.trim()).length > 1;

  /** ເລືອກນັດຊ້ຳ → ໃສ່ວັນສຸດທ້າຍໃຫ້ກ່ອນ (ແກ້ໄດ້) ເພື່ອໃຫ້ກວດຫ້ອງ ແລະ ນັບຄັ້ງໄດ້ທັນທີ */
  const changeRepeat = (rule: RepeatRule | 'none') => {
    setRepeat(rule);
    if (rule !== 'none') setUntil(moment(date ?? undefined).add(rule === 'daily' ? 1 : rule === 'weekly' ? 3 : 6, 'months').toDate());
  };

  /** ຍັງບໍ່ຄົບ → ເຕືອນ ແລະ ເລື່ອນໄປຫາຂັ້ນຕອນທີ່ຕ້ອງແກ້ */
  const stopAt = (step: number, message: string) => {
    bodyRef.current?.querySelectorAll('.acc-book-step')[step - 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return Notific.warning(message);
  };

  const submit = async () => {
    if (!title.trim()) return stopAt(1, 'mtgTitleRequired');
    if (!dateText || !startText) return stopAt(1, 'mtgTimeRequired');
    if (endText <= startText) return stopAt(1, 'mtgEndAfterStart');
    if (repeating && (!untilText || untilText <= dateText)) return stopAt(1, 'mtgRepeatUntilRequired');
    if (format === FORMAT_ROOM && !roomId) return stopAt(2, 'mtgRoomRequired');
    if (roomBusy) return stopAt(2, 'mtgRoomBusyWarning');
    if (format === FORMAT_OUTSIDE && !place.trim()) return stopAt(2, 'mtgPlaceRequired');
    if (!chairId) return stopAt(3, 'mtgChairRequired');
    if (!peopleDone) return stopAt(3, 'mtgPeopleRequired');
    const body = {
      title: title.trim(),
      detail: detail.trim(),
      kind,
      format,
      room_id: format === FORMAT_ROOM ? roomId : null,
      place: format === FORMAT_OUTSIDE ? place.trim() : null,
      link: format === FORMAT_ONLINE ? link.trim() : null,
      meeting_date: dateText,
      start_time: startText,
      end_time: endText,
      is_private: isPrivate,
      chair_id: chairId,
      secretary_id: secretaryId,
      people: rows.map((r) => ({ employee_id: r.id, required: r.required })),
      guests: guests.filter((g) => g.name.trim()).map((g) => ({ _uuid: g._uuid, name: g.name.trim(), organization: g.organization.trim(), phone: g.phone.trim() })),
      agenda: written.map((a) => ({ _uuid: a._uuid, title: a.title.trim(), presenter_id: a.presenter_id, minutes: a.minutes })),
      ...(repeating ? { repeat_rule: repeat, repeat_until: untilText } : {}),
      ...(meeting ? { scope } : {}),
    };
    try {
      setSaving(true);
      const res = meeting ? await putApi(meetingUrl(base, meeting._uuid), body) : await postApi(meetingCreateUrl(base), body);
      const id: number = res.data.data._uuid;
      const failed: string[] = [];
      // ເທື່ອລະໄຟລ໌ — ບໍ່ໃຫ້ຄຳຂໍໃຫຍ່ເກີນຂີດຈຳກັດຂອງ nginx
      for (const file of files) {
        const form = new FormData();
        form.append('files', file);
        try {
          await postApi(meetingUrl(base, id, 'file'), form);
        } catch {
          failed.push(file.name);
        }
      }
      if (failed.length) Notific.error(`${t('mtgFilesFailed')} ${failed.join(', ')}`);
      else Notific.success(res.data.message ?? 'saveSuccessDone');
      onSaved(id);
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const employeeData = [...known.values()].map((e) => ({
    value: e._uuid, label: `${e.emp_code} ${personName(e)}`, employee: { ...e, department: e.department ? { depart_name: e.department } : null },
  }));
  const pickerPeople: TaskPerson[] = employees.map((e) => ({
    employee_id: e._uuid, emp_code: e.emp_code, first_name: e.first_name, last_name: e.last_name, profile_url: e.profile_url,
    department: e.department_id && e.department ? { _uuid: e.department_id, depart_name: e.department } : null, branch: e.branch,
  }));
  const presenters = rows.flatMap((r) => employeeData.find((e) => e.value === r.id) ?? []);
  const pickerProps = { block: true, popupClassName: 'acc-book-menu', renderOption: employeeLabel, renderValue: employeeLabel, locale: { searchPlaceholder: t('search') }, placeholder: t('select') };

  return (
    <>
      <SettingModal title={t(meeting ? 'mtgEdit' : 'mtgNew')} hint={t('mtgFormHint')} icon="fa-people-arrows" saving={saving} onClose={onClose} onSubmit={submit}
        className="is-steps mtg-form" keyboard={false} wide
        submit={{ label: t(meeting ? 'save' : 'mtgSendInvite'), icon: meeting ? 'fa-check' : 'fa-paper-plane', disabled: !options }}
      >
        {!options ? (
          <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
        ) : (
          <div ref={bodyRef} {...drop.dropProps}>
            <Form fluid>
              <FormStep no={1} done={!!title.trim() && !!dateText && endText > startText && (!repeating || !!untilText)} title={t('mtgStepWhat')} hint={t('mtgStepWhatHint')}
                note={length > 0 ? <><i className="fa-regular fa-clock" /> {durationText(startText, endText, t)}</> : undefined}
              >
                <Field label={t('mtgTitle')} required className="is-wide">
                  <Input value={title} onChange={setTitle} maxLength={200} placeholder={t('mtgTitlePlaceholder')} autoFocus={!meeting} />
                </Field>
                <ChoiceTiles className="is-wide mtg-kinds" label={t('mtgKind')} value={kind} onChange={setKind}
                  options={MEETING_KINDS.map((k) => ({ value: k.value, label: t(k.label), icon: k.icon }))}
                />
                <div className="is-wide acc-book-trio">
                  <Field label={t('mtgDate')} required>
                    <DatePicker value={date} onChange={setDate} oneTap format="dd/MM/yyyy" block cleanable={false} disabled={timeLocked} />
                  </Field>
                  <Field label={t('mtgStart')} required>
                    <TimePicker value={start} disabled={timeLocked} block cleanable={false} format="HH:mm" hideMinutes={(m: number) => m % 5 !== 0}
                      onChange={(v) => {
                        // ຮັກສາຄວາມຍາວຂອງປະຊຸມ ເມື່ອເລື່ອນເວລາເລີ່ມ
                        if (v) setEnd(plusMinutes(v, length > 0 ? length : 60));
                        setStart(v);
                      }}
                    />
                  </Field>
                  <Field label={t('mtgEnd')} required>
                    <TimePicker value={endValue} onChange={setEnd} disabled={timeLocked} block cleanable={false} format="HH:mm" hideMinutes={(m: number) => m % 5 !== 0} />
                  </Field>
                </div>
                {timeLocked ? <p className="is-wide mtg-hint"><i className="fa-solid fa-lock" /> {t('mtgTimeLocked')}</p> : <div className="is-wide mtg-lengths">
                  {LENGTHS.map((m) => (
                    <button key={m} type="button" className={length === m ? 'is-on' : ''} onClick={() => setEnd(plusMinutes(start, m))}>
                      {durationText('00:00', `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, t)}
                    </button>
                  ))}
                </div>}
                {check?.holiday && (
                  <p className="is-wide hr-note is-warn"><i className="fa-solid fa-umbrella-beach" /> {t('mtgOnHoliday')}: {check.holiday}</p>
                )}
                {!meeting && (
                  <>
                    <ChoiceTiles<RepeatRule | 'none'> className="is-wide" label={t('mtgRepeat')} value={repeat} onChange={changeRepeat} options={[
                      { value: 'none', label: t('mtgRepeatNone'), icon: 'fa-calendar-day' },
                      ...REPEATS.map((r) => ({ value: r.value, label: t(r.label), icon: r.icon })),
                    ]} />
                    {repeat !== 'none' && (
                      <>
                        <Field label={t('mtgRepeatUntil')} required>
                          <DatePicker value={until} onChange={setUntil} oneTap format="dd/MM/yyyy" block placement="autoVerticalStart"
                            shouldDisableDate={(d) => !!date && (!moment(d).isAfter(date, 'day') || moment(d).diff(date, 'days') > 365)}
                          />
                        </Field>
                        <div className="mtg-repeat-count">
                          {check && untilText ? (
                            <>
                              <b>{check.dates.length} {t('mtgTimes')}</b>
                              <small title={check.dates.map(day).join(', ')}>
                                {check.dates.slice(0, 5).map((d) => moment(d).format('DD/MM')).join(', ')}{check.dates.length > 5 ? ' …' : ''}
                                {!!check.skipped.length && ` · ${t('mtgSkipHolidays')} ${check.skipped.length}`}
                              </small>
                            </>
                          ) : <small>{t('mtgRepeatHint')}</small>}
                        </div>
                      </>
                    )}
                  </>
                )}
                {meeting?.series && meeting.series.total > meeting.series.position && (
                  <ChoiceTiles<Scope> className="is-wide" label={t('mtgScope')} value={scope} onChange={setScope} options={[
                    { value: 'one', label: t('mtgScopeOne'), icon: 'fa-calendar-day', hint: `${t('mtgSeriesNo')} ${meeting.series.position}/${meeting.series.total}` },
                    { value: 'following', label: t('mtgScopeFollowing'), icon: 'fa-forward', hint: t('mtgScopeFollowingHint') },
                  ]} />
                )}
                <Field label={t('mtgDetail')} className="is-wide">
                  <Input as="textarea" rows={2} value={detail} onChange={setDetail} maxLength={5000} placeholder={t('mtgDetailPlaceholder')} />
                </Field>
                <SwitchRow className={`is-wide mtg-private${isPrivate ? ' is-on' : ''}`} checked={isPrivate} onChange={setIsPrivate} label={t('mtgPrivate')} end>
                  <i className={`fa-solid ${isPrivate ? 'fa-lock' : 'fa-lock-open'}`} />
                  <span><b>{t('mtgPrivate')}</b><small>{t('mtgPrivateHint')}</small></span>
                </SwitchRow>
              </FormStep>

              <FormStep no={2} done={placeDone} title={t('mtgStepPlace')} hint={t('mtgStepPlaceHint')}
                note={checking ? <><i className="fa-solid fa-spinner fa-spin" /> {t('mtgChecking')}</> : undefined}
              >
                <ChoiceTiles className="is-wide" label={t('mtgFormat')} value={format} onChange={setFormat}
                  options={FORMATS.map((f) => ({ value: f.value, label: t(f.label), hint: t(f.hint), icon: f.icon }))}
                />
                {format === FORMAT_ROOM && (
                  <div className="is-wide rs-form-group">
                    <label className="form-label">{t('mtgRoom')}<span className="text-danger">*</span></label>
                    {options.rooms.length ? (
                      <div className="mtg-rooms" role="radiogroup">
                        {options.rooms.map((room) => {
                          const busy = busyRoom(room._uuid);
                          const on = roomId === room._uuid;
                          const branch = branches.find((b) => b._uuid === room.branch_id);
                          const small = !!room.seats && rows.length + guests.filter((g) => g.name.trim()).length > room.seats;
                          return (
                            <button key={room._uuid} type="button" role="radio" aria-checked={on} disabled={!!busy && !on}
                              className={`${on ? 'is-active' : ''}${busy ? ' is-busy' : ''}`} onClick={() => setRoomId(room._uuid)}
                            >
                              <i className={`fa-solid ${busy ? 'fa-door-closed' : 'fa-door-open'}`} />
                              <span>
                                <b>{room.name}</b>
                                <small>
                                  {[branch?.name, room.seats ? `${room.seats} ${t('mtgSeats')}` : null].filter(Boolean).join(' · ') || room.note || '—'}
                                </small>
                                {busy ? <em className="is-busy">{t('mtgBusy')} {busy.start_time}–{busy.end_time}</em>
                                  : small ? <em className="is-small">{t('mtgRoomSmall')}</em>
                                    : check ? <em>{t('mtgFree')}</em> : null}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="hr-note is-warn"><i className="fa-solid fa-circle-info" /> {t('mtgNoRooms')}</p>
                    )}
                    {roomBusy && !busyRoom(roomId!) && (
                      <p className="hr-note is-warn mt-2">
                        <i className="fa-solid fa-triangle-exclamation" /> {t('mtgRoomBusyDays')}: {check!.room_dates.slice(0, 5).map((d) => day(d.meeting_date)).join(', ')}
                        {check!.room_dates.length > 5 ? ' …' : ''}
                      </p>
                    )}
                  </div>
                )}
                {format === FORMAT_ONLINE && (
                  <Field label={t('mtgLink')} className="is-wide">
                    <Input value={link} onChange={setLink} maxLength={500} placeholder="https://meet.google.com/…" inputMode="url" />
                  </Field>
                )}
                {format === FORMAT_OUTSIDE && (
                  <Field label={t('mtgPlace')} required className="is-wide">
                    <Input value={place} onChange={setPlace} maxLength={255} placeholder={t('mtgPlacePlaceholder')} />
                  </Field>
                )}
              </FormStep>

              <FormStep no={3} done={peopleDone} title={t('mtgStepPeople')} hint={t(limited ? 'mtgStepPeopleBranchHint' : 'mtgStepPeopleHint')}
                note={<><i className="fa-solid fa-users" /> {ids.length} {t('mtgPeople')}</>}
              >
                <Field label={t('mtgChair')} required>
                  <SelectPicker {...pickerProps} data={employeeData.filter((e) => e.value !== secretaryId)} value={chairId} onChange={setChairId} cleanable={false} />
                </Field>
                <Field label={t('mtgSecretary')}>
                  <SelectPicker {...pickerProps} data={employeeData.filter((e) => e.value !== chairId)} value={secretaryId} onChange={setSecretaryId} placeholder={t('mtgSecretaryNone')} />
                </Field>
                <div className="is-wide mtg-add-people">
                  <button type="button" className="acc-class-add" onClick={() => setPicking(true)}><i className="fa-solid fa-user-plus" /> {t('mtgPickPeople')}</button>
                  {!!departmentsToAdd.length && (
                    <FilterSelect<number> data={departmentsToAdd.map((d) => ({ value: d._uuid, label: d.depart_name }))} value={null} placeholder={t('mtgAddDepartment')} width={210}
                      onChange={(id) => id && addPeople(employees.filter((e) => e.department_id === id).map((e) => e._uuid))}
                    />
                  )}
                  {branchesToAdd.length > 1 && (
                    <FilterSelect<number> data={branchesToAdd.map((b) => ({ value: b._uuid, label: b.name }))} value={null} placeholder={t('mtgAddBranch')} width={190}
                      onChange={(id) => id && addPeople(employees.filter((e) => e.branch_id === id).map((e) => e._uuid))}
                    />
                  )}
                </div>
                {conflicts > 0 && (
                  <p className="is-wide hr-note is-warn"><i className="fa-solid fa-triangle-exclamation" /> {t('mtgConflictNote').replace('{n}', String(conflicts))}</p>
                )}
                {!!rows.length && (
                  <ul className="is-wide mtg-people">
                    {rows.map((row) => {
                      const p = known.get(row.id);
                      const role = row.id === chairId ? 'mtgChair' : row.id === secretaryId ? 'mtgSecretary' : null;
                      const reasons = reasonsOf(row.id);
                      return (
                        <li key={row.id} className={reasons.length ? 'is-conflict' : ''}>
                          <HrAvatar url={p?.profile_url} name={p?.first_name} size="sm" />
                          <span className="mtg-people-name">
                            <b>{personName(p)}</b>
                            <small>{[p?.position, p?.department].filter(Boolean).join(' · ') || p?.emp_code}</small>
                          </span>
                          {!!reasons.length && <span className="mtg-reasons">{reasons.map((r) => <em key={r.text}><i className="fa-solid fa-triangle-exclamation" /> {r.text}</em>)}</span>}
                          {role ? <span className="mtg-chip is-chair">{t(role)}</span> : (
                            <button type="button" className={`mtg-required${row.required ? ' is-on' : ''}`} title={t('mtgRequiredHint')}
                              onClick={() => setPeople(people.map((x) => (x.id === row.id ? { ...x, required: !x.required } : x)))}
                            >
                              {t(row.required ? 'mtgRequired' : 'mtgOptional')}
                            </button>
                          )}
                          <button type="button" className="acc-gl-act is-danger" aria-label={t('delete')} title={t('delete')} disabled={!!role} onClick={() => removePerson(row.id)}>
                            <i className="fa-solid fa-xmark" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="is-wide mtg-guests">
                  <header>
                    <b>{t('mtgGuests')}</b>
                    <small>{t('mtgGuestsHint')}</small>
                  </header>
                  {guests.map((g) => (
                    <div key={g.key} className="mtg-guest-row">
                      <Input value={g.name} onChange={(v) => setGuestRow(g.key, { name: v })} maxLength={150} placeholder={t('mtgGuestName')} />
                      <Input value={g.organization} onChange={(v) => setGuestRow(g.key, { organization: v })} maxLength={150} placeholder={t('mtgGuestOrg')} />
                      <Input value={g.phone} onChange={(v) => setGuestRow(g.key, { phone: v })} maxLength={30} placeholder={t('mtgGuestPhone')} inputMode="tel" />
                      <button type="button" className="acc-gl-act is-danger" aria-label={t('delete')} title={t('delete')} onClick={() => setGuests(guests.filter((x) => x.key !== g.key))}>
                        <i className="fa-solid fa-xmark" />
                      </button>
                    </div>
                  ))}
                  <button type="button" className="mtg-add-row" disabled={guests.length >= 30} onClick={() => setGuests([...guests, newGuest()])}>
                    <i className="fa-solid fa-plus" /> {t('mtgAddGuest')}
                  </button>
                </div>
              </FormStep>

              <FormStep no={4} done={!!written.length} title={t('mtgStepAgenda')} hint={t('mtgStepAgendaHint')}
                note={agendaMinutes > 0 ? (
                  <span className={agendaMinutes > length ? 'mtg-over' : ''}><i className="fa-regular fa-clock" /> {agendaMinutes}/{length} {t('attMin')}</span>
                ) : undefined}
              >
                <div className="is-wide mtg-agenda-edit">
                  {agenda.map((a, i) => (
                    <div key={a.key} className="mtg-agenda-row">
                      <span className="mtg-agenda-no">{i + 1}</span>
                      <Input value={a.title} onChange={(v) => setAgendaRow(a.key, { title: v })} maxLength={255} placeholder={t('mtgAgendaPlaceholder')} />
                      <SelectPicker {...pickerProps} data={presenters} value={a.presenter_id} onChange={(v) => setAgendaRow(a.key, { presenter_id: v })} placeholder={t('mtgPresenter')} placement="autoVerticalStart" />
                      <InputNumber value={a.minutes ?? ''} min={1} max={600} placeholder={t('attMin')} controls={false}
                        onChange={(v) => setAgendaRow(a.key, { minutes: v === null || v === '' ? null : Number(v) || null })}
                      />
                      <span className="mtg-agenda-acts">
                        <button type="button" className="acc-gl-act" aria-label={t('mtgMoveUp')} title={t('mtgMoveUp')} disabled={i === 0} onClick={() => moveAgenda(i, -1)}><i className="fa-solid fa-chevron-up" /></button>
                        <button type="button" className="acc-gl-act" aria-label={t('mtgMoveDown')} title={t('mtgMoveDown')} disabled={i === agenda.length - 1} onClick={() => moveAgenda(i, 1)}><i className="fa-solid fa-chevron-down" /></button>
                        <button type="button" className="acc-gl-act is-danger" aria-label={t('delete')} title={t('delete')} onClick={() => setAgenda(agenda.filter((x) => x.key !== a.key))}><i className="fa-solid fa-xmark" /></button>
                      </span>
                    </div>
                  ))}
                  <button type="button" className="mtg-add-row" disabled={agenda.length >= 40} onClick={() => setAgenda([...agenda, newAgenda()])}>
                    <i className="fa-solid fa-plus" /> {t('mtgAddAgenda')}
                  </button>
                </div>
              </FormStep>

              {!meeting && (
                <FormStep no={5} done={!!files.length} title={t('mtgStepFiles')} hint={t(repeating ? 'mtgStepFilesRepeatHint' : 'mtgStepFilesHint')}
                  note={files.length ? files.length : undefined}
                >
                  <div className="is-wide">
                    <FileDropField files={[]} pending={files} dragging={drop.dragging} note={t('mtgFileNote')} onPick={drop.add} onDownload={() => undefined}
                      onRemovePending={(file) => setFiles(files.filter((f) => f !== file))}
                    />
                  </div>
                </FormStep>
              )}
              {dateText && length > 0 && (
                <p className="mtg-form-summary">
                  <i className="fa-regular fa-calendar-check" /> <b>{weekdayDate(dateText, t)}</b> · {startText}–{endText}
                  {repeating && check && untilText ? ` · ${check.dates.length} ${t('mtgTimes')}` : ''} · {ids.length} {t('mtgPeople')}
                </p>
              )}
            </Form>
          </div>
        )}
      </SettingModal>
      {picking && (
        <TaskAssigneePicker people={pickerPeople} value={ids.filter((id) => pickerPeople.some((p) => p.employee_id === id))}
          onChange={(next) => {
            const keep = rows.filter((r) => next.includes(r.id) || !pickerPeople.some((p) => p.employee_id === r.id));
            setPeople([...keep.filter((r) => !leads.includes(r.id)), ...next.filter((id) => !ids.includes(id)).map((id) => ({ id, required: true }))]);
          }}
          onClose={() => setPicking(false)} title={t('mtgPickPeople')} hint={t('mtgPickPeopleHint')} max={MAX_MEETING_PEOPLE} maxWarning="mtgPeopleMax"
        />
      )}
    </>
  );
};

export default MeetingForm;
