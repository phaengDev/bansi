import { useState } from 'react';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { fullName } from '../hrApi';
import { HrAvatar } from '../hrKit';
import { periodLabel, usePostData } from '../attendance/attendanceApi';
import { ListState, SearchBox } from '../../account/setting/settingKit';
import { useHrPays } from '../../account/accountMenus';
import { accountText, payAmount, totalByCurrency, usePayCurrency } from './payrollApi';
import { BY_CASH, REPAY_PENDING, type RepaymentRow } from './advanceApi';
import { useBranchView } from '../branch/branchKit';
import AdvanceDetail from './AdvanceDetail';

type Filter = 'all' | 'payroll' | 'cash' | 'waiting';
const isWaiting = (r: RepaymentRow) => Number(r.status) === REPAY_PENDING;
const isCash = (r: RepaymentRow) => Number(r.kind) === BY_CASH;
const FILTERS: { key: Filter; label: string; match: (r: RepaymentRow) => boolean }[] = [
  { key: 'all', label: 'all', match: () => true },
  { key: 'payroll', label: 'advByPayroll', match: (r) => !isCash(r) },
  { key: 'cash', label: 'advByCash', match: (r) => isCash(r) && !isWaiting(r) },
  { key: 'waiting', label: 'advRepayWaiting', match: isWaiting },
];

/**
 * ປະຫວັດການສົ່ງຄືນເງິນເບີກຂອງປີ — ຫັກຈາກເງິນເດືອນ ຫຼື ສົ່ງຄືນເອງ (ເງິນສົດ / ໂອນ), ໃຜບັນທຶກ, ບັນຊີຢືນຢັນເມື່ອໃດ ເຂົ້າບັນຊີໃດ.
 * ໃຊ້ຮ່ວມ: ໜ້າເງິນເບີກຂອງ HR ແລະ ໜ້າຂອງບັນຊີ. ກົດແຖວ = ລາຍລະອຽດຂອງເງິນເບີກນັ້ນ (handlesMoney ຄືໃນ AdvanceDetail)
 */
const AdvanceRepayments = ({ year, handlesMoney, onChanged }: { year: number; handlesMoney: boolean; onChanged: () => void }) => {
  const t = useT();
  const company = usePayCurrency();
  /** ລວມຍອດ — ເງິນເບີກຕ່າງສະກຸນ ລວມແຍກຕາມສະກຸນ */
  const total = (list: RepaymentRow[]) => totalByCurrency(list, (r) => r.amount, company);
  const { data, loading, reload } = usePostData<{ data: RepaymentRow[] }>('/advance/repayment/fetch', { year });
  const [filter, setFilter] = useState<Filter>('all');
  const [keyword, setKeyword] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const branches = useBranchView();

  // ບໍລິສັດທີ່ບໍ່ມີໂມດູນບັນຊີ: HR ຮັບເງິນເອງ ບໍ່ມີຂັ້ນ "ລໍຖ້າບັນຊີ" (ເຫຼືອແຕ່ຂອງເກົ່າ ຖ້າເຄີຍມີ)
  const hrPays = useHrPays();
  const waitingText = t(hrPays ? 'advRepayWaitingHr' : 'advRepayWaiting');

  const rows = (data?.data ?? []).filter((r) => branches.keep(r.employee?.branch_id));
  const filters = FILTERS.filter((f) => f.key !== 'waiting' || !hrPays || rows.some(isWaiting));
  const q = keyword.trim().toLowerCase();
  const found = rows.filter((r) => !q || `${r.number ?? ''} ${r.employee?.emp_code ?? ''} ${fullName(r.employee)} ${r.note ?? ''}`.toLowerCase().includes(q));
  const shown = found.filter(FILTERS.find((f) => f.key === filter)!.match);
  const received = shown.filter((r) => !isWaiting(r));

  return (
    <div className={`acc-rp-body${loading ? ' is-refreshing' : ''}`}>
      <div className="att-toolbar">
        <div className="acc-type-segment" role="tablist">
          {filters.map((f) => (
            <button key={f.key} type="button" role="tab" aria-selected={filter === f.key} className={filter === f.key ? 'is-active' : ''} onClick={() => setFilter(f.key)}>
              {f.key === 'waiting' ? waitingText : t(f.label)} <em>{found.filter(f.match).length}</em>
            </button>
          ))}
        </div>
        <div className="att-toolbar-tools">
          {branches.filter}
          <SearchBox value={keyword} onChange={setKeyword} placeholder={t('search')} />
        </div>
      </div>

      <ListState loading={!data && loading} empty={!shown.length} icon="fa-clock-rotate-left">
        <div className="acc-gl-group">
          <div className="acc-rp-scroll">
            <table className="acc-gl-table hr-table att-table adv-history">
              <thead>
                <tr>
                  <th>{t('advRepaidOn')}</th>
                  <th>{t('hrEmployee')}</th>
                  <th>{t('advRepayWay')}</th>
                  <th className="is-num">{t('advAmount')}</th>
                  <th>{t('status')}</th>
                  <th>{t('advRecordedBy')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r._uuid} className={`is-click${isWaiting(r) ? ' is-waiting' : ''}`} onClick={() => setOpenId(r.advance_id)}>
                    <td><b>{moment(r.repay_date).format('DD/MM/YYYY')}</b><small className="acc-gl-ref d-block">{r.number ?? '—'}</small></td>
                    <td>
                      <span className="hr-person">
                        <HrAvatar url={r.employee?.profile_url} name={r.employee?.first_name} />
                        <span><b>{fullName(r.employee) || '—'}</b><small className="acc-gl-ref">{branches.lineOf(r.employee)}</small></span>
                      </span>
                    </td>
                    <td>
                      <b><i className={`fa-solid ${isCash(r) ? 'fa-money-bill-wave' : 'fa-money-check-dollar'} adv-way`} /> {isCash(r) ? t('advByCash') : `${t('advByPayroll')} ${r.period ? periodLabel(r.period) : ''}`}</b>
                      <small className="acc-gl-ref d-block">{[accountText(r.account), r.note].filter(Boolean).join(' · ') || '—'}</small>
                    </td>
                    <td className="is-num"><b>{payAmount(r.amount, r.currency)}</b></td>
                    <td>{isWaiting(r)
                      ? <span className="adv-pending">{waitingText}</span>
                      : <span className="att-state is-present"><i className="fa-solid fa-circle-check" /> {t('advRepayReceived')}</span>}
                    </td>
                    <td>
                      {r.recorded_by ?? '—'}
                      {r.confirmed_by && <small className="acc-gl-ref d-block"><i className="fa-solid fa-check" /> {r.confirmed_by}{r.confirmedAt ? ` · ${moment(r.confirmedAt).format('DD/MM/YYYY')}` : ''}</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>{t('advRepaidTotal')} · {received.length} {t('payHistTimes')}</td>
                  <td className="is-num">{total(received)}</td>
                  <td colSpan={2}>{shown.length > received.length && `${waitingText} ${total(shown.filter(isWaiting))}`}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </ListState>

      {openId && (
        <AdvanceDetail id={openId} handlesMoney={handlesMoney} onClose={() => setOpenId(null)}
          onChanged={() => {
            reload();
            onChanged();
          }}
        />
      )}
    </div>
  );
};

export default AdvanceRepayments;
