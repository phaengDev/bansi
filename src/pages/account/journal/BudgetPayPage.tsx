import { useState } from 'react';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { canEdit } from '../../../utils/localStorage';
import ViewSwitch, { type ViewOption } from '../../../components/Elements/ViewSwitch';
import { ListState, YearStepper } from '../setting/settingKit';
import { refreshAccountingPending } from '../accountingPending';
import { useBranchView } from '../../hr/branch/branchKit';
import { usePostData } from '../../hr/attendance/attendanceApi';
import { KIP, totalByCurrency } from '../../hr/payroll/payrollApi';
import BudgetRequestDetail from '../../hr/budget/BudgetRequestDetail';
import { budgetMoney, day, type BudgetListData, type BudgetRequestRow } from '../../hr/budget/budgetRequestApi';
import { BudgetRow } from '../../hr/budget/budgetRequestKit';
import { DeskEmpty, DeskItem, DeskSection, byWhen } from './deskKit';

type View = 'waiting' | 'using' | 'done';
const VIEWS: ViewOption<View>[] = [
  { key: 'waiting', icon: 'fa-hourglass-half', label: 'deskWaiting' },
  { key: 'using', icon: 'fa-receipt', label: 'bgrTabUsingShort' },
  { key: 'done', icon: 'fa-circle-check', label: 'bgrTabClosed' },
];

type Opened = { id: number; start?: 'pay' | 'confirm' };

/**
 * ສະເໜີງົບ (ບັນທຶກບັນຊີປະຈຳວັນ → ວຽກຈາກ HR) — ບັນຊີຈ່າຍງົບທີ່ປະທານອະນຸມັດ, ກວດການສະຫຼຸບ + ໃບບິນ ແລ້ວຢືນຢັນ (ລົງລາຍຈ່າຍເອງ),
 * ຕິດຕາມເງິນທີ່ຍັງຢູ່ນຳຜູ້ສະເໜີ. ສະເພາະຜູ້ມີສິດເມນູ ບັນທຶກບັນຊີປະຈຳວັນ
 */
