import { Loader } from 'rsuite';
import { useT } from '../../context/LanguageContext';
import { HrAvatar } from '../hr/hrKit';
import { SwitchRow } from '../account/setting/settingKit';
import type { MyTask } from './meApi';

/**
 * ຜູ້ຕິດຕາມວຽກ = ຫົວໜ້າຂັ້ນ 1 ຂອງຜູ້ມອບໝາຍ (ຕາມໂຄງຮ່າງ) — ເຫັນວຽກ, ຄວາມຄືບໜ້າ, ຄອມເມັນ ແລະ ໄດ້ຮັບແຈ້ງເຕືອນ; ແກ້ໄຂບໍ່ໄດ້.
 * FollowerSwitch = ແຖວຮູບ + ຊື່ + ຄຳອະທິບາຍ + ສະວິດ (ຟອມມອບໝາຍ ແລະ ລາຍລະອຽດວຽກຂອງຜູ້ມອບໝາຍ); ກົດບ່ອນໃດໃນແຖວກໍ່ສະຫຼັບ
 */
export const FollowerSwitch = ({ name, photo, caption, checked, busy, onChange }: {
  name: string;
  photo: string | null;
  caption: string;
  checked: boolean;
  busy?: boolean;
  onChange: (on: boolean) => void;
}) => (
  <SwitchRow checked={checked} onChange={(on) => !busy && onChange(on)} end label={name} className={`my-follower${checked ? ' is-on' : ''}${busy ? ' is-busy' : ''}`}>
    <span className="my-follower-avatar">
      <HrAvatar url={photo} name={name} size="sm" />
      <i className="fa-solid fa-eye" />
    </span>
    <span className="my-follower-text">
      <b>{name}</b>
      <small>{caption}</small>
    </span>
    {busy && <Loader size="xs" />}
  </SwitchRow>
);

/** ປ້າຍ "ຕິດຕາມ" ໃນບັດ / ຫົວລາຍລະອຽດ ຂອງວຽກທີ່ຂ້ອຍເປັນຜູ້ຕິດຕາມ */
export const FollowTag = () => {
  const t = useT();
  return <span className="my-follow-tag"><i className="fa-solid fa-eye" /> {t('myTaskFollowing')}</span>;
};

/** ຜູ້ຕິດຕາມຂອງວຽກ (ສະແດງຢ່າງດຽວ) — ບໍ່ມີ = ບໍ່ສະແດງ */
export const FollowerLine = ({ task, meId }: { task: MyTask; meId: number }) => {
  const t = useT();
  const follower = task.follower;
  if (!follower) return null;
  return (
    <p className="my-follower-line">
      <i className="fa-solid fa-eye" /> {t('myTaskFollower')}
      <HrAvatar url={follower.profile_url} name={follower.name} size="sm" />
      <b>{follower.name}{follower.employee_id === meId ? ` (${t('myMe')})` : ''}</b>
    </p>
  );
};
