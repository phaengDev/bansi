import { useEffect, useState, type ReactNode } from 'react';
import { DateRangePicker } from 'rsuite';
import moment from 'moment';
import { getApi, putApi } from '../../../utils/configApi';
import { useDataChanged } from '../../../utils/hook/useDataChanged';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { ListState, SearchBox } from '../../account/setting/settingKit';
import { personName } from '../appraisal/appraisalApi';
import { refreshMyInbox } from '../../me/meInbox';
import type { MyIntent } from '../../me/meApi';
import { HR_MEETINGS, MINUTES_APPROVED, MY_MEETINGS, RSVP_YES, meetingListUrl, meetingUrl, placeText, type Meeting, type MeetingBase, type MeetingList as ListData } from './meetingApi';
import { useBranchView } from '../branch/branchKit';
import { DateBlock, MeetingCard } from './meetingKit';
import MeetingForm from './MeetingForm';
import MeetingSheet from './MeetingSheet';
import { useStartMeeting } from './MeetingSession';

type Tab = 'mine' | 'upcoming' | 'minutes' | 'done' | 'cancelled';
const TABS: { key: Tab; label: string; icon: string; match: (m: Meeting) => boolean; newestFirst?: boolean }[] = [
  { key: 'mine', label: 'mtgTabMine', icon: 'fa-bell', match: (m) => m.needs.length > 0 },
  { key: 'upcoming', label: 'mtgTabUpcoming', icon: 'fa-calendar-day', match: (m) => ['upcoming', 'due', 'live'].includes(m.state) },
  { key: 'minutes', label: 'mtgTabMinutes', icon: 'fa-pen-to-square', match: (m) => m.state === 'ended' && m.minutes_status !== MINUTES_APPROVED, newestFirst: true },
  { key: 'done', label: 'mtgTabDone', icon: 'fa-circle-check', match: (m) => m.state === 'ended' && m.minutes_status === MINUTES_APPROVED, newestFirst: true },
  { key: 'cancelled', label: 'mtgTabCancelled', icon: 'fa-ban', match: (m) => m.state === 'cancelled', newestFirst: true },
];
/** ບໍ່ໄດ້ເລືອກຊ່ວງ: 3 ເດືອນກ່ອນ → 9 ເດືອນໜ້າ (API ໃຫ້ບໍ່ເກີນ 400 ມື້) */
const defaultRange = () => ({ from: moment().subtract(90, 'days').format('YYYY-MM-DD'), to: moment().add(270, 'days').format('YYYY-MM-DD') });

/**
 * ລາຍການປະຊຸມ — ຈັດກຸ່ມຕາມມື້; ແຖບ: ລໍຂ້ອຍ, ຈະມາເຖິງ, ລໍບົດບັນທຶກ, ສຳເລັດແລ້ວ, ຍົກເລີກ. ໃຊ້ຮ່ວມ: ໜ້າຕ່າງ ການປະຊຸມ (HR) ແລະ ຂອງຂ້ອຍ.
 * ນັດໃໝ່ໄດ້ ເມື່ອ API ບອກ can_create. intent = ເປີດນັດ / ຟອມ ຈາກແຈ້ງເຕືອນ ຫຼື ປະຕິທິນ
 */