const BudgetPayPage = () => {
  const t = useT();
  const branches = useBranchView();
  const [view, setView] = useState<View>('waiting');
  const [year, setYear] = useState(moment().year());
  const { data, loading, reload } = usePostData<BudgetListData>('/budget-request/fetch', { year });
  const [opened, setOpened] = useState<Opened | null>(null);
  const rows = data?.data ?? [];
  const toPay = rows.filter((r) => r.state === 'approved');
  const toConfirm = rows.filter((r) => r.state === 'settling');
  const using = rows.filter((r) => ['paid', 'over', 'settling'].includes(r.state));
  const done = rows.filter((r) => r.state === 'done');
  const total = (list: BudgetRequestRow[], pick: (r: BudgetRequestRow) => number) => totalByCurrency(list, pick, KIP);
  const refresh = () => {
    reload();
    refreshAccountingPending();
  };
  const list = (items: BudgetRequestRow[], icon: string) => (
    <ListState loading={!data && loading} empty={!items.length} icon={icon}>
      <div className="ast-list bgr-list">
        {items.map((row) => <BudgetRow key={row._uuid} row={row} branch={branches.nameIn(row.employee?.branch_id)} onClick={() => setOpened({ id: row._uuid })} />)}
      </div>
    </ListState>
  );

  return (
    <div className={`acc-rp bgr-desk${loading ? ' is-refreshing' : ''}`}>
      <div className="acc-rp-kpis">
        <div className="acc-rp-kpi is-main">
          <small>{t('bgrStatUsing')}</small>
          <b>{total(using, (r) => r.paid_amount ?? 0)}</b>
          <em>{t('advPostAccount')}</em>
        </div>
        <div className="acc-rp-kpi">
          <small>{t('bgrTabPay')}</small>
          <b>{total(toPay, (r) => r.amount)}</b>
          <em className="is-flat">{toPay.length} {t('deskDocs')}</em>
        </div>
        <div className="acc-rp-kpi">
          <small>{t('bgrSettling')}</small>
          <b>{total(toConfirm, (r) => r.actual ?? 0)}</b>
          <em className="is-flat">{toConfirm.length} {t('deskDocs')}</em>
        </div>
        <div className="acc-rp-kpi">
          <small>{t('bgrStatDone')} {year}</small>
          <b>{total(done, (r) => r.actual ?? 0)}</b>
          <em className="is-flat">{done.length} {t('deskDocs')}</em>
        </div>
      </div>

      <div className="acc-desk-bar">
        <ViewSwitch views={VIEWS} value={view} onChange={setView} label="payViewLabel" />
        {view === 'done' && <YearStepper year={year} onChange={setYear} max={moment().year()} />}
      </div>

      {view === 'waiting' && (
        <>
          <DeskSection icon="fa-money-bill-transfer" title={t('bgrDeskPay')} count={toPay.length}>
            {!toPay.length ? <DeskEmpty text={t('bgrNonePay')} /> : (
              <ul className="acc-desk-list">
                {toPay.map((r) => (
                  <DeskItem key={r._uuid} tone="gold" icon="fa-hand-holding-dollar" label={t('bgrApprovedAmount')} amount={budgetMoney(r.amount, r)} title={r.title}
                    detail={[r.number, r.employee?.name, `${t('bgrNeededBy')} ${day(r.needed_date)}`, r.sub?.name].filter(Boolean).join(' · ')}
                    by={<><i className="fa-solid fa-circle-check" /> {byWhen(r.reviewer, r.reviewed_at)}</>}
                  >
                    <button type="button" className="acc-rp-btn" onClick={() => setOpened({ id: r._uuid })}><i className="fa-solid fa-eye" /> {t('bgrView')}</button>
                    <button type="button" className="acc-rp-btn is-primary" disabled={!canEdit} onClick={() => setOpened({ id: r._uuid, start: 'pay' })}><i className="fa-solid fa-money-bill-transfer" /> {t('bgrPay')}</button>
                  </DeskItem>
                ))}
              </ul>
            )}
          </DeskSection>
          <DeskSection icon="fa-clipboard-check" title={t('bgrDeskConfirm')} count={toConfirm.length}>
            {!toConfirm.length ? <DeskEmpty text={t('bgrNoneConfirm')} /> : (
              <ul className="acc-desk-list">
                {toConfirm.map((r) => {
                  const left = r.left ?? 0;
                  return (
                    <DeskItem key={r._uuid} tone="emerald" icon="fa-receipt" label={t('bgrActual')} amount={budgetMoney(r.actual, r)} title={r.title}
                      detail={[r.number, r.employee?.name, `${t('bgrReceived')} ${budgetMoney(r.paid_amount, r)}`,
                        left ? `${t(left > 0 ? 'bgrGiveBack' : 'bgrPayMore')} ${budgetMoney(Math.abs(left), r)}` : ''].filter(Boolean).join(' · ')}
                      by={<><i className="fa-solid fa-user-pen" /> {byWhen(r.employee?.name, r.settled_at)}</>}
                    >
                      <button type="button" className="acc-rp-btn" onClick={() => setOpened({ id: r._uuid })}><i className="fa-solid fa-eye" /> {t('bgrSeeBills')}</button>
                      <button type="button" className="acc-rp-btn is-primary" disabled={!canEdit} onClick={() => setOpened({ id: r._uuid, start: 'confirm' })}><i className="fa-solid fa-check" /> {t('bgrConfirm')}</button>
                    </DeskItem>
                  );
                })}
              </ul>
            )}
          </DeskSection>
        </>
      )}
      {view === 'using' && list(using, 'fa-receipt')}
      {view === 'done' && list(done, 'fa-circle-check')}

      {opened && <BudgetRequestDetail id={opened.id} start={opened.start} onClose={() => setOpened(null)} onChanged={refresh} />}
    </div>
  );
};

export default BudgetPayPage;
