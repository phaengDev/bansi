import moment from 'moment';
import { putApi } from '../../utils/configApi';
import { markReadLocally, refreshMyInbox } from './meInbox';
import { idOf, type MyIntent, type MyNotification, type MyOpen } from './meApi';
import { openCreditApplication } from '../credit/creditNav';
import { ADVANCE_PAY_PAGE, BUDGET_PAY_PAGE, SALARY_PAY_PAGE, refreshAccountingPending } from '../account/accountingPending';
import { openWindowPage } from '../account/windowMemory';
import { requestQuote } from '../crm/crmApi';

/** ໄອຄອນ + ສີ ຕາມປະເພດແຈ້ງເຕືອນ (type ຈາກ notify() ຂອງ backend) */
const TYPE_META: Record<string, { icon: string; tone: string }> = {
  payroll: { icon: 'fa-wallet', tone: 'is-gold' },
  advance: { icon: 'fa-hand-holding-dollar', tone: 'is-gold' },
  budget: { icon: 'fa-file-invoice-dollar', tone: 'is-gold' },
  leave: { icon: 'fa-plane-departure', tone: 'is-sky' },
  attendance: { icon: 'fa-fingerprint', tone: 'is-sky' },
  overtime: { icon: 'fa-business-time', tone: 'is-sky' },
  roster: { icon: 'fa-calendar-days', tone: 'is-sky' },
  approval: { icon: 'fa-clipboard-check', tone: 'is-violet' },
  task: { icon: 'fa-list-check', tone: 'is-emerald' },
  workplan: { icon: 'fa-calendar-week', tone: 'is-emerald' },
  holiday: { icon: 'fa-umbrella-beach', tone: 'is-coral' },
  birthday: { icon: 'fa-cake-candles', tone: 'is-coral' },
  birthday_wish: { icon: 'fa-gift', tone: 'is-coral' },
  birthday_reply: { icon: 'fa-comment-dots', tone: 'is-coral' },
  announcement: { icon: 'fa-bullhorn', tone: 'is-slate' },
  credit: { icon: 'fa-file-pen', tone: 'is-violet' },
  accounting: { icon: 'fa-building-columns', tone: 'is-emerald' },
  crm: { icon: 'fa-file-signature', tone: 'is-sky' },
  arap: { icon: 'fa-file-invoice-dollar', tone: 'is-gold' },
  appraisal: { icon: 'fa-ranking-star', tone: 'is-gold' },
  meeting: { icon: 'fa-people-arrows', tone: 'is-emerald' },
  chat: { icon: 'fa-comments', tone: 'is-sky' },
};
const metaOf = (type: string) => TYPE_META[type] ?? { icon: 'fa-bell', tone: 'is-slate' };

const CREDIT_APP = 'credit-app';
/** ໜ້າຕ່າງນອກພື້ນທີ່ຂອງຂ້ອຍ: ບັນທຶກບັນຊີປະຈຳວັນ (ວຽກຈາກ HR) ແລະ ໜ້າຕ່າງເງິນເດືອນຂອງ HR */
const ACCOUNTING = 'accounting-window';
const HR_PAYROLL = 'hr-payroll-window';
/** ໃບສະເໜີງົບລໍ HR ຈ່າຍ (ບໍລິສັດບໍ່ມີໂມດູນບັນຊີ) — ໜ້າຕ່າງ ສະເໜີງົບ ຂອງ HR */
const HR_BUDGET = 'hr-budget-window';
/** ໃບສະເໜີລາຄາ (CRM) — ເປີດໜ້າຕ່າງໃບສະເໜີລາຄາ ແລະ ລາຍລະອຽດຂອງໃບນັ້ນ */
const CRM_QUOTE = 'crm-quote';
/** ລູກໜີ້ / ເຈົ້າໜີ້ຄົບກຳນົດ — ເປີດໜ້າຕ່າງ ລູກໜີ້ (1) / ເຈົ້າໜີ້ (2) ທີ່ໜ້າພາບລວມ (ໃບທີ່ຕ້ອງຕິດຕາມ, ເກີນກຳນົດກ່ອນ) */
const ARAP = 'arap-window';