const MeetingList = ({ base, tools, reloadKey = 0, intent, onIntentDone }: {
  base: MeetingBase;
  /** ປຸ່ມເພີ່ມໃນແຖບເຄື່ອງມື (HR: ຫ້ອງປະຊຸມ) */
  tools?: ReactNode;
  /** ປ່ຽນຄ່າ = ໂຫຼດໃໝ່ */
  reloadKey?: number;
  intent?: MyIntent | null;
  onIntentDone?: () => void;
}) => {
  const t = useT();
  const [list, setList] = useState<ListData | null>(null);
  const [range, setRange] = useState<[Date, Date] | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [keyword, setKeyword] = useState('');
  /** ແຜ່ນທີ່ເປີດຢູ່ — closing = ເຂົ້າໄປຂັ້ນ ປິດປະຊຸມ ເລີຍ */
  const [opening, setOpening] = useState<{ id: number; closing?: boolean } | null>(null);
  const [creating, setCreating] = useState<{ date?: string } | null>(null);
  const [accepting, setAccepting] = useState<number | null>(null);
  const branches = useBranchView();

  const load = async () => {
    const params = range ? { from: moment(range[0]).format('YYYY-MM-DD'), to: moment(range[1]).format('YYYY-MM-DD') } : defaultRange();
    try {
      const res = await getApi(meetingListUrl(base), { params });
      setList(res.data);
    } catch (error) {
      setList((cur) => cur ?? { data: [], from: '', to: '', today: moment().format('YYYY-MM-DD'), can_create: false });
      Notific.error(getErrorMessage(error));
    }
  };
  useEffect(() => {
    load();
  }, [base, range, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!intent) return;
    if (intent.action === 'open') setOpening({ id: intent.id });
    if (intent.action === 'new') setCreating({ date: intent.date });
    onIntentDone?.();
  }, [intent, onIntentDone]);

  const changed = () => {
    load();
    refreshMyInbox();
  };
  useDataChanged('meeting', changed);
  const { start, starting } = useStartMeeting(base, (d) => {
    changed();
    setOpening({ id: d._uuid });
  });
  const accept = async (meeting: Meeting) => {
    try {
      setAccepting(meeting._uuid);
      const res = await putApi(meetingUrl(MY_MEETINGS, meeting._uuid, 'rsvp'), { answer: RSVP_YES });
      Notific.success(res.data.message ?? 'saveSuccessDone');
      changed();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setAccepting(null);
    }
  };

  /** HR ທຸກສາຂາ: ເລືອກສາຂາ = ປະຊຸມທີ່ມີຄົນຂອງສາຂານັ້ນ */
  const rows = (list?.data ?? []).filter((m) => branches.branch === null || m.branch_ids?.includes(branches.branch));
  const mine = rows.filter((m) => m.needs.length).length;
  const active: Tab = tab ?? (base === MY_MEETINGS && mine ? 'mine' : 'upcoming');
  const current = TABS.find((x) => x.key === active)!;
  const q = keyword.trim().toLowerCase();
  const shown = rows.filter((m) => current.match(m) && (!q || `${m.title} ${personName(m.chair)} ${placeText(m, t)} ${m.faces.map(personName).join(' ')}`.toLowerCase().includes(q)));
  const byDay = new Map<string, Meeting[]>();
  for (const m of shown) byDay.set(m.meeting_date, [...(byDay.get(m.meeting_date) ?? []), m]);
  const days = [...byDay.entries()].sort(([a], [b]) => (current.newestFirst ? b.localeCompare(a) : a.localeCompare(b)));

  return (
    <div className="acs-page mtg-page">
      <div className="acs-toolbar">
        <div className="acc-type-segment" role="tablist">
          {TABS.filter((x) => x.key !== 'mine' || mine > 0 || active === 'mine').map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={active === x.key} className={`${active === x.key ? 'is-active' : ''}${x.key === 'mine' ? ' mtg-tab-mine' : ''}`} onClick={() => setTab(x.key)}>
              <i className={`fa-solid ${x.icon}`} /> {t(x.label)} <em>{rows.filter(x.match).length}</em>
            </button>
          ))}
        </div>
        <span className="mtg-toolbar-gap" />
        {base === HR_MEETINGS && branches.filter}
        <SearchBox value={keyword} onChange={setKeyword} placeholder={t('mtgSearch')} />
        <DateRangePicker className="mtg-range" format="dd/MM/yyyy" character=" – " value={range} onChange={(v) => setRange(v as [Date, Date] | null)} placeholder={t('mtgRange')} placement="bottomEnd" showOneCalendar />
        {tools}
        {list?.can_create && (
          <button type="button" className="acc-class-add" onClick={() => setCreating({})}><i className="fa-solid fa-plus" /> {t('mtgNew')}</button>
        )}
      </div>

      <ListState loading={!list} empty={false} icon="fa-people-arrows">
        {!days.length ? (
          <div className="acc-class-empty">
            <i className={`fa-solid ${current.icon}`} />
            <p>{t(q ? 'noData' : active === 'mine' ? 'mtgEmptyMine' : active === 'upcoming' ? 'mtgEmptyUpcoming' : active === 'minutes' ? 'mtgEmptyMinutes' : 'noData')}</p>
            {active === 'upcoming' && !q && list?.can_create && (
              <button type="button" className="acc-class-add mt-2" onClick={() => setCreating({})}><i className="fa-solid fa-plus" /> {t('mtgNew')}</button>
            )}
          </div>
        ) : (
          <div className="mtg-days">
            {days.map(([date, meetings]) => (
              <section key={date} className="mtg-day">
                <DateBlock date={date} today={list?.today} />
                <div>
                  {meetings.map((m) => (
                    <MeetingCard key={m._uuid} meeting={m} onOpen={() => setOpening({ id: m._uuid })} onAccept={() => accept(m)} accepting={accepting === m._uuid}
                      onStart={() => start(m)} starting={starting === m._uuid} onEnd={() => setOpening({ id: m._uuid, closing: true })}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </ListState>

      {opening && <MeetingSheet key={opening.id} id={opening.id} closing={opening.closing} base={base} onClose={() => setOpening(null)} onChanged={changed} />}
      {creating && <MeetingForm base={base} meeting={null} defaultDate={creating.date} onClose={() => setCreating(null)} onSaved={() => { setTab('upcoming'); changed(); }} />}
    </div>
  );
};

export default MeetingList;
