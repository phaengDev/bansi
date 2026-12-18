import { useState } from 'react';
import { Loader } from 'rsuite';
import { useT } from '../../context/LanguageContext';
import { ATT_MODES, ATT_NO_SCAN, toPeriod, useGetData, type DayState } from '../hr/attendance/attendanceApi';
import { AttendanceDayTable, AttendanceSummary, MonthStepper, StateLegend } from '../hr/attendance/attendanceKit';
import type { MyAttendanceData } from './meApi';

const LEGEND: DayState[] = ['present', 'late', 'absent', 'leave', 'unpaid', 'offwork', 'off', 'pending'];

/**
 * ການເຂົ້າ-ອອກວຽກຂອງຕົນເອງເປັນເດືອນ — ສະຫຼຸບ + ທຸກມື້ (ເວລາເຂົ້າ/ອອກ, ໄລຍະຈາກບໍລິສັດ, ມາຊ້າ/ອອກກ່ອນ, ໝາຍເຫດ).
 * ເບິ່ງຢ່າງດຽວ — ສະແກນໃນ app ມືຖື (GPS/QR); ເວລາຜິດ = ແຈ້ງລືມສະແກນໃນ "ຄຳຮ້ອງ"
 */
const MyAttendance = ({ onReport }: { onReport: (date: string) => void }) => {
  const t = useT();
  const [period, setPeriod] = useState(toPeriod(new Date()));
  const { data, loading, reload } = useGetData<MyAttendanceData>('/attendance/me', { month: period });

  return (
    <div className="acc-rp att-page my-page">
      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          <MonthStepper period={period} onChange={setPeriod} />
          <div className="acc-rp-actions">
            <button type="button" className="acc-rp-btn" onClick={reload} disabled={loading}><i className="fa-solid fa-rotate-right" /></button>
          </div>
        </div>
      </div>
      {data?.employee.attendance_mode && ATT_MODES[data.employee.attendance_mode] ? (
        <p className="my-phone-note"><i className={`fa-solid ${ATT_MODES[data.employee.attendance_mode].icon}`} /> {t('amMyNote')}: <b>{t(ATT_MODES[data.employee.attendance_mode].label)}</b> — {t(ATT_MODES[data.employee.attendance_mode].hint)}</p>
      ) : (
        <p className="my-phone-note"><i className="fa-solid fa-mobile-screen-button" /> {t('myScanOnPhone')}</p>
      )}
      {!data ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : (
        <div className={`acc-rp-body${loading ? ' is-refreshing' : ''}`}>
          <AttendanceSummary summary={data.summary} />
          <StateLegend states={data.days.some((d) => d.state === 'exempt') ? [...LEGEND, 'exempt'] : LEGEND} />
          <div className="acc-gl-group">
            <div className="acc-rp-scroll">
              <AttendanceDayTable days={data.days} grace={data.grace ?? 0} exempt={data.employee.attendance_mode === ATT_NO_SCAN} focusDate={data.today.date}
                actions={(day) => {
                  // ມື້ທີ່ຜ່ານມາແລ້ວ (ມື້ເຮັດວຽກ ຫຼື ມີການສະແກນ) — ຂາດ / ສະແກນບໍ່ຄົບ = ປຸ່ມເດັ່ນ
                  const past = day.date <= data.today.date && day.state !== 'future' && day.state !== 'none';
                  if (!past || (!day.workday && !day.record)) return null;
                  // ມື້ຫຼາຍຊ່ວງ: ຊ່ວງໃດໜຶ່ງສະແກນບໍ່ຄົບ (ມື້ທີ່ຜ່ານມາ) ກໍ່ນັບວ່າຂາດການສະແກນ
                  const partMissing = day.date < data.today.date && !!day.record?.parts?.some((p) => !p.check_in_time || !p.check_out_time);
                  const missing = day.state === 'absent' || partMissing || (day.record && (!day.record.check_in_time || (!day.record.check_out_time && day.date < data.today.date)));
                  return (
                    <button type="button" className={`my-report${missing ? ' is-missing' : ''}`} title={t('myCorrections')} onClick={() => onReport(day.date)}>
                      <i className="fa-solid fa-fingerprint" />{missing && <span> {t('myCorrections')}</span>}
                    </button>
                  );
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyAttendance;
