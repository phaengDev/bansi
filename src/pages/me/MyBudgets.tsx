import { useEffect, useState } from 'react';
import { Loader } from 'rsuite';
import { useT } from '../../context/LanguageContext';
import { Notific } from '../../utils/Notification';
import { useGetData } from '../hr/attendance/attendanceApi';
import BudgetRequestDetail from '../hr/budget/BudgetRequestDetail';
import BudgetRequestForm from '../hr/budget/BudgetRequestForm';
import { isOpen, type BudgetOptions, type BudgetRequestDetailRow, type MyBudgetData } from '../hr/budget/budgetRequestApi';
import { BudgetRow } from '../hr/budget/budgetRequestKit';
import { KIP, totalByCurrency } from '../hr/payroll/payrollApi';
import { refreshMyInbox } from './meInbox';
import type { MyIntent } from './meApi';

type Opened = { id: number; settle?: boolean };

/**
 * ສະເໜີງົບຂອງຂ້ອຍ — ຫົວໜ້າ (ຫຼື ຄົນທີ່ HR ເພີ່ມ) ວາງແຜນ + ລວມເງິນ ສົ່ງໃຫ້ປະທານອະນຸມັດ; ໄດ້ຮັບເງິນແລ້ວ ສະຫຼຸບພ້ອມໃບບິນ.
 * ສິ່ງທີ່ຂ້ອຍຕ້ອງເຮັດ (ແກ້, ສະຫຼຸບ) ຢູ່ເທິງສຸດ ພ້ອມປຸ່ມ
 */
const MyBudgets = ({ intent, onIntentDone }: { intent?: MyIntent | null; onIntentDone: () => void }) => {
  const t = useT();
  const { data, loading, reload } = useGetData<MyBudgetData>('/budget-request/me');
  const { data: options } = useGetData<{ data: BudgetOptions }>('/budget-request/me/options');
  const [opened, setOpened] = useState<Opened | null>(null);
  /** undefined = ປິດຟອມ, null = ໃບໃໝ່ */
  const [editing, setEditing] = useState<BudgetRequestDetailRow | null | undefined>(undefined);

  useEffect(() => {
    if (!intent) return;
    if (intent.action === 'open') setOpened({ id: intent.id });
    else if (intent.action === 'new') {
      if (!data) return;
      if (data.can_propose) setEditing(null);
      else Notific.warning('bgrCannotPropose');
    }
    onIntentDone();
  }, [intent, data, onIntentDone]);

  const refresh = () => {
    reload();
    refreshMyInbox();
  };
  const rows = data?.data ?? [];
  const todo = rows.filter((r) => r.can.settle || r.state === 'returned' || r.state === 'draft');
  /** ເງິນທີ່ຮັບມາແລ້ວ ຍັງບໍ່ໄດ້ສະຫຼຸບ */
  const toSettle = rows.filter((r) => r.can.settle);
  const holding = toSettle.length ? totalByCurrency(toSettle, (r) => r.paid_amount ?? 0, KIP) : '';
  const waiting = rows.filter((r) => !todo.includes(r) && isOpen(r.state));
  const closed = rows.filter((r) => !todo.includes(r) && !waiting.includes(r));
  const groups = [
    { key: 'todo', title: 'bgrMineTodo', icon: 'fa-hand-point-right', rows: todo },
    { key: 'waiting', title: 'bgrMineWaiting', icon: 'fa-hourglass-half', rows: waiting },
    { key: 'closed', title: 'bgrMineClosed', icon: 'fa-folder-open', rows: closed },
  ];

  return (
    <div className="acc-rp att-page my-page">
      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          {holding && <span className="bgr-held"><i className="fa-solid fa-wallet" /> {t('bgrMineHeld')} <b>{holding}</b></span>}
          <div className="acc-rp-actions">
            <button type="button" className="acc-rp-btn" onClick={refresh} disabled={loading} aria-label={t('reload')}><i className="fa-solid fa-rotate-right" /></button>
            {data?.can_propose && (
              <button type="button" className="acc-rp-btn is-primary" disabled={!options} onClick={() => setEditing(null)}>
                <i className="fa-solid fa-plus" /> {t('bgrNew')}
              </button>
            )}
          </div>
        </div>
      </div>

      {!data ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : (
        <div className={`acc-rp-body bgr-mine${loading ? ' is-refreshing' : ''}`}>
          {!data.can_propose && <p className="my-form-warn"><i className="fa-solid fa-circle-info" /> {t('bgrCannotPropose')}</p>}
          {!rows.length && (
            <div className="acc-class-empty ast-empty">
              <i className="fa-solid fa-file-circle-plus" />
              <p>{t('bgrMineNone')}</p>
              <small>{t('bgrMineNoneHint')}</small>
            </div>
          )}
          {groups.filter((g) => g.rows.length).map((g) => (
            <section key={g.key}>
              <h4 className="my-apv-head"><i className={`fa-solid ${g.icon}`} /> {t(g.title)} <em>{g.rows.length}</em></h4>
              <div className="ast-list bgr-list is-mine">
                {g.rows.map((row) => (
                  <BudgetRow key={row._uuid} row={row} onClick={() => setOpened({ id: row._uuid })}>
                    {row.can.settle ? (
                      <button type="button" className="acc-rp-btn is-primary" onClick={() => setOpened({ id: row._uuid, settle: true })}><i className="fa-solid fa-receipt" /> {t('bgrSettle')}</button>
                    ) : undefined}
                  </BudgetRow>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {opened && (
        <BudgetRequestDetail id={opened.id} mine start={opened.settle ? 'settle' : undefined} onClose={() => setOpened(null)} onChanged={refresh}
          onEdit={(row) => {
            setOpened(null);
            setEditing(row);
          }}
        />
      )}
      {editing !== undefined && options && <BudgetRequestForm row={editing} options={options.data} onClose={() => setEditing(undefined)} onSaved={refresh} />}
    </div>
  );
};

export default MyBudgets;
