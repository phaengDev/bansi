import { MY_MEETINGS } from '../hr/meeting/meetingApi';
import MeetingList from '../hr/meeting/MeetingList';
import type { MyIntent } from './meApi';

/** ປະຊຸມຂອງຂ້ອຍ — ນັດທີ່ຂ້ອຍ ຖືກເຊີນ, ເປັນປະທານ, ເລຂາ ຫຼື ເປັນຜູ້ນັດ (/meeting/me); ຫົວໜ້າທີ່ມີລູກທີມ ນັດປະຊຸມເອງໄດ້ */
const MyMeetings = ({ intent, onIntentDone }: { intent: MyIntent | null; onIntentDone: () => void }) => (
  <MeetingList base={MY_MEETINGS} intent={intent} onIntentDone={onIntentDone} />
);

export default MyMeetings;
