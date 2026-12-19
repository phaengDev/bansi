import { DatePicker } from 'rsuite';
import moment from 'moment';
import { useT } from '../../context/LanguageContext';
import { HrAvatar } from '../hr/hrKit';
import { QUOTE_STATUSES, TEAM_CLOSED, followUpTiming, personName, type CrmPerson, type QuoteTeam } from './crmApi';

/** ປ້າຍສະຖານະຂອງໃບສະເໜີລາຄາ */
export const QuoteStatusPill = ({ status }: { status: number }) => {
  const t = useT();
  const meta = QUOTE_STATUSES[status] ?? QUOTE_STATUSES[1];
  return <span className={`acc-gl-source acc-tone ${meta.tone} crm-status`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

/** ປ້າຍທີມ (ຈຸດສີ + ຊື່) — ບໍ່ມີທີມ = ບໍ່ສະແດງ (ຫຼື "ບໍ່ມີທີມ" ຖ້າ showNone) */
export const TeamTag = ({ team, showNone }: { team: Pick<QuoteTeam, 'name' | 'color' | 'status'> | null | undefined; showNone?: boolean }) => {
  const t = useT();
  if (!team) return showNone ? <span className="crm-team-tag is-none">{t('crmNoTeam')}</span> : null;
  return (
    <span className={`crm-team-tag${team.status === TEAM_CLOSED ? ' is-closed' : ''}`} title={team.status === TEAM_CLOSED ? t('crmTeamClosed') : team.name}>
      <i style={{ background: team.color || '#5b6f80' }} />
      {team.name}
    </span>
  );
};

/** ມື້ນັດຕິດຕາມ — ກາຍແລ້ວ (ແດງ) / ມື້ນີ້ / ມື້ອື່ນ / ອີກ n ມື້ */
export const FollowUpBadge = ({ date, hold }: { date: string | null | undefined; hold?: boolean }) => {
  const t = useT();
  const timing = followUpTiming(date);
  if (!timing || !date) return <span className="crm-due is-none">—</span>;
  const text = timing.key === 'crmDueLate'
    ? t('crmDueLate').replace('{n}', String(-timing.days))
    : timing.key === 'crmDueIn' ? t('crmDueIn').replace('{n}', String(timing.days)) : t(timing.key);
  return (
    <span className={`crm-due ${timing.tone}`} title={moment(date).format('DD/MM/YYYY')}>
      <i className={`fa-solid ${hold ? 'fa-circle-pause' : 'fa-phone'}`} />
      <b>{moment(date).format('DD/MM')}</b>
      <small>{text}</small>
    </span>
  );
};

/** ຮູບຂອງຄົນ (ເຈົ້າຂອງກ່ອນ, ແລ້ວຜູ້ຕິດຕາມ) ຊ້ອນກັນ — ເກີນ max ສະແດງ +n */
export const PeopleStack = ({ owner, followers, max = 3 }: { owner: CrmPerson | null; followers: CrmPerson[]; max?: number }) => {
  const people = [owner, ...followers].filter((p): p is CrmPerson => !!p);
  if (!people.length) return <span className="text-muted">—</span>;
  return (
    <span className="crm-people" title={people.map(personName).join(', ')}>
      {people.slice(0, max).map((p, i) => (
        <span key={`${p.employee_id}-${i}`} className={i === 0 && owner ? 'is-owner' : ''}><HrAvatar url={p.profile_url} name={p.first_name} size="sm" /></span>
      ))}
      {people.length > max && <em>+{people.length - max}</em>}
    </span>
  );
};

/** ມື້ນັດຕິດຕາມ: ຕົວເລືອກວັນທີ + ປຸ່ມດ່ວນ (ມື້ອື່ນ, +3, +7, +14 ມື້). ບໍ່ໃຫ້ເລືອກມື້ທີ່ຜ່ານມາແລ້ວ */
const QUICK_DAYS = [1, 3, 7, 14];
export const FollowUpDateField = ({ 
  label, 
  value, 
  onChange, 
  required, 
  invalid, 
  wide = true }: {
  label: string;
  value: Date | null;
  onChange: (date: Date | null) => void;
  required?: boolean;
  invalid?: boolean;
  wide?: boolean;
}) => {
  const t = useT();
  return (
    <div className={`rs-form-group${wide ? ' is-wide' : ''}`}>
      <label className="form-label">{label}{required && <span className="text-danger">*</span>}</label>
      <DatePicker value={value} onChange={onChange} format="dd/MM/yyyy" oneTap block className={invalid ? 'has-error' : ''}
        shouldDisableDate={(d) => moment(d).isBefore(moment(), 'day')} placeholder={t('crmPickDate')}
      />
      <div className="acc-arap-chips">
        {QUICK_DAYS.map((days) => {
          const at = moment().add(days, 'days');
          return (
            <button key={days} type="button" className={value && at.isSame(value, 'day') ? 'is-active' : ''} onClick={() => onChange(at.toDate())}>
              {days === 1 ? t('crmTomorrow') : `+${days} ${t('days')}`}
            </button>
          );
        })}
      </div>
    </div>
  );
};
