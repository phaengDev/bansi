import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DatePicker } from 'rsuite';
import moment from 'moment';
import { useT } from '../../context/LanguageContext';
import { formatNumber } from '../../utils/configApi';
import { HrAvatar } from '../hr/hrKit';
import {
  ACTIVITY_STATES, DEFAULT_DOC_ICON, PROJECT_CLOSED, QUOTE_STATUSES, TEAM_CLOSED, activityStateOf, docTypeName, dueText, personName, quoteMoney, stageColor, stageName,
  type CrmPerson, type DocType, type Quote, type QuoteProject, type QuoteTeam, type StageLabel, type CurrencyTotals,
} from './crmApi';

/**
 * ຊິ້ນສ່ວນນ້ອຍຂອງ CRM (ແນວ Odoo ໃນແບບຂອງເຮົາ): ປ້າຍຂັ້ນ, ໂມງນັດຕິດຕາມ (ສີຕາມສະຖານະ), ຮູບຄົນ, ປ້າຍທີມ,
 * ຕົວເລືອກມື້ນັດ, ເມນູ ⋮. ສີ / ໄອຄອນ / ຄຳແປ ມາຈາກ crmApi (QUOTE_STATUSES, ACTIVITY_STATES)
 */

/** ປ້າຍຂັ້ນ: ໄອຄອນຂອງປະເພດ + ຊື່ / ສີ ຂອງຂັ້ນຕອນ; ບໍ່ມີ stage = ສະຖານະຫຼັກ. solid = ພື້ນສີເຕັມ */
export const StageBadge = ({ status, stage, solid }: { status: number; stage?: StageLabel | null; solid?: boolean }) => {
  const t = useT();
  const name = stageName(stage, status, t);
  return (
    <span className={`crm-stage-badge${solid ? ' is-solid' : ''}`} style={{ '--stage': stageColor(stage, status) } as React.CSSProperties} title={name}>
      <i className={`fa-solid ${(QUOTE_STATUSES[status] ?? QUOTE_STATUSES[1]).icon}`} /> <span>{name}</span>
    </span>
  );
};

/** ປ້າຍໂປຣເຈັກ (ປິດແລ້ວ = ຈາງ) */
export const ProjectBadge = ({ project }: { project: Pick<QuoteProject, 'name' | 'color' | 'status'> | null | undefined }) => {
  const t = useT();
  if (!project) return null;
  const closed = project.status === PROJECT_CLOSED;
  return (
    <span className={`crm-project-badge${closed ? ' is-closed' : ''}`} title={closed ? `${project.name} · ${t('crmTeamClosed')}` : project.name}>
      <i className="fa-solid fa-diagram-project" style={{ color: project.color || '#5b6f80' }} /><span>{project.name}</span>
    </span>
  );
};

/** ແຖວເລືອກສີ (ທີມ, ໂປຣເຈັກ, ຂັ້ນຕອນ) */
export const ColorPicks = ({ colors, value, onChange }: { colors: string[]; value: string | null; onChange: (color: string) => void }) => {
  const t = useT();
  // ສີເດີມທີ່ບໍ່ຢູ່ໃນລາຍການ ຍັງເຫັນ ແລະ ເລືອກຄືນໄດ້
  const list = value && !colors.includes(value) ? [value, ...colors] : colors;
  return (
    <div className="crm-colors" role="radiogroup" aria-label={t('crmTeamColor')}>
      {list.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={c} className={value === c ? 'is-active' : ''} style={{ background: c }} onClick={() => onChange(c)}>
          {value === c && <i className="fa-solid fa-check" />}
        </button>
      ))}
    </div>
  );
};

/**
 * ໂມງນັດຕິດຕາມ (ຄື activity ຂອງ Odoo): ແດງ = ກາຍກຳນົດ, ສົ້ມ = ມື້ນີ້, ຂຽວ = ນັດລ່ວງໜ້າ, ເທົາ = ບໍ່ມີນັດ.
 * withDate = ສະແດງມື້ຄຽງ; onClick = ກົດບັນທຶກການຕິດຕາມ
 */
export const ActivityClock = ({ quote, withDate, onClick }: {
  quote: Pick<Quote, 'status' | 'next_follow_up'>;
  withDate?: boolean;
  onClick?: () => void;
}) => {
  const t = useT();
  const state = activityStateOf(quote);
  const meta = ACTIVITY_STATES[state];
  const dated = state !== 'none' && !!quote.next_follow_up;
  const title = dated
    ? `${t(meta.label)} · ${moment(quote.next_follow_up).format('DD/MM/YYYY')} (${dueText(quote.next_follow_up, t)})`
    : t(onClick ? 'crmLogFollowUp' : meta.label);
  const body = (
    <>
      <i className={`fa-${state === 'none' ? 'regular' : 'solid'} fa-clock`} />
      {withDate && dated && <span>{dueText(quote.next_follow_up, t)}</span>}
    </>
  );
  const className = `crm-clock is-${state}${withDate && dated ? ' has-date' : ''}`;
  const style = { '--clock': meta.color } as React.CSSProperties;
  return onClick ? (
    <button type="button" className={className} style={style} title={title} aria-label={title}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
    >
      {body}
    </button>
  ) : (
    <span className={className} style={style} title={title}>{body}</span>
  );
};

