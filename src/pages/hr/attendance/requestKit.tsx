import moment from 'moment';
import { SelectPicker } from 'rsuite';
import { useT } from '../../../context/LanguageContext';
import type { EmployeeRef } from '../hrApi';
import { PAID_LEAVE, dayLabel, leaveTone, type LeaveBalance, type LeaveType } from './attendanceApi';
import type { LeaveFile } from './LeaveFiles';

/**
 * ຄຳຂໍລາພັກ ແລະ ແຈ້ງລືມສະແກນ — ໃຊ້ຮ່ວມກັນລະຫວ່າງໜ້າ HR (ອະນຸມັດ) ແລະ ພື້ນທີ່ຂອງຂ້ອຍ (ພະນັກງານຂໍເອງ).
 * status ຂອງທັງສອງ: 1 ລໍຖ້າ, 2 ອະນຸມັດ, 3 ປະຕິເສດ, 4 ຍົກເລີກ (ສີຢືມ .att-state)
 */
export const REQ_PENDING = 1;
export const REQ_APPROVED = 2;
export const REQ_REJECTED = 3;
export const REQ_CANCELLED = 4;
export const REQUEST_STATUSES: Record<number, { label: string; tone: string; icon: string }> = {
  [REQ_PENDING]: { label: 'leaveStatusPending', tone: 'is-late', icon: 'fa-hourglass-half' },
  [REQ_APPROVED]: { label: 'leaveStatusApproved', tone: 'is-present', icon: 'fa-circle-check' },
  [REQ_REJECTED]: { label: 'leaveStatusRejected', tone: 'is-absent', icon: 'fa-circle-xmark' },
  [REQ_CANCELLED]: { label: 'leaveStatusCancelled', tone: 'is-off', icon: 'fa-ban' },
};

/** lead_status — ຂັ້ນຫົວໜ້າທີມ (ລູກທີມ): 1 ລໍຫົວໜ້າ, 2 ຫົວໜ້າອະນຸມັດແລ້ວ (ລໍ HR), 3 ຫົວໜ້າປະຕິເສດ; null = HR ເລີຍ */
export const LEAD_WAITING = 1;
export const LEAD_APPROVED = 2;
export const LEAD_REJECTED = 3;

/** LeaveRequest.source — 2 = HR ບັນທຶກແທນ (ໃບລາເຈ້ຍທີ່ພະນັກງານເຊັນ, ອະນຸມັດທັນທີ) */
export const LEAVE_FROM_HR = 2;

