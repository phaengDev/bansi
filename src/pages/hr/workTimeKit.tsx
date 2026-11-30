import { Form, TimePicker } from 'rsuite';
import moment from 'moment';
import { useT } from '../../context/LanguageContext';
import { ChoiceTiles } from '../account/setting/settingKit';

/**
 * ຊິ້ນສ່ວນຂອງເວລາເຮັດວຽກ ທີ່ ຂໍ້ມູນບໍລິສັດ, ສາຂາ ແລະ ກະເຮັດວຽກ ໃຊ້ຮ່ວມກັນ — ແກ້ບ່ອນດຽວ ໄດ້ທຸກຟອມ
 */

/** ຈັນ → ອາທິດ (ຄ່າ = Date.getDay(), ກົງກັບ days_off ຂອງ backend) */
export const WEEK = [1, 2, 3, 4, 5, 6, 0];

/** "HH:mm" ↔ Date ຂອງ TimePicker */
export const toTime = (value: string | null | undefined, fallback: string) => moment(value || fallback, 'HH:mm').toDate();
export const toHHmm = (value: Date | null | undefined) => (value ? moment(value).format('HH:mm') : '');

/** ຊ່ອງທີ່ຕ້ອງສົ່ງ prop ຂອງ accepter ຕໍ່ (hideMinutes ຂອງ TimePicker) — InputField ບໍ່ຮັບ */
export const ControlField = ({ name, label, ...rest }: { name: string; label: string } & Record<string, any>) => (
  <Form.Group controlId={`${name}-1`}>
    <Form.Label className="form-label">{label}</Form.Label>
    <Form.Control name={name} {...rest} />
  </Form.Group>
);

/** ຊ່ອງເວລາ "HH:mm" ທີລະ 5 ນາທີ */
export const TimeField = ({ name, label }: { name: string; label: string }) => (
  <ControlField name={name} label={label} accepter={TimePicker} format="HH:mm" block cleanable={false}
    hideMinutes={(minute: number) => minute % 5 !== 0}
  />
);

/**
 * ເວລາເຂົ້າ-ອອກ + ເວລາພັກ (ບໍ່ບັງຄັບ) — ຄ່າຢູ່ໃນ formValue ຂອງ <Form> ແມ່ (work_start, work_end, break_start, break_end ເປັນ Date).
 * shift = ຄຳເອີ້ນຂອງກະ (ເວລາພັກ ແທນ ພັກທ່ຽງ)
 */
export const WorkTimeFields = ({ hasBreak, onBreak, shift = false }: { hasBreak: boolean; onBreak: (on: boolean) => void; shift?: boolean }) => {
  const t = useT();
  return (
    <>
      <TimeField name="work_start" label={t(shift ? 'shStart' : 'hrCompanyWorkStart')} />
      <TimeField name="work_end" label={t(shift ? 'shEnd' : 'hrCompanyWorkEnd')} />
      <ChoiceTiles<number>
        className="is-wide"
        label={t(shift ? 'shBreak' : 'hrLunchBreak')}
        value={hasBreak ? 1 : 0}
        onChange={(value) => onBreak(value === 1)}
        options={[
          { value: 0, label: t(shift ? 'shBreakNone' : 'hrLunchNone'), icon: 'fa-business-time', hint: t(shift ? 'shBreakNoneHint' : 'hrLunchNoneHint') },
          { value: 1, label: t(shift ? 'shBreakHas' : 'hrLunchHas'), icon: shift ? 'fa-mug-saucer' : 'fa-utensils', hint: t(shift ? 'shBreakHasHint' : 'hrLunchHasHint') },
        ]}
      />
      {hasBreak && (
        <>
          <TimeField name="break_start" label={t(shift ? 'shBreakStart' : 'hrLunchStart')} />
          <TimeField name="break_end" label={t(shift ? 'shBreakEnd' : 'hrLunchEnd')} />
        </>
      )}
    </>
  );
};

/** ວັນໃນອາທິດ — ຂຽວ = ມື້ເຮັດວຽກ, ສົ້ມ = ວັນພັກ; onToggle = ກົດສະຫຼັບໄດ້ (ຟອມ) */
export const WeekDays = ({ daysOff, onToggle }: { daysOff: number[]; onToggle?: (day: number) => void }) => {
  const t = useT();
  return (
    <div className={`hr-days${onToggle ? '' : ' is-static'}`} role="group" aria-label={t('hrCompanyDaysOff')}>
      {WEEK.map((day) => {
        const off = daysOff.includes(day);
        const content = (
          <>
            <i className={`fa-solid ${off ? 'fa-mug-hot' : 'fa-briefcase'}`} />
            <span>
              <b>{t(`weekday${day}`)}</b>
              <small>{t(off ? 'hrCompanyDayOff' : 'hrCompanyWorkday')}</small>
            </span>
          </>
        );
        return onToggle ? (
          <button key={day} type="button" aria-pressed={off} className={off ? 'is-off' : ''} onClick={() => onToggle(day)}>{content}</button>
        ) : (
          <span key={day} className={off ? 'is-off' : ''}>{content}</span>
        );
      })}
    </div>
  );
};

/** ສະຫຼັບວັນພັກ 1 ວັນ — ຕ້ອງເຫຼືອວັນເຮັດວຽກຢ່າງໜ້ອຍ 1 ວັນ (ຄືນ null = ບໍ່ໃຫ້ປ່ຽນ) */
export const toggleDayOff = (daysOff: number[], day: number) => {
  if (daysOff.includes(day)) return daysOff.filter((d) => d !== day);
  if (daysOff.length >= 6) return null;
  return [...daysOff, day];
};

/** ຊື່ວັນພັກແບບສັ້ນ "ເສົາ, ອາທິດ" (ລຽງ ຈັນ → ອາທິດ) */
export const daysOffText = (daysOff: number[], t: (key: string) => string) =>
  WEEK.filter((d) => daysOff.includes(d)).map((d) => t(`weekday${d}`)).join(', ');