/** ແຈ້ງເຕືອນ → ໜ້າຂອງພື້ນທີ່ຂອງຂ້ອຍທີ່ກ່ຽວຂ້ອງ (ref = "<ປະເພດ>:<id>…"); null = ອ່ານຢ່າງດຽວ (ເຊັ່ນ ແຈ້ງການ) */
export const notificationTarget = (n: MyNotification): { key: string; intent?: MyIntent } | null => {
  const [kind, a] = (n.ref ?? '').split(':');
  switch (kind) {
    case 'leave': return { key: 'leaves' };
    case 'correction': return { key: 'corrections' };
    case 'advance': return { key: 'advances' };
    // ໃບສະເໜີງົບຂອງຂ້ອຍ (ອະນຸມັດ / ສົ່ງກັບ / ຈ່າຍ / ເຕືອນໃຫ້ສະຫຼຸບ)
    case 'budget': return { key: 'budgets', intent: Number(a) > 0 ? { action: 'open', id: Number(a) } : undefined };
    case 'hr-budget': return { key: HR_BUDGET };
    case 'payroll': return { key: 'pay' };
    case 'task': return { key: 'tasks', intent: Number(a) > 0 ? { action: 'open', id: Number(a) } : undefined };
    case 'approve': return { key: 'approvals', intent: a ? { action: 'tab', tab: a } : undefined };
    case 'workplan': return { key: 'workplans' };
    case 'overtime': return { key: 'attendance' };
    case 'holiday': return { key: 'today' };
    case 'birthday':
    case 'wish': return { key: 'team' };
    // ຄຳຮ້ອງຂໍກູ້ລໍທ່ານພິຈາລະນາ → ໜ້າຕ່າງ ຄຳຮ້ອງຂໍກູ້ (ບໍ່ແມ່ນໜ້າຂອງຂ້ອຍ)
    case 'credit-app': return Number(a) > 0 ? { key: CREDIT_APP, intent: { action: 'open', id: Number(a) } } : null;
    // HR ສົ່ງມາ → ໜ້າຈ່າຍເງິນເດືອນ / ເງິນເບີກ ຂອງບັນຊີ (acct:<payroll|advance|repay|budget>:<id>)
    case 'acct': return { key: ACCOUNTING, intent: { action: 'tab', tab: a === 'budget' ? BUDGET_PAY_PAGE : a === 'advance' || a === 'repay' ? ADVANCE_PAY_PAGE : SALARY_PAY_PAGE } };
    // ບັນຊີຈ່າຍ / ສົ່ງຄືນ / ຢືນຢັນ → ໜ້າຕ່າງເງິນເດືອນຂອງ HR
    case 'hr-payroll': return { key: HR_PAYROLL, intent: { action: 'tab', tab: 'runs' } };
    case 'hr-advance': return { key: HR_PAYROLL, intent: { action: 'tab', tab: 'advances' } };
    // ນັດຕິດຕາມ / ຖືກເພີ່ມເປັນຜູ້ຕິດຕາມ (crm:<id>[:<ມື້ນັດ>])
    case 'crm': return Number(a) > 0 ? { key: CRM_QUOTE, intent: { action: 'open', id: Number(a) } } : null;
    // ລູກໜີ້ / ເຈົ້າໜີ້ຄົບກຳນົດ (arap:<1|2>:<ມື້>) — ແຈ້ງສະເພາະເວັບ
    case 'arap': return { key: ARAP, intent: { action: 'tab', tab: a === '2' ? '2' : '1' } };
    // ຮອບປະເມີນໃໝ່ / HR ສົ່ງຄືນ → ໜ້າປະເມີນລູກທີມ (ຜົນຂອງຕົນເອງເບິ່ງໃນ app — appraisal:<id> ອ່ານຢ່າງດຽວ)
    case 'appraisal-team': return { key: 'appraisals' };
    // ເຊີນ / ປ່ຽນ / ຍົກເລີກ / ເຕືອນ / ບົດບັນທຶກ (meeting:<id>[:…]) → ເປີດນັດນັ້ນ
    case 'meeting': return { key: 'meetings', intent: Number(a) > 0 ? { action: 'open', id: Number(a) } : undefined };
    // ແຊັດ (chat:<ຫ້ອງ>)
    case 'chat': return { key: 'chats', intent: Number(a) > 0 ? { action: 'open', id: Number(a) } : undefined };
    default: break;
  }
  return n.type === 'attendance' ? { key: 'attendance' } : null;
};