/** ປ້າຍສະຖານະ (ສີ + ໄອຄອນ + ຄຳ) ຈາກ meta ຂອງຕາຕະລາງສະຖານະໃດກໍໄດ້ (ຄຳຂໍ, ເງິນເບີກ …) */
export const StatusTag = ({ meta }: { meta: { label: string; tone: string; icon: string } }) => {
  const t = useT();
  return <span className={`att-state ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

export type LeaveRequest = {
  _uuid: number;
  employee_id: number;
  /** null = ຄຳຂໍເກົ່າກ່ອນມີປະເພດ — ສະແດງຕາມ leave_type (ໄດ້/ບໍ່ໄດ້ເງິນເດືອນ) */
  leave_type_id: number | null;
  /** status ຂອງ tbl_attendance ທີ່ບັນທຶກຕອນອະນຸມັດ: 2 ໄດ້ເງິນເດືອນ, 3 ບໍ່ໄດ້ */
  leave_type: number;
  type: Pick<LeaveType, '_uuid' | 'name' | 'paid' | 'max_per_year' | 'max_per_request'> | null;
  start_date: string;
  end_date: string;
  /** ມື້ເຮັດວຽກໃນຊ່ວງ (ຕອນຂໍ) / ມື້ທີ່ບັນທຶກແທ້ (ຕອນອະນຸມັດ) — ລາເຄິ່ງມື້ = 0.5 */
  days: number;
  /** ລາເຄິ່ງມື້ (ຄຳຂໍ 1 ມື້): 1 ເຄິ່ງເຊົ້າ, 2 ເຄິ່ງບ່າຍ, null = ທັງມື້ — api ລຸ້ນເກົ່າ = ບໍ່ມີ */
  half_day?: number | null;
  reason: string;
  status: number;
  review_note: string | null;
  reviewedAt: string | null;
  createdAt: string;
  employee?: (EmployeeRef & { position?: { _uuid: number; position_name: string } | null }) | null;
  /** ໃບລາທີ່ພະນັກງານແນບ (api ລຸ້ນເກົ່າ = ບໍ່ມີ) */
  files?: LeaveFile[];
  /** ຂັ້ນຫົວໜ້າທີມ (api ລຸ້ນເກົ່າ = ບໍ່ມີ) */
  lead_status?: number | null;
  lead_name?: string | null;
  lead_note?: string | null;
  lead_at?: string | null;
  /** 1 ພະນັກງານຂໍເອງ, 2 HR ບັນທຶກແທນ (api ລຸ້ນເກົ່າ = ບໍ່ມີ) */
  source?: number;
};

/** ປ້າຍຂັ້ນຫົວໜ້າທີມ — ລໍ / ອະນຸມັດ / ປະຕິເສດ ໂດຍໃຜ ເມື່ອໃດ */
export const LeadStep = ({ row }: { row: Pick<LeaveRequest, 'lead_status' | 'lead_name' | 'lead_note' | 'lead_at'> }) => {
  const t = useT();
  if (!row.lead_status) return null;
  const meta = {
    [LEAD_WAITING]: { label: 'leaveLeadWaiting', icon: 'fa-user-clock', tone: 'is-wait' },
    [LEAD_APPROVED]: { label: 'leaveLeadApproved', icon: 'fa-user-check', tone: 'is-ok' },
    [LEAD_REJECTED]: { label: 'leaveLeadRejected', icon: 'fa-user-xmark', tone: 'is-no' },
  }[row.lead_status];
  if (!meta) return null;
  return (
    <span className={`lv-lead ${meta.tone}`}>
      <i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}{row.lead_name ? ` · ${row.lead_name}` : ''}
      {row.lead_at && row.lead_status !== LEAD_WAITING && <em>{moment(row.lead_at).format('DD/MM HH:mm')}</em>}
      {row.lead_note && row.lead_status !== LEAD_REJECTED && <small>{row.lead_note}</small>}
    </span>
  );
};

/** ສະຖານະຂອງຄຳຂໍລາພັກ: ລໍຫົວໜ້າທີມ ຫຼື ສະຖານະ + ຂັ້ນຫົວໜ້າ + ໝາຍເຫດຂອງຜູ້ອະນຸມັດ */
export const LeaveStatusCell = ({ row }: { row: LeaveRequest }) => {
  const t = useT();
  const waitingLead = row.status === REQ_PENDING && row.lead_status === LEAD_WAITING;
  return (
    <>
      {waitingLead
        ? <span className="att-state is-late"><i className="fa-solid fa-user-clock" /> {t('leaveLeadWaiting')}</span>
        : <StatusTag meta={REQUEST_STATUSES[row.status] ?? REQUEST_STATUSES[REQ_PENDING]} />}
      <LeadStep row={row} />
      {row.review_note && <small className="acc-gl-ref d-block">{row.review_note}</small>}
    </>
  );
};

export const rangeLabel = (row: Pick<LeaveRequest, 'start_date' | 'end_date'>) =>
  row.start_date === row.end_date ? dayLabel(row.start_date) : `${dayLabel(row.start_date)} – ${dayLabel(row.end_date)}`;

/** ຊື່ປະເພດຂອງຄຳຂໍ + ສີຕາມ ໄດ້/ບໍ່ໄດ້ເງິນເດືອນ (ຄຳຂໍເກົ່າບໍ່ມີປະເພດ = ປ້າຍ ໄດ້/ບໍ່ໄດ້ເງິນເດືອນ) */
export const typeLabel = (row: LeaveRequest, t: (key: string) => string) => {
  const meta = leaveTone(row.type ? row.type.paid : row.leave_type === PAID_LEAVE);
  return { tone: meta.tone, label: row.type?.name ?? t(meta.label) };
};

/** ຄຳຂໍນີ້ເກີນຂີດຈຳກັດຂອງປະເພດ (ຕໍ່ຄັ້ງ / ມື້ທີ່ເຫຼືອຂອງປີ) */
export const isOver = (b: LeaveBalance | undefined, days: number) =>
  !!b && ((!!b.max_per_request && days > b.max_per_request) || (b.remaining !== null && days > b.remaining));

/** ຄຳຂໍ `days` ມື້ ເກີນຂີດຈຳກັດຂອງປະເພດນີ້ບໍ — ຕໍ່ຄັ້ງ / ມື້ທີ່ເຫຼືອໃນປີ (backend ບໍ່ໃຫ້ອະນຸມັດ) */
const overOf = (b: LeaveBalance, days: number) => ({
  request: !!b.max_per_request && days > b.max_per_request,
  year: b.remaining !== null && days > b.remaining,
});

/** ແຖວຂອງປະເພດການລາ — ໄອຄອນ (ສີຕາມໄດ້/ບໍ່ໄດ້ເງິນເດືອນ), ຊື່, ມື້ທີ່ເຫຼືອ; ເກີນສິດ = ສີແດງ. compact = ຄ່າທີ່ເລືອກໃນກ່ອງ (ແຖວດຽວ) */
const LeaveTypeLine = ({ b, days, compact }: { b: LeaveBalance; days: number; compact?: boolean }) => {
  const t = useT();
  const meta = leaveTone(b.paid);
  const over = overOf(b, days);
  const left = b.max_per_year ? `${t('lvBalanceLeft')} ${b.remaining} / ${b.max_per_year} ${t('leaveDayUnit')}` : t('lvTypeUnlimited');
  return (
    <span className={`lv-type-line ${meta.tone}${over.request || over.year ? ' is-over' : ''}${compact ? ' is-compact' : ''}`}>
      <span className="lv-type-icon"><i className={`fa-solid ${meta.icon}`} /></span>
      <span>
        <b>{b.name}</b>
        <small>{compact ? left : `${t(meta.label)} · ${left}`}</small>
        {!compact && (over.request || over.year) && (
          <small className="lv-type-over">
            <i className="fa-solid fa-triangle-exclamation" />{' '}
            {over.request ? `${t('lvOverRequest')} ${b.max_per_request} ${t('leaveDayUnit')}` : t('lvOverYear')}
          </small>
        )}
      </span>
    </span>
  );
};

/**
 * ປະເພດການລາ (ກ່ອງເລືອກ) + ມື້ທີ່ເຫຼືອໃນປີ — ປະເພດທີ່ຄຳຂໍນີ້ເກີນຂີດຈຳກັດ = ສີແດງ, ເລືອກແລ້ວມີຄຳເຕືອນໃຕ້ກ່ອງ.
 * HR ໃຊ້ຕອນອະນຸມັດ (ເລືອກປະເພດຄືນໄດ້), ພະນັກງານໃຊ້ຕອນຂໍລາພັກ
 */
export const LeaveTypePicker = ({ balances, days, value, onChange }: {
  balances: LeaveBalance[];
  days: number;
  value: number | null;
  onChange: (value: number) => void;
}) => {
  const t = useT();
  const byId = new Map(balances.map((b) => [b._uuid, b]));
  const picked = value ? byId.get(value) : undefined;
  const over = picked && overOf(picked, days);
  return (
    <div className="lv-type-pick">
      <SelectPicker
        block cleanable={false} searchable={balances.length > 8} placeholder={t('lvPickType')}
        data={balances.map((b) => ({ value: b._uuid, label: b.name }))} value={value}
        onChange={(v) => v !== null && onChange(v)}
        popupClassName="acc-book-menu lv-type-menu" locale={{ searchPlaceholder: t('search') }}
        renderOption={(_, item) => <LeaveTypeLine b={byId.get(item.value as number)!} days={days} />}
        renderValue={(v) => <LeaveTypeLine b={byId.get(v)!} days={days} compact />}
      />
      {over && (over.request || over.year) && (
        <p className="lv-type-over">
          <i className="fa-solid fa-triangle-exclamation" />{' '}
          {over.request ? `${t('lvOverRequest')} ${picked!.max_per_request} ${t('leaveDayUnit')}` : t('lvOverYear')}
        </p>
      )}
    </div>
  );
};

/** ແຈ້ງລືມສະແກນ (tbl_attendance_request) */
export type Correction = {
  _uuid: number;
  employee_id: number;
  work_date: string;
  /** ເວລາທີ່ຂໍ "HH:mm" — null = ໃຊ້ເວລາທີ່ສະແກນໄວ້ */
  check_in: string | null;
  check_out: string | null;
  reason: string;
  status: number;
  review_note: string | null;
  createdAt: string;
  /** ເວລາທີ່ບັນທຶກໄວ້ໃນມື້ນັ້ນ (ທຽບກັບເວລາທີ່ຂໍ) — ລາຍການຂອງ HR */
  recorded_in?: string | null;
  recorded_out?: string | null;
  /** ມື້ຫຼາຍຊ່ວງ: ຊ່ວງທີ່ຂໍແກ້ (0 = ທຳອິດ) ແລະ ຊື່ "ຊ່ວງ 2 (13:00–17:00)" — null = ທັງມື້ */
  part?: number | null;
  part_label?: string | null;
  employee?: (EmployeeRef & { position?: { _uuid: number; position_name: string } | null }) | null;
};

/** ເວລາທີ່ຂໍ (ຕົວເຂັ້ມ) ທຽບກັບທີ່ສະແກນໄວ້ — ບໍ່ໄດ້ຂໍ = ໃຊ້ທີ່ສະແກນໄວ້ (ຈາງ) */
export const TimePair = ({ requested, recorded }: { requested: string | null; recorded?: string | null }) =>
  requested ? (
    <span>
      <b>{requested}</b>
      {recorded && recorded !== requested && <small className="acc-gl-ref"> ({recorded})</small>}
    </span>
  ) : (
    <span className="acc-gl-ref">{recorded ?? '—'}</span>
  );

/** ຜູ້ຂໍ / ເພື່ອນ ໃນຄຳຂໍ OT ແລະ ແລກກະ */
export type ChainPerson = EmployeeRef & { position?: { _uuid: number; position_name: string } | null };

/**
 * ຂັ້ນຂອງຄຳຂໍ OT / ແລກກະ (API ຄິດໃຫ້): partner ລໍເພື່ອນຕອບຮັບ (ແລກກະ), lead ລໍຫົວໜ້າທີມ, hr ລໍ HR (ຕັດສິນໄດ້ດຽວນີ້), done ຈົບແລ້ວ
 */
export type ChainStage = 'partner' | 'lead' | 'hr' | 'done';

type ChainFields = {
  _uuid: number;
  work_date: string;
  reason: string;
  status: number;
  stage: ChainStage;
  lead_status: number | null;
  lead_name: string | null;
  lead_note: string | null;
  lead_at: string | null;
  /** ຜູ້ຕັດສິນຂັ້ນ HR (ຊື່ພະນັກງານທີ່ຜູກ / ຊື່ບັນຊີ) */
  reviewer: string | null;
  reviewedAt: string | null;
  review_note: string | null;
  createdAt: string;
};

/** OT_TIMING — 1 ຂໍກ່ອນເຮັດ, 2 ແຈ້ງຫຼັງເຮັດແລ້ວ */
export const OT_BEFORE = 1;
export const OT_TIMINGS: Record<number, { label: string; icon: string }> = {
  1: { label: 'otrBefore', icon: 'fa-calendar-plus' },
  2: { label: 'otrAfter', icon: 'fa-clock-rotate-left' },
};

/** ຄຳຂໍ OT ຈາກ app (POST /overtime/request/fetch) — ອະນຸມັດຂັ້ນສຸດທ້າຍ = ລະບົບບັນທຶກ OT (overtime_id) */
export type OtRequest = ChainFields & {
  employee_id: number;
  employee: ChainPerson | null;
  start_time: string;
  end_time: string;
  hours: number;
  kind: number;
  timing: number;
  overtime_id: number | null;
  /** ສະແກນຂອງມື້ນັ້ນ (ໃຫ້ HR ທຽບ) */
  scan: { in: string | null; out: string | null } | null;
};

export type SwapShift = { _uuid: number; code: string; name: string; color: string | null; work_start: string; work_end: string; overnight: boolean };

/** PARTNER — 1 ລໍຕອບ, 2 ຮັບແລ້ວ, 3 ບໍ່ຮັບ */
export const PARTNER_WAITING = 1;
export const PARTNER_ACCEPTED = 2;
export const PARTNER_DECLINED = 3;

/** ຄຳຂໍແລກກະ (POST /swap/fetch) — my_shift = ກະເດີມຂອງຜູ້ຂໍ, partner_shift = ກະເດີມຂອງເພື່ອນ (null = ມື້ພັກ) */
export type ShiftSwapRequest = ChainFields & {
  employee_id: number;
  partner_id: number;
  employee: ChainPerson | null;
  partner: ChainPerson | null;
  my_shift: SwapShift | null;
  partner_shift: SwapShift | null;
  partner_status: number;
  partner_note: string | null;
  partner_at: string | null;
};

/** ມາວຽກວັນພັກ ແຕ່ບໍ່ມີ OT (GET /overtime/offday) — period = ເດືອນເງິນເດືອນຂອງມື້ນັ້ນ */
export type OffdayWork = {
  employee_id: number;
  employee: ChainPerson | null;
  work_date: string;
  holiday: string | null;
  check_in: string | null;
  check_out: string | null;
  hours: number | null;
  kind: number;
  period?: string;
};

/** ຂັ້ນເພື່ອນ (ແລກກະ) — ຮັບ / ບໍ່ຮັບ ເມື່ອໃດ */
const PartnerStep = ({ row }: { row: ShiftSwapRequest }) => {
  const t = useT();
  if (row.partner_status === PARTNER_WAITING) return null;
  const ok = row.partner_status === PARTNER_ACCEPTED;
  return (
    <span className={`lv-lead ${ok ? 'is-ok' : 'is-no'}`}>
      <i className={`fa-solid ${ok ? 'fa-handshake' : 'fa-hand'}`} /> {t(ok ? 'swpPartnerAccepted' : 'swpPartnerDeclined')}
      {row.partner_at && <em>{moment(row.partner_at).format('DD/MM HH:mm')}</em>}
      {row.partner_note && <small>{row.partner_note}</small>}
    </span>
  );
};

/** ສະຖານະຂອງຄຳຂໍ OT / ແລກກະ: ຂັ້ນທີ່ລໍ (ເພື່ອນ / ຫົວໜ້າທີມ) ຫຼື ສະຖານະ + ຂັ້ນເພື່ອນ + ຂັ້ນຫົວໜ້າ + ໝາຍເຫດ ແລະ ຜູ້ຕັດສິນ */
export const ChainStatusCell = ({ row }: { row: OtRequest | ShiftSwapRequest }) => {
  const t = useT();
  const swap = 'partner_status' in row;
  return (
    <>
      {row.stage === 'partner' ? (
        <span className="att-state is-late"><i className="fa-solid fa-user-group" /> {t('swpPartnerWaiting')}</span>
      ) : row.stage === 'lead' ? (
        <span className="att-state is-late"><i className="fa-solid fa-user-clock" /> {t('leaveLeadWaiting')}{row.lead_name ? ` · ${row.lead_name}` : ''}</span>
      ) : (
        <StatusTag meta={REQUEST_STATUSES[row.status] ?? REQUEST_STATUSES[REQ_PENDING]} />
      )}
      {swap && <PartnerStep row={row} />}
      {/* ລໍຫົວໜ້າທີມ ບອກຢູ່ປ້າຍເທິງແລ້ວ (ຫຼື ຍັງບໍ່ຮອດຂັ້ນ ຕອນລໍເພື່ອນ) — ສະແດງສະເພາະເມື່ອຫົວໜ້າຕັດສິນແລ້ວ */}
      {row.lead_status !== LEAD_WAITING && <LeadStep row={row} />}
      {row.status !== REQ_PENDING && row.reviewer && (
        <small className="acc-gl-ref d-block">
          {row.reviewer}{row.reviewedAt ? ` · ${moment(row.reviewedAt).format('DD/MM HH:mm')}` : ''}
        </small>
      )}
      {row.review_note && <small className="acc-gl-ref d-block">{row.review_note}</small>}
    </>
  );
};
