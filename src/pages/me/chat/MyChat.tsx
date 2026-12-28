import { useEffect, useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useGetData } from '../../hr/attendance/attendanceApi';
import { HrAvatar } from '../../hr/hrKit';
import { usePeopleBranches } from '../../hr/branch/branchKit';
import { DepartmentFilter, SearchBox } from '../../account/setting/settingKit';
import type { Colleague, ColleagueData, MyIntent } from '../meApi';
import ChatThread from './ChatThread';
import { RoomFace, Ticks } from './ChatBubble';
import { nameOf, type ChatRoom } from './chatApi';
import { chatPreview, isMine, refreshChats, selectRoom, startRoom, titleOf, typingText, useChats } from './chatStore';

const whenOf = (at: string) => (moment(at).isSame(moment(), 'day') ? moment(at).format('HH:mm') : moment(at).isSame(moment(), 'year') ? moment(at).format('DD/MM') : moment(at).format('DD/MM/YY'));

const RoomRow = ({ room, active, typing, onOpen }: { room: ChatRoom; active: boolean; typing: string | null; onOpen: () => void }) => {
  const t = useT();
  const { last } = room;
  const mine = !!last && isMine(last);
  const system = last?.kind === 'system';
  return (
    <li>
      <button type="button" className={`chat-room${active ? ' is-active' : ''}${room.unread ? ' is-unread' : ''}`} aria-current={active || undefined} onClick={onOpen}>
        <RoomFace room={room} />
        <span className="chat-room-text">
          <b>{titleOf(room)}</b>
          <small>
            {typing ? <em>{typing}</em> : last ? <>{mine && !system && !last.deleted && <Ticks m={last} room={room} />} {room.kind === 'group' && !mine && !system && `${last.sender.first_name}: `}{chatPreview(last, t)}</> : t('chatNoMessages')}
          </small>
        </span>
        <span className="chat-room-side">
          <time>{last ? whenOf(room.at) : ''}</time>
          {room.pinned && !room.unread && <i className="fa-solid fa-thumbtack" title={t('chatPinned')} />}
          {room.unread > 0 ? <em>{room.unread > 99 ? '99+' : room.unread}</em> : room.muted && <i className="fa-solid fa-bell-slash" title={t('chatMuted')} />}
        </span>
      </button>
    </li>
  );
};