/** ກົດແຈ້ງເຕືອນ: ອ່ານແລ້ວ (ຕົວເລກຫຼຸດທັນທີ) ແລະ ເປີດໜ້າທີ່ກ່ຽວຂ້ອງ (ຖ້າມີ) */
export const openNotification = (n: MyNotification, onOpen: MyOpen) => {
  if (n.is_new) {
    markReadLocally(n._uuid);
    putApi(`/notification/me/read/${idOf(n)}`, {}).catch(() => refreshMyInbox());
  }
  const target = notificationTarget(n);
  const tab = target?.intent?.action === 'tab' ? String(target.intent.tab) : '';
  if (target?.key === CREDIT_APP) openCreditApplication(target.intent?.action === 'open' ? Number(target.intent.id) : 0);
  else if (target?.key === ACCOUNTING) {
    refreshAccountingPending();
    openWindowPage('journal', tab);
  }
  else if (target?.key === HR_PAYROLL) openWindowPage('payroll', tab || 'runs');
  else if (target?.key === HR_BUDGET) openWindowPage('budgetRequests', '');
  else if (target?.key === ARAP) {
    const payables = tab === '2';
    openWindowPage(payables ? 'payables' : 'receivables', 'overview', payables ? 'arap-2' : 'arap-1');
  }
  else if (target?.key === CRM_QUOTE) {
    requestQuote(target.intent?.action === 'open' ? Number(target.intent.id) : 0);
    openWindowPage('crmQuotes', '');
  }
  else if (target) onOpen(target.key, target.intent);
};

/** ໃໝ່ສຸດກ່ອນ */
export const newestFirst = (rows: MyNotification[]) =>
  [...rows].sort((a, b) => moment(b.createdAt).valueOf() - moment(a.createdAt).valueOf() || b._uuid - a._uuid);

/**
 * ແຖວແຈ້ງເຕືອນໜຶ່ງ — ໃຊ້ຮ່ວມ: ໜ້າ ແຈ້ງເຕືອນຂອງຂ້ອຍ ແລະ ກ່ອງ "ຂອງຂ້ອຍ" ໃນ taskbar.
 * ຍັງບໍ່ອ່ານ = ພື້ນອ່ອນ + ຂີດຊ້າຍ + ຈຸດ; time = ຮູບແບບເວລາ (ກ່ອງໃນ taskbar ບອກມື້ນຳ)
 */
export const NotificationItem = ({ n, onClick, time = 'HH:mm' }: { n: MyNotification; onClick: () => void; time?: string }) => {
  const meta = metaOf(n.type);
  const target = notificationTarget(n);
  return (
    <button type="button" className={`my-notification${n.is_new ? ' is-new' : ''}${target ? '' : ' is-static'}`} onClick={onClick}>
      <span className={`my-notification-icon ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /></span>
      <span className="my-notification-text">
        <b>{n.title}</b>
        {n.body && <span>{n.body}</span>}
      </span>
      <span className="my-notification-side">
        <small>{moment(n.createdAt).format(time)}</small>
        {target && <i className="fa-solid fa-chevron-right" />}
      </span>
    </button>
  );
};
