import { useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { canCreate, canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { FilterSelect, SearchBox, YearStepper } from '../../account/setting/settingKit';
import { useGetData, usePostData } from '../attendance/attendanceApi';
import { useBranchView } from '../branch/branchKit';
import { KIP, totalByCurrency } from '../payroll/payrollApi';
import { refreshHrPending } from '../hrPending';
import BudgetRequestDetail from './BudgetRequestDetail';
import BudgetRequestForm from './BudgetRequestForm';
import BudgetSettingModal from './BudgetSettingModal';
import { KINDS, isOpen, type BudgetKind, type BudgetListData, type BudgetRequestDetailRow, type BudgetRequestRow, type BudgetState, type StaffBudgetOptions } from './budgetRequestApi';
import { BudgetRow } from './budgetRequestKit';

type Tab = 'waiting' | 'pay' | 'using' | 'closed' | 'all';
const inState = (...states: BudgetState[]) => (row: BudgetRequestRow) => states.includes(row.state);
const TABS: { key: Tab; label: string; match: (row: BudgetRequestRow) => boolean; alert?: boolean }[] = [
  { key: 'waiting', label: 'bgrTabWaiting', match: inState('pending', 'over', 'returned'), alert: true },
  { key: 'pay', label: 'bgrTabPay', match: inState('approved') },
  { key: 'using', label: 'bgrTabUsing', match: inState('paid', 'settling') },
  { key: 'closed', label: 'bgrTabClosed', match: (row) => !isOpen(row.state) },
  { key: 'all', label: 'bgrTabAll', match: () => true },
];

const EMPTY: Record<Tab, { icon: string; text: string }> = {
  waiting: { icon: 'fa-mug-hot', text: 'bgrNoneWaiting' },
  pay: { icon: 'fa-money-bill-transfer', text: 'bgrNonePay' },
  using: { icon: 'fa-receipt', text: 'bgrNoneUsing' },
  closed: { icon: 'fa-folder-open', text: 'bgrNoneClosed' },
  all: { icon: 'fa-file-invoice-dollar', text: 'bgrNone' },
};

/**
 * ສະເໜີງົບ (ໜ້າຕ່າງ HR) — ທຸກໃບ: ລໍອະນຸມັດ, ລໍຈ່າຍ, ກຳລັງໃຊ້ / ລໍສະຫຼຸບ, ຈົບແລ້ວ. ທີ່ຍັງບໍ່ຈົບສະແດງທຸກປີ, ທີ່ຈົບແລ້ວຕາມປີ.
 * ຜູ້ມີສິດ "ອະນຸມັດງົບ" ຕັດສິນໄດ້ຈາກໜ້ານີ້ນຳ (ນອກຈາກ ຂອງຂ້ອຍ → ອະນຸມັດຄຳຂໍ ແລະ app).
 * HR ສະເໜີແທນຫົວໜ້າໄດ້ (ເລືອກວ່າໃນນາມໃຜ) ແລະ ແກ້ໃບທີ່ຖືກສົ່ງກັບແທນໄດ້
 */
const BudgetRequestPage = () => {
  const t = useT();
  const branches = useBranchView();
  const [year, setYear] = useState(moment().year());
  const { data, loading, reload } = usePostData<BudgetListData>('/budget-request/fetch', { year, ...branches.body });
  const [tab, setTab] = useState<Tab | null>(null);
  const [keyword, setKeyword] = useState('');
  const [kind, setKind] = useState<BudgetKind | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [setting, setSetting] = useState(false);
  const { data: options, reload: reloadOptions } = useGetData<{ data: StaffBudgetOptions }>('/budget-request/options');
  /** undefined = ປິດຟອມ, null = ໃບໃໝ່ */
  const [editing, setEditing] = useState<BudgetRequestDetailRow | null | undefined>(undefined);

  const rows = data?.data ?? [];
  const q = keyword.trim().toLowerCase();
  const base = rows.filter((r) => (!kind || r.kind === kind)
    && (!q || [r.number, r.title, r.reason, r.employee?.name, r.employee?.emp_code, r.employee?.department].filter(Boolean).join(' ').toLowerCase().includes(q)));
  // ຍັງບໍ່ເລືອກ = ແຖບທຳອິດທີ່ມີວຽກ
  const active: Tab = tab ?? TABS.find((x) => x.key !== 'closed' && rows.some(x.match))?.key ?? 'waiting';
  const shown = base.filter(TABS.find((x) => x.key === active)!.match);
  const sum = (match: (row: BudgetRequestRow) => boolean, amount: (row: BudgetRequestRow) => number) => totalByCurrency(rows.filter(match), amount, KIP);

  const refresh = () => {
    reload();
    refreshHrPending();
  };

  return (
    <div className="acs-page ast-page bgr-page">
      <div className="acs-toolbar">
        <div className="acc-type-segment" role="tablist">
          {TABS.map((x) => {
            const count = rows.filter(x.match).length;
            // ແດງ = ມີໃບລໍຕັດສິນແທ້ (ໃບທີ່ສົ່ງກັບ ລໍຜູ້ສະເໜີແກ້)
            const alert = x.alert && rows.some(inState('pending', 'over'));
            return (
              <button key={x.key} type="button" role="tab" aria-selected={active === x.key} className={active === x.key ? 'is-active' : ''} onClick={() => setTab(x.key)}>
                {t(x.label)} <em className={alert ? 'is-alert' : ''}>{count}</em>
              </button>
            );
          })}
        </div>
        {branches.filter}
        <SearchBox value={keyword} onChange={setKeyword} placeholder={t('bgrSearch')} />
        <FilterSelect data={(Object.keys(KINDS) as BudgetKind[]).map((key) => ({ value: key, label: t(KINDS[key].label) }))} value={kind} onChange={setKind} placeholder={t('bgrAllKinds')} width={150} />
        <YearStepper year={year} onChange={setYear} max={moment().year()} />
        <button type="button" className="acc-rp-btn" disabled={!canEdit} onClick={() => setSetting(true)} title={t('bgrSetting')}>
          <i className="fa-solid fa-sliders" /> {t('bgrSettingShort')}
        </button>
        <button type="button" className="acc-class-add" disabled={!canCreate || !options} onClick={() => setEditing(null)} title={t('bgrFormForHint')}>
          <i className="fa-solid fa-plus" /> {t('bgrNew')}
        </button>
      </div>

      {!data ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : (
        <div className={`ast-body${loading ? ' is-refreshing' : ''}`}>
          <div className="ast-stats">
            <span className="is-wait"><i className="fa-solid fa-hourglass-half" /><b>{sum(inState('pending', 'over'), (r) => (r.state === 'over' ? -(r.left ?? 0) : r.amount))}</b><small>{t('bgrStatWaiting')}</small></span>
            <span className="is-out"><i className="fa-solid fa-money-bill-transfer" /><b>{sum(TABS[1].match, (r) => r.amount)}</b><small>{t('bgrStatPay')}</small></span>
            <span><i className="fa-solid fa-receipt" /><b>{sum(TABS[2].match, (r) => r.paid_amount ?? 0)}</b><small>{t('bgrStatUsing')}</small></span>
            <span className="is-free"><i className="fa-solid fa-circle-check" /><b>{sum((r) => r.state === 'done', (r) => r.actual ?? 0)}</b><small>{t('bgrStatDone')} {year}</small></span>
          </div>
          {!shown.length ? (
            <div className="acc-class-empty ast-empty">
              <i className={`fa-solid ${base.length === rows.length ? EMPTY[active].icon : 'fa-magnifying-glass'}`} />
              <p>{t(base.length === rows.length ? EMPTY[active].text : 'rpEmpty')}</p>
            </div>
          ) : (
            <div className="ast-list bgr-list">
              {shown.map((row) => <BudgetRow key={row._uuid} row={row} branch={branches.nameIn(row.employee?.branch_id)} onClick={() => setOpenId(row._uuid)} />)}
            </div>
          )}
        </div>
      )}

      {openId !== null && (
        <BudgetRequestDetail id={openId} onClose={() => setOpenId(null)} onChanged={refresh}
          onEdit={(row) => {
            setOpenId(null);
            setEditing(row);
          }}
        />
      )}
      {editing !== undefined && options && <BudgetRequestForm row={editing} options={options.data} onClose={() => setEditing(undefined)} onSaved={refresh} />}
      {/* ປ່ຽນວ່າໃຜສະເໜີໄດ້ = ລາຍຊື່ໃນຟອມປ່ຽນນຳ */}
      {setting && <BudgetSettingModal onClose={() => setSetting(false)} onSaved={() => { reload(); reloadOptions(); }} />}
    </div>
  );
};

export default BudgetRequestPage;