/** ຮູບຄົນ (ຊື່ໃນ tooltip); ບໍ່ມີຄົນ = ວົງເປົ່າ */
export const PersonAvatar = ({ person, size = 'sm' }: { person: Pick<CrmPerson, 'first_name' | 'last_name' | 'profile_url'> | null | undefined; size?: 'sm' | 'md' }) => (
  person ? (
    <span className="crm-avatar" title={personName(person)}><HrAvatar url={person.profile_url} name={person.first_name} size={size} /></span>
  ) : (
    <span className={`crm-avatar is-empty is-${size}`} aria-hidden="true"><i className="fa-solid fa-user" /></span>
  )
);

/** ຮູບ + ຊື່ */
export const PersonChip = ({ person, empty }: { person: CrmPerson | null | undefined; empty?: string }) => (
  person ? (
    <span className="crm-person"><HrAvatar url={person.profile_url} name={person.first_name} size="sm" /> <span>{personName(person)}</span></span>
  ) : <span className="crm-muted">{empty ?? '—'}</span>
);

/** ຮູບຊ້ອນກັນ (ເກີນ max = +n) */
export const AvatarStack = ({ people, max = 4 }: { people: CrmPerson[]; max?: number }) => {
  if (!people.length) return null;
  return (
    <span className="crm-avatars" title={people.map(personName).join(', ')}>
      {people.slice(0, max).map((p) => <HrAvatar key={p.employee_id} url={p.profile_url} name={p.first_name} size="sm" />)}
      {people.length > max && <em>+{people.length - max}</em>}
    </span>
  );
};

/** ປ້າຍທີມ: ຈຸດສີ + ຊື່ (ທີມທີ່ປິດ = ຈາງ); ບໍ່ມີທີມ = ບໍ່ສະແດງ ຫຼື "ບໍ່ມີທີມ" (showNone) */
export const TeamBadge = ({ team, showNone }: { team: Pick<QuoteTeam, 'name' | 'color' | 'status'> | null | undefined; showNone?: boolean }) => {
  const t = useT();
  if (!team) return showNone ? <span className="crm-team-badge is-none">{t('crmNoTeam')}</span> : null;
  const closed = team.status === TEAM_CLOSED;
  return (
    <span className={`crm-team-badge${closed ? ' is-closed' : ''}`} title={closed ? `${team.name} · ${t('crmTeamClosed')}` : team.name}>
      <i style={{ background: team.color || '#8a9aa8' }} /><span>{team.name}</span>
    </span>
  );
};

/** ໂຫຼດບໍ່ໄດ້ ແລະ ຍັງບໍ່ມີຫຍັງໃຫ້ສະແດງ — ບອກຕາມຈິງ (ບໍ່ແມ່ນ "ຍັງບໍ່ມີ…") + ລອງໃໝ່ */
export const LoadFailed = ({ onRetry }: { onRetry: () => void }) => {
  const t = useT();
  return (
    <div className="crm-blank" role="alert">
      <i className="fa-solid fa-plug-circle-xmark" />
      <p>{t('glanceError')}</p>
      <button type="button" className="crm-btn" onClick={onRetry}><i className="fa-solid fa-rotate" /> {t('windowLoadRetry')}</button>
    </div>
  );
};

/** ໄອຄອນປະເພດເອກະສານ (ຊື່ໃນ tooltip) */
export const DocIcon = ({ doc }: { doc: Pick<DocType, 'name' | 'icon'> | null | undefined }) => {
  const t = useT();
  const name = docTypeName(doc, t);
  return <i className={`fa-solid ${doc?.icon || DEFAULT_DOC_ICON} crm-doc-icon`} title={name} aria-label={name} />;
};

/** ໄອຄອນ + ຊື່ປະເພດເອກະສານ */
export const DocLabel = ({ doc }: { doc: Pick<DocType, 'name' | 'icon'> | null | undefined }) => {
  const t = useT();
  return <span className="crm-doc-label"><i className={`fa-solid ${doc?.icon || DEFAULT_DOC_ICON} crm-doc-icon`} aria-hidden="true" /> <span>{docTypeName(doc, t)}</span></span>;
};

/** ຈຳນວນໄຟລ໌ທີ່ສົ່ງໃຫ້ລູກຄ້າ (0 = ບໍ່ສະແດງ) */
export const FileCount = ({ count }: { count?: number }) => {
  const t = useT();
  return count ? <span className="crm-file-count" title={`${t('crmTabFiles')} (${count})`}><i className="fa-solid fa-paperclip" /> {count}</span> : null;
};

/** ມູນຄ່າ (0 = —) */
export const Money = ({ value, currency }: { value: unknown; currency?: string | null }) => (
  <span className="crm-money">{Number(value) > 0 ? quoteMoney(value, currency) : '—'}</span>
);

