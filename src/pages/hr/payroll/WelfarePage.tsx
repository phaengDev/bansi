import { useEffect, useMemo, useState } from 'react';
import { Loader } from 'rsuite';
import { getApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { useDepartments } from '../../../utils/selectOption';
import { DepartmentFilter, SettingToolbar } from '../../account/setting/settingKit';
import { HrAvatar } from '../hrKit';
import { fullName } from '../hrApi';
import { useBranchView } from '../branch/branchKit';
import { payMoney, totalByCurrency, usePayCurrency, type PayCurrencyInfo } from './payrollApi';
import { CurrencyChip, sameCurrency } from './payCurrencyKit';
import {
  WelfareAddModal, WelfareModal, primeWelfareItems, useColumnLabel, useWelfareName, welfareColumns,
  type WelfareColumn, type WelfareItem, type WelfareNow,
} from './welfareKit';

/** currency / currency_change = ສະກຸນເງິນເດືອນຂອງຄົນ (ຍອດເປັນສະກຸນນີ້) */
type OverviewRow = PayCurrencyInfo & {
  _uuid: number; emp_code: string; first_name: string; last_name: string | null; profile_url: string | null; department_id: number; branch_id: number | null;
  position: { _uuid: number; position_name: string } | null;
  amounts: Record<string, WelfareNow>;
};

/** ລາຍການທີ່ຄົນນີ້ໄດ້ຢູ່ໃນຖັນ (ກຸ່ມໄດ້ອັນດຽວ) */
const cellOf = (row: OverviewRow, column: WelfareColumn) => {
  for (const item of column.items) {
    const now = row.amounts[item._uuid];
    if (now) return { item, now };
  }
  return null;
};

const totalOf = (row: OverviewRow) => Object.values(row.amounts).reduce((n, x) => n + x.amount, 0);

/** ອາກອນ / ປກສ ຂອງລາຍການ — ຂໍ້ຄວາມ tooltip (ບໍ່ສະແດງຊ້ຳທຸກແຖວ) */
const useFlagText = () => {
  const t = useT();
  return (item: Pick<WelfareItem, 'taxable' | 'in_sso'>) =>
    `${t(item.taxable ? 'alTaxableShort' : 'alUntaxedShort')} · ${t(item.in_sso ? 'alInSsoShort' : 'alNoSsoShort')}`;
};

/**
 * ສະຫວັດດີການ (ໜ້າຕ່າງ ເງິນເດືອນ) — ລາຍຊື່ພະນັກງານ: 1 ແຖວ = 1 ຄົນ, ປ້າຍ = ລາຍການທີ່ໄດ້ຮັບຢູ່ມື້ນີ້ (ກົດ = ປ່ຽນຍອດ / ຢຸດ),
 * ລວມຕໍ່ເດືອນ, ປຸ່ມ ເພີ່ມ (ສະເພາະລາຍການທີ່ຍັງບໍ່ໄດ້). ປ້າຍລາຍການດ້ານເທິງ = ກັ່ນສະເພາະຄົນທີ່ໄດ້ຮັບລາຍການນັ້ນ.
 * ລາຍການມາຈາກເຈົ້າຂອງລະບົບ, ໃບເງິນເດືອນລວມໃຫ້ເອງທຸກເດືອນ
 */
const WelfarePage = () => {
  const t = useT();
  const company = usePayCurrency();
  const name = useWelfareName();
  const columnLabel = useColumnLabel();
  const flagText = useFlagText();
  const departments = useDepartments();
  const [data, setData] = useState<{ items: WelfareItem[]; data: OverviewRow[] } | null>(null);
  const [keyword, setKeyword] = useState('');
  const [department, setDepartment] = useState<number | null>(null);
  const branches = useBranchView();
  const [only, setOnly] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ row: OverviewRow; items: WelfareItem[]; current: ReturnType<typeof cellOf> } | null>(null);

  const load = () => getApi('/welfare/overview')
    .then((res) => {
      primeWelfareItems(res.data?.items ?? []);
      setData({ items: res.data?.items ?? [], data: res.data?.data ?? [] });
    })
    .catch((error) => Notific.error(getErrorMessage(error)));
  useEffect(() => {
    load();
  }, []);

  const columns = useMemo(() => welfareColumns(data?.items ?? []), [data]);
  const q = keyword.trim().toLowerCase();
  // ພະແນກ + ສາຂາ + ຄົ້ນຫາ (ກ່ອນກັ່ນຕາມລາຍການ — ຕົວເລກໃນປ້າຍລາຍການນັບຈາກຊຸດນີ້)
  const found = (data?.data ?? []).filter((r) => (!department || r.department_id === department) && branches.keep(r.branch_id)
    && (!q || `${r.emp_code} ${fullName(r)} ${r.position?.position_name ?? ''}`.toLowerCase().includes(q)));
  const onlyColumn = columns.find((c) => c.key === only) ?? null;
  const shown = onlyColumn ? found.filter((r) => cellOf(r, onlyColumn)) : found;

  if (!data) return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;
  const receiving = shown.filter((r) => Object.keys(r.amounts).length).length;
  // ຄົນທີ່ຮັບສະກຸນອື່ນ ລວມແຍກຕາມສະກຸນ
  const total = totalByCurrency(shown.filter((r) => totalOf(r)), totalOf, company);
  const counts = new Map(columns.map((c) => [c.key, found.filter((r) => cellOf(r, c)).length]));

  return (
    <div className="acs-page wf-page">
      <SettingToolbar
        stats={[
          { label: t('hrEmployees'), value: shown.length },
          { label: t('wfReceiving'), value: receiving, tone: 'violet' },
          { label: t('wfMonthlyTotal'), value: total, tone: 'gold' },
        ]}
        keyword={keyword}
        onKeyword={setKeyword}
        placeholder={t('search')}
      >
        {branches.filter}
        <DepartmentFilter departments={departments} value={department} onChange={setDepartment} />
      </SettingToolbar>
      {!columns.length ? (
        <div className="acc-class-empty"><i className="fa-solid fa-hand-holding-heart" /><p>{t('wfNoItems')}</p></div>
      ) : (
        <>
          <div className="acc-type-chips acc-gl-source-filter wf-filter" role="tablist" aria-label={t('wfItem')}>
            <button type="button" role="tab" aria-selected={!only} className={`acc-type-chip is-violet${!only ? ' is-active' : ''}`} onClick={() => setOnly(null)}>
              <i className="fa-solid fa-users" /> {t('all')} <em>{found.length}</em>
            </button>
            {columns.map((c) => {
              const n = counts.get(c.key) ?? 0;
              return (
                <button key={c.key} type="button" role="tab" aria-selected={only === c.key} title={flagText(c.items[0])}
                  className={`acc-type-chip is-violet${only === c.key ? ' is-active' : ''}${n ? '' : ' is-empty'}`}
                  onClick={() => setOnly(only === c.key ? null : c.key)}
                >
                  {columnLabel(c)} <em>{n}</em>
                </button>
              );
            })}
          </div>
          <p className="hr-note wf-hint"><i className="fa-solid fa-circle-info" /> {t('wfPageHint')}</p>

          {!shown.length ? (
            <div className="acc-class-empty"><i className="fa-solid fa-hand-holding-heart" /><p>{t('noData')}</p></div>
          ) : (
            <div className="wf-list">
              {shown.map((r) => {
                const cur = r.currency ?? company;
                const cells = columns.map((c) => ({ column: c, cell: cellOf(r, c) })).filter((x) => x.cell);
                const addable = columns.filter((c) => !cellOf(r, c)).flatMap((c) => c.items);
                const sum = totalOf(r);
                return (
                  <article key={r._uuid} className={`wf-row${cells.length ? '' : ' is-none'}`}>
                    <span className="hr-person wf-person">
                      <HrAvatar url={r.profile_url} name={r.first_name} size="sm" />
                      <span>
                        <b>{fullName(r)}{r.currency && !sameCurrency(r.currency, company) && <> <CurrencyChip currency={r.currency} /></>}</b>
                        <small>{[r.emp_code, r.position?.position_name, branches.nameIn(r.branch_id)].filter(Boolean).join(' · ')}</small>
                      </span>
                    </span>
                    <div className="wf-tags">
                      {cells.length ? cells.map(({ column, cell }) => (
                        <button key={column.key} type="button" className={`wf-tag${cell!.now.end_date ? ' is-ending' : ''}`} disabled={!canEdit}
                          title={`${name(cell!.item)} · ${flagText(cell!.item)}`}
                          onClick={() => setEditing({ row: r, items: column.items, current: cell })}
                        >
                          <span>{name(cell!.item)}</span>
                          <b>{payMoney(cell!.now.amount, cur)}</b>
                          {cell!.now.end_date && (
                            <small><i className="fa-solid fa-stop" /> {cell!.now.end_date.slice(8, 10)}/{cell!.now.end_date.slice(5, 7)}</small>
                          )}
                        </button>
                      )) : <span className="wf-none">{t('wfNoneShort')}</span>}
                    </div>
                    <span className="wf-total">
                      {sum ? <><b>{payMoney(sum, cur)}</b><small>/ {t('alMonth')}</small></> : <small>—</small>}
                    </span>
                    {canEdit && (
                      <button type="button" className="acc-rp-btn wf-add" disabled={!addable.length}
                        onClick={() => setEditing({ row: r, items: addable, current: null })}
                      >
                        <i className="fa-solid fa-plus" /> {t('wfAddShort')}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
      {editing && (editing.current ? (
        <WelfareModal employeeId={editing.row._uuid} employeeName={`${editing.row.emp_code} ${fullName(editing.row)}`} items={editing.items}
          current={{ item_id: editing.current.item._uuid, ...editing.current.now }} pay={editing.row}
          onClose={() => setEditing(null)} onSaved={load}
        />
      ) : (
        <WelfareAddModal employeeId={editing.row._uuid} employeeName={`${editing.row.emp_code} ${fullName(editing.row)}`} items={editing.items}
          pay={editing.row} onClose={() => setEditing(null)} onSaved={load}
        />
      ))}
    </div>
  );
};

export default WelfarePage;