/** ເລືອກຄົນເພື່ອເລີ່ມລົມ — ຄົນທີ່ເຫັນໃນໜ້າທີມງານ (ສາຂາ + ສາຍງານ); ມີຫ້ອງຢູ່ແລ້ວ = ເປີດຫ້ອງເກົ່າ */
const PeopleList = ({ onPick, onBack, opening }: { onPick: (id: number) => void; onBack: () => void; opening: number }) => {
  const t = useT();
  const { data } = useGetData<ColleagueData>('/employee/me/colleagues');
  const [keyword, setKeyword] = useState('');
  const [dept, setDept] = useState<number | null>(null);
  const people = (data?.data ?? []).filter((c) => !c.is_me);
  const branches = usePeopleBranches(people);
  const departments = [...new Map(people.filter((c) => c.department).map((c) => [c.department!._uuid, c.department!])).values()];
  const q = keyword.trim().toLowerCase();
  const shown = people.filter((c: Colleague) => (!dept || c.department?._uuid === dept) && branches.keep(c)
    && (!q || `${c.emp_code} ${nameOf(c)} ${c.position?.position_name ?? ''}`.toLowerCase().includes(q)));
  return (
    <>
      <header className="chat-side-head">
        <button type="button" className="chat-icon-btn" onClick={onBack} title={t('back')} aria-label={t('back')}><i className="fa-solid fa-arrow-left" /></button>
        <b>{t('chatPickPerson')}</b>
      </header>
      <div className="chat-side-tools">
        <SearchBox grow value={keyword} onChange={setKeyword} placeholder={t('taskPickerSearch')} />
        {branches.filter}
        <DepartmentFilter departments={departments} value={dept} onChange={setDept} />
      </div>
      {!data ? <div className="chat-wait"><Loader size="sm" /></div> : !shown.length ? <p className="chat-none">{t('noData')}</p> : (
        <ul className="chat-rooms">
          {shown.map((c) => (
            <li key={c._uuid}>
              <button type="button" className="chat-room" disabled={!!opening} onClick={() => onPick(c._uuid)}>
                <span className="chat-face"><HrAvatar url={c.profile_url} name={c.first_name} /></span>
                <span className="chat-room-text">
                  <b>{nameOf(c)}</b>
                  <small>{[c.position?.position_name, c.department?.depart_name, branches.nameOf(c)].filter(Boolean).join(' · ') || c.emp_code}</small>
                </span>
                {opening === c._uuid && <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

/**
 * ແຊັດ — ອັນດຽວກັບໃນ app ພະນັກງານ (ຫ້ອງ ແລະ ຂໍ້ຄວາມດຽວກັນ, ມາທັນທີທັງສອງທາງ). ຊ້າຍ = ຫ້ອງຂອງຂ້ອຍ, ຂວາ = ຂໍ້ຄວາມ;
 * ໜ້າຕ່າງແຄບ = ເທື່ອລະຝັ່ງ. ຫ້ອງຂອງພະນັກງານກັບຜູ້ປະເມີນ (room.ai) AI ອ່ານປະກອບການປະເມີນຜົນງານ — ບອກໄວ້ໃນຫ້ອງ
 */
const MyChat = ({ intent, onIntentDone }: { intent: MyIntent | null; onIntentDone: () => void }) => {
  const t = useT();
  const { rooms, typing, selected } = useChats();
  const [picking, setPicking] = useState(false);
  const [opening, setOpening] = useState(0);
  const [keyword, setKeyword] = useState('');
  const room = rooms?.find((r) => r._uuid === selected);

  useEffect(() => {
    refreshChats();
  }, []);

  const start = async (employeeId: number) => {
    try {
      setOpening(employeeId);
      await startRoom(employeeId);
      setPicking(false);
      setKeyword('');
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setOpening(0);
    }
  };

  // ມາຈາກແຈ້ງເຕືອນ (ຫ້ອງ) ຫຼື ໜ້າທີມງານ (ຄົນ)
  useEffect(() => {
    if (!intent) return;
    if (intent.action === 'open') {
      selectRoom(intent.id);
      setPicking(false);
      refreshChats();
    } else if (intent.action === 'person') start(intent.id);
    onIntentDone();
  }, [intent]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = keyword.trim().toLowerCase();
  const shown = (rooms ?? []).filter((r) => !q || [titleOf(r), ...(r.kind === 'group' ? r.members.map(nameOf) : [])].some((s) => s.toLowerCase().includes(q)));

  return (
    <div className={`chat-page${room && !picking ? ' has-room' : ''}`}>
      <aside className="chat-side">
        {picking ? <PeopleList onPick={start} onBack={() => setPicking(false)} opening={opening} /> : (
          <>
            <div className="chat-side-tools">
              <SearchBox grow value={keyword} onChange={setKeyword} placeholder={t('chatSearch')} />
              <button type="button" className="chat-new" onClick={() => setPicking(true)} title={t('chatNew')} aria-label={t('chatNew')}><i className="fa-solid fa-pen-to-square" /></button>
            </div>
            {!rooms ? <div className="chat-wait"><Loader size="sm" /></div> : !shown.length ? <p className="chat-none">{t(q ? 'noData' : 'chatEmpty')}</p> : (
              <ul className="chat-rooms">
                {shown.map((r) => <RoomRow key={r._uuid} room={r} active={r._uuid === selected} typing={typingText(r, typing, t)} onOpen={() => selectRoom(r._uuid)} />)}
              </ul>
            )}
          </>
        )}
      </aside>
      {room ? <ChatThread key={room._uuid} room={room} onBack={() => selectRoom(0)} /> : (
        <section className="chat-thread is-empty">
          <div className="chat-hello">
            <span className="chat-hello-icon"><i className="fa-solid fa-comments" aria-hidden="true" /></span>
            <b>{t('accountAppMyChat')}</b>
            <p>{t('chatWelcome')}</p>
            <ul>
              <li><i className="fa-solid fa-mobile-screen" aria-hidden="true" /> {t('chatWelcomeApp')}</li>
              <li><i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" /> {t('chatWelcomeAi')}</li>
              <li><i className="fa-solid fa-lock" aria-hidden="true" /> {t('chatWelcomePrivate')}</li>
            </ul>
          </div>
        </section>
      )}
    </div>
  );
};

export default MyChat;