/** ຍອດແຍກສະກຸນ: 1 ສະກຸນ = 1 ແຖວ ແລະ ບອກຊື່ສະກຸນທຸກແຖວ (ລວມທັງກີບ) */
export const MoneyLines = ({ totals, empty = '—' }: { totals: CurrencyTotals; empty?: ReactNode }) => (totals.length ? (
  <span className="crm-money-lines">
    {totals.map(([cur, sum]) => <span key={cur}>{formatNumber(sum)} <small>{cur}</small></span>)}
  </span>
) : <>{empty}</>);

/** ມື້ນັດ: ຕົວເລືອກວັນທີ + ປຸ່ມດ່ວນ (ມື້ອື່ນ, +3, +7, +14, +30). ບໍ່ໃຫ້ເລືອກມື້ທີ່ຜ່ານມາແລ້ວ */
const QUICK_DAYS = [1, 3, 7, 14, 30];
export const DueDateField = ({ label, value, onChange, required, invalid }: {
  label: string;
  value: Date | null;
  onChange: (date: Date | null) => void;
  required?: boolean;
  invalid?: boolean;
}) => {
  const t = useT();
  return (
    <div className="crm-field">
      <label>{label}{required && <span className="text-danger"> *</span>}</label>
      <div className="crm-due-picker">
        <DatePicker block value={value} onChange={onChange} format="dd/MM/yyyy" oneTap className={invalid ? 'has-error' : ''}
          shouldDisableDate={(d) => moment(d).isBefore(moment(), 'day')} placeholder={t('crmPickDate')} placement="autoVerticalStart"
        />
        <div className="crm-chips">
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
    </div>
  );
};

/** ເມນູ ⋮ / ⚙ ນ້ອຍ (ປິດເມື່ອກົດນອກ / Esc) — items: null = ເສັ້ນຂັ້ນ; color = ສີໄອຄອນ, count = ຕົວເລກທ້າຍແຖວ, active = ອັນທີ່ເລືອກຢູ່ */
export type MenuItem = { key: string; icon: string; label: string; onClick: () => void; danger?: boolean; disabled?: boolean; hint?: string; color?: string; count?: number; active?: boolean };
export const DropMenu = ({ icon = 'fa-ellipsis-vertical', label, items, align = 'end', className = '', children }: {
  icon?: string;
  label: string;
  items: (MenuItem | null)[];
  align?: 'start' | 'end';
  className?: string;
  /** ເນື້ອໃນປຸ່ມແທນໄອຄອນ */
  children?: ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  // ເສັ້ນຂັ້ນ: ບໍ່ຢູ່ຕົ້ນ / ທ້າຍ ແລະ ບໍ່ຊ້ອນກັນ
  const shown: (MenuItem | null)[] = [];
  for (const item of items) if (item || shown[shown.length - 1]) shown.push(item);
  while (shown.length && !shown[shown.length - 1]) shown.pop();
  if (!shown.length) return null;
  return (
    <div className={`crm-drop is-${align} ${className}`} ref={ref} onClick={(e) => e.stopPropagation()}>
      <button type="button" className={`crm-drop-btn${children ? ' has-text' : ''}${open ? ' is-open' : ''}`} title={label} aria-label={label}
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
      >
        {children ?? <i className={`fa-solid ${icon}`} />}
      </button>
      {open && (
        <div className="crm-drop-menu" role="menu">
          {shown.map((item, i) => (item ? (
            <button key={item.key} type="button" role="menuitem" className={`${item.danger ? 'is-danger' : ''}${item.active ? ' is-active' : ''}`} disabled={item.disabled} title={item.hint}
              aria-current={item.active || undefined}
              onClick={() => { setOpen(false); item.onClick(); }}
            >
              <i className={`fa-solid ${item.icon}`} style={item.color ? { color: item.color } : undefined} /> <span>{item.label}</span>{item.count !== undefined && <em>{item.count}</em>}
            </button>
          ) : <hr key={`sep-${i}`} />))}
        </div>
      )}
    </div>
  );
};

/** ການລຽງຂອງຕາຕະລາງ — null = ລຳດັບຈາກ api */
export type Sort<K extends string> = { key: K; desc: boolean } | null;
/** ຫົວຖັນທີ່ກົດລຽງໄດ້: ກົດ 1 = ນ້ອຍ → ຫຼາຍ, 2 = ກັບກັນ, 3 = ເລີກລຽງ */
export const SortTh = <K extends string>({ sortKey, sort, onSort, className, children }: {
  sortKey: K;
  sort: Sort<K>;
  onSort: (sort: Sort<K>) => void;
  className?: string;
  children: ReactNode;
}) => {
  const on = sort?.key === sortKey ? sort : null;
  return (
    <th className={className} aria-sort={on ? (on.desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" onClick={() => onSort(!on ? { key: sortKey, desc: false } : on.desc ? null : { key: sortKey, desc: true })}>
        {children} {on && <i className={`fa-solid fa-caret-${on.desc ? 'down' : 'up'}`} />}
      </button>
    </th>
  );
};
