import { useState } from 'react';
import { useT } from '../../../context/LanguageContext';
import { HR_MEETINGS } from './meetingApi';
import MeetingList from './MeetingList';
import RoomsModal from './RoomsModal';

/** ການປະຊຸມ (ໜ້າຕ່າງຂອງຕົນເອງເທິງ desktop) — HR ເຫັນທຸກປະຊຸມຂອງບໍລິສັດ ແລະ ຈັດການຫ້ອງປະຊຸມ; ປະຊຸມລັບ ເຫັນແຕ່ເວລາ ແລະ ການເຂົ້າ */
const MeetingPage = () => {
  const t = useT();
  const [rooms, setRooms] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  return (
    <>
      <MeetingList base={HR_MEETINGS} reloadKey={reloadKey}
        tools={<button type="button" className="acc-rp-btn mtg-rooms-btn" onClick={() => setRooms(true)}><i className="fa-solid fa-door-open" /> {t('mtgRooms')}</button>}
      />
      {rooms && <RoomsModal onClose={() => setRooms(false)} onChanged={() => setReloadKey((n) => n + 1)} />}
    </>
  );
};

export default MeetingPage;
