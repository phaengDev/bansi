import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { AutoComplete, Form, Input, Loader } from 'rsuite';
import { deleteApi, getApi, postApi } from '../../../utils/configApi';
import DecimalInput from '../../../utils/DecimalInput';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../../utils/localStorage';
import { InputField } from '../../../utils/inputFields';
import { useT } from '../../../context/LanguageContext';
import { useDepartments } from '../../../utils/selectOption';
import { CardAction, DepartmentFilter, ListState, MetaChip, SettingCard, SettingModal, SettingToolbar, SwitchRow } from '../../account/setting/settingKit';
import { runSave, saveSetting, useStatusToggle } from '../../account/setting/settingApi';
import { HrAvatar } from '../hrKit';
import { fullName, useHrList } from '../hrApi';
import { useBranchView } from '../branch/branchKit';
import { MonthStepper } from '../attendance/attendanceKit';
import { DRAFT, KIP, cycleText, isCalendarCycle, payFormatter, payMoney, totalByCurrency, usePayCurrency } from './payrollApi';
import { CurrencyChip, sameCurrency } from './payCurrencyKit';
import { ExtraItemModal, ExtraPersonModal, ExtraTag, itemGroups, primeExtraItems, type ExtraItem, type ExtraMonth, type ExtraPerson } from './extraPayKit';

type ItemRow = { key: number; name: string; price: number | null };
let rowKey = 0;
const blankRow = (): ItemRow => ({ key: ++rowKey, name: '', price: null });

/** ເພີ່ມຫຼາຍລາຍການໃຕ້ຫົວຂໍ້ດຽວເທື່ອດຽວ / ແກ້ 1 ລາຍການ: ຫົວຂໍ້, ຊື່, ລາຄາຕໍ່ 1 (ບໍ່ບັງຄັບ), ຄິດອາກອນ, ນັບ ປກສ */
const ItemForm = ({ data, group, groups, onClose, onSaved }: {
  data: ExtraItem | null;
  /** ຫົວຂໍ້ທີ່ກົດ ເພີ່ມ ມາ */
  group?: string;
  groups: string[];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [inputs, setInputs] = useState<any>({ grp: data?.grp ?? group ?? '' });
  const [rows, setRows] = useState<ItemRow[]>(() => (data ? [{ key: 0, name: data.name, price: data.price }] : [blankRow(), blankRow(), blankRow()]));
  const [taxable, setTaxable] = useState(data ? data.taxable === 1 : true);
  const [inSso, setInSso] = useState(data ? data.in_sso === 1 : true);
  const patch = (key: number, value: Partial<ItemRow>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...value } : r)));
  const items = rows.map((r) => ({ name: r.name.trim(), price: r.price || null })).filter((r) => r.name || r.price);
  const noName = (r: ItemRow, index: number) => tried && !r.name.trim() && (!!r.price || (!items.length && index === 0));

  const submit = async () => {
    setTried(true);
    if (!items.length || items.some((r) => !r.name)) return;
    const shared = { grp: String(inputs.grp ?? '').trim(), taxable: taxable ? 1 : 0, in_sso: inSso ? 1 : 0 };
    const save = () => (data ? saveSetting('/extra-pay/item', data._uuid, { ...items[0], ...shared }) : postApi('/extra-pay/item/create', { items, ...shared }));
    if (await runSave(save, setSaving)) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t(data ? 'xpItemEdit' : 'xpItemAdd')} hint={t('xpItemFormHint')} icon="fa-sack-dollar" saving={saving} onClose={onClose} onSubmit={submit}
      keyboard={false} submit={!data && items.length > 1 ? { label: `${t('save')} (${items.length})` } : undefined}
    >
      <Form fluid formValue={inputs} onChange={setInputs}>
        <div className="acc-book-grid">
          <div className="is-wide">
            <InputField name="grp" required={false} label="xpGroup" accepter={AutoComplete} data={groups.map((x) => ({ label: x, value: x }))} placeholder={t('xpGroupPlaceholder')}
              icon={<i className="fa-solid fa-layer-group" />}
            />
          </div>
          <div className="is-wide xp-rows" role="group" aria-label={t('xpItems')}>
            <div className="xp-row is-head" aria-hidden><span>{t('xpItemName')} <em>*</em></span><span>{t('xpUsualPrice')}</span></div>
            {rows.map((r, index) => (
              <div key={r.key} className={`xp-row${noName(r, index) ? ' is-error' : ''}`}>
                <Input value={r.name} onChange={(name) => patch(r.key, { name })} maxLength={100} placeholder={t('xpItemNamePlaceholder')} aria-label={t('xpItemName')} />
                <DecimalInput value={r.price} formatter={payFormatter(KIP)} prefix={KIP.symbol} placeholder={t('xpNoPrice')} aria-label={t('xpUsualPrice')}
                  onChange={(price) => patch(r.key, { price })}
                />
                {!data && rows.length > 1 && (
                  <button type="button" className="att-holiday-remove" title={t('delete')} aria-label={t('delete')} onClick={() => setRows((list) => list.filter((x) => x.key !== r.key))}>
                    <i className="fa-solid fa-trash-can" />
                  </button>
                )}
                {noName(r, index) && <small className="wf-pick-error"><i className="fa-solid fa-circle-exclamation" /> {t('xpNameRequired')}</small>}
              </div>
            ))}
            {!data && (
              <button type="button" className="att-holiday-add" onClick={() => setRows((list) => [...list, blankRow()])}>
                <i className="fa-solid fa-plus" /> {t('xpAddRow')}
              </button>
            )}
            <p className="hr-note"><i className="fa-solid fa-circle-info" /> {t('xpPriceHint')}</p>
          </div>
          <SwitchRow checked={taxable} onChange={setTaxable} className={`hr-qr-require${taxable ? ' is-on' : ''}`} label={t('alTaxable')}>
            <span><b>{t('alTaxable')}</b><small>{t(taxable ? 'alTaxableOn' : 'alTaxableOff')}</small></span>
          </SwitchRow>
          <SwitchRow checked={inSso} onChange={setInSso} className={`hr-qr-require${inSso ? ' is-on' : ''}`} label={t('alInSso')}>
            <span><b>{t('alInSso')}</b><small>{t(inSso ? 'alInSsoOn' : 'alInSsoOff')}</small></span>
          </SwitchRow>
        </div>
      </Form>
    </SettingModal>
  );
};

/** ແຖບ "ລາຍການ" — ລາຍການຂອງບໍລິສັດນີ້ (ປິດ = ບໍ່ໃຫ້ເລືອກອີກ, ຍອດເກົ່າຍັງຢູ່) */
const ItemsTab = () => {
  const t = useT();
  const { rows, loading, reload } = useHrList<ExtraItem>('/extra-pay/item/fetch');
  const statusToggle = useStatusToggle('/extra-pay/item', reload);
  const [form, setForm] = useState<{ item: ExtraItem | null; group?: string } | null>(null);
  const groups = itemGroups(rows);
  useEffect(() => {
    if (!loading) primeExtraItems(rows);
  }, [rows, loading]);
  const remove = (row: ExtraItem) => Notific.confirm(`${t('xpItemDeleteConfirm')} ${row.name}`, async () => {
    try {
      await deleteApi(`/extra-pay/item/${btoa(String(row._uuid))}`);
      Notific.success('acsDeleted');
      reload();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });
  return (
    <>
      <SettingToolbar stats={[{ label: t('xpItems'), value: rows.filter((r) => r.status === 1).length }]} addLabel={t('xpItemAdd')} onAdd={() => setForm({ item: null })} canAdd={canCreate} />
      {!loading && !rows.length ? (
        <div className="acc-class-empty"><i className="fa-solid fa-sack-dollar" /><p>{t('xpNoItems')}</p></div>
      ) : (
        <ListState loading={loading && !rows.length} empty={false} icon="fa-sack-dollar">
          {groups.map(({ grp, items: list }) => (
            <section key={grp} className="xp-items">
              {(!!grp || groups.length > 1) && (
                <header>
                  <h4>{grp || t('xpNoGroup')}</h4>
                  {canCreate && !!grp && (
                    <button type="button" onClick={() => setForm({ item: null, group: grp })}><i className="fa-solid fa-plus" /> {t('xpItemAdd')}</button>
                  )}
                </header>
              )}
              <div className="acs-grid">
                {list.map((r) => (
                  <SettingCard key={r._uuid} tone="is-gold" badge={<i className="fa-solid fa-sack-dollar" />} title={r.name}
                    meta={
                      <>
                        {!!r.price && <MetaChip icon="fa-tag" tone="violet">{payMoney(r.price, KIP)}</MetaChip>}
                        <MetaChip icon="fa-receipt" tone={r.taxable ? undefined : 'green'}>{t(r.taxable ? 'alTaxableShort' : 'alUntaxedShort')}</MetaChip>
                        <MetaChip icon="fa-shield-heart" tone={r.in_sso ? undefined : 'green'}>{t(r.in_sso ? 'alInSsoShort' : 'alNoSsoShort')}</MetaChip>
                      </>
                    }
                    active={r.status === 1} onToggle={(on) => statusToggle.toggle(r._uuid, on)} toggling={statusToggle.busyId === r._uuid}
                    canEdit={canEdit} onEdit={() => setForm({ item: r })}
                    actions={!r.used && <CardAction text icon="fa-trash" label={t('delete')} tone="danger" disabled={!canDelete} onClick={() => remove(r)} />}
                  />
                ))}
              </div>
            </section>
          ))}
        </ListState>
      )}
      {form && (
        <ItemForm data={form.item} group={form.group} groups={groups.map((g) => g.grp).filter(Boolean)} onClose={() => setForm(null)} onSaved={reload} />
      )}
    </>
  );
};

/** ແຖບ "ປ້ອນປະຈຳເດືອນ" — 1 ແຖວ = 1 ຄົນ, ປ້າຍ = ລາຍການທີ່ໄດ້ໃນເດືອນ; ເລືອກລາຍການດ້ານເທິງ = ປ້ອນລາຍການນັ້ນໃຫ້ຫຼາຍຄົນ */
const MonthTab = ({ onItems }: { onItems: () => void }) => {
  const t = useT();
  const company = usePayCurrency();
  const departments = useDepartments();
  const branches = useBranchView();
  const [period, setPeriod] = useState<string | null>(null);
  const [data, setData] = useState<ExtraMonth | null>(null);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [department, setDepartment] = useState<number | null>(null);
  const [only, setOnly] = useState<number | null>(null);
  const [person, setPerson] = useState<ExtraPerson | null>(null);
  const [itemOpen, setItemOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getApi(`/extra-pay/month${period ? `?period=${period}` : ''}`);
      setData(res.data);
      primeExtraItems(res.data?.items ?? []);
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [period]);
  useEffect(() => {
    load();
  }, [load]);

  const items = useMemo(() => data?.items ?? [], [data]);
  const q = keyword.trim().toLowerCase();
  const found = (data?.data ?? []).filter((r) => (!department || r.department_id === department) && branches.keep(r.branch_id)
    && (!q || `${r.emp_code} ${fullName(r)} ${r.position?.position_name ?? ''}`.toLowerCase().includes(q)));
  const nameOf = useMemo(() => new Map(items.map((x) => [x._uuid, x.name])), [items]);
  // ລາຍການທີ່ເປີດຢູ່ + ລາຍການປິດທີ່ເດືອນນີ້ມີຍອດ
  const chips = items.filter((x) => x.status === 1 || (data?.data ?? []).some((r) => r.entries.some((e) => e.item_id === x._uuid)));
  const onlyItem = chips.find((x) => x._uuid === only) ?? null;
  const shown = onlyItem ? found.filter((r) => r.entries.some((e) => e.item_id === onlyItem._uuid)) : found;
  const sumOf = (r: ExtraPerson) => r.entries.filter((e) => e.paid && (!onlyItem || e.item_id === onlyItem._uuid)).reduce((n, e) => n + e.amount, 0);
  const lineOf = (r: ExtraPerson) => [r.emp_code, r.position?.position_name, branches.nameIn(r.branch_id)].filter(Boolean).join(' · ');

  if (!data) return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;
  const receiving = shown.filter((r) => sumOf(r) > 0);
  const locked = data.payrolls.some((p) => p.status !== DRAFT);
  const openPeople = found.filter((r) => r.state !== 'locked');
  const cycle = { start: data.start, end: data.end };

  return (
    <>
      <div className="xp-month">
        <MonthStepper period={data.period} current={data.current} onChange={setPeriod} />
        {!isCalendarCycle(cycle) && <small>{t('payCycle')} {cycleText(cycle)}</small>}
      </div>
      {!chips.length ? (
        <div className="acc-class-empty">
          <i className="fa-solid fa-sack-dollar" />
          <p>{t('xpNoItems')}</p>
          <button type="button" className="acc-rp-btn is-primary" onClick={onItems}><i className="fa-solid fa-plus" /> {t('xpItemAdd')}</button>
        </div>
      ) : (
        <>
          <SettingToolbar
            stats={[
              { label: t('hrEmployees'), value: shown.length },
              { label: t('wfReceiving'), value: receiving.length, tone: 'violet' },
              { label: t('xpMonthTotal'), value: totalByCurrency(receiving, sumOf, company), tone: 'gold' },
            ]}
            keyword={keyword} onKeyword={setKeyword} placeholder={t('search')}
          >
            {branches.filter}
            <DepartmentFilter departments={departments} value={department} onChange={setDepartment} />
          </SettingToolbar>
          <div className="acc-type-chips acc-gl-source-filter wf-filter" role="tablist" aria-label={t('xpItems')}>
            <button type="button" role="tab" aria-selected={!onlyItem} className={`acc-type-chip is-violet${!onlyItem ? ' is-active' : ''}`} onClick={() => setOnly(null)}>
              <i className="fa-solid fa-users" /> {t('all')} <em>{found.length}</em>
            </button>
            {itemGroups(chips).map(({ grp, items: list }) => (
              <Fragment key={grp}>
                {(!!grp || chips.some((x) => x.grp)) && <span className="xp-chip-group">{grp || t('xpNoGroup')}</span>}
                {list.map((x) => {
                  const n = found.filter((r) => r.entries.some((e) => e.item_id === x._uuid)).length;
                  const on = onlyItem?._uuid === x._uuid;
                  return (
                    <button key={x._uuid} type="button" role="tab" aria-selected={on} className={`acc-type-chip is-violet${on ? ' is-active' : ''}${n ? '' : ' is-empty'}`}
                      onClick={() => setOnly(on ? null : x._uuid)}
                    >
                      {x.name} <em>{n}</em>
                    </button>
                  );
                })}
              </Fragment>
            ))}
          </div>
          {onlyItem ? (
            <div className="xp-only">
              <span><b>{onlyItem.grp ? `${onlyItem.grp} · ${onlyItem.name}` : onlyItem.name}</b> — {t('xpOnlyHint')}</span>
              {canEdit && onlyItem.status === 1 && (
                <button type="button" className="acc-rp-btn is-primary" disabled={!openPeople.length} onClick={() => setItemOpen(true)}>
                  <i className="fa-solid fa-users-line" /> {t('xpEnterMany')}
                </button>
              )}
            </div>
          ) : (
            <p className="hr-note wf-hint"><i className="fa-solid fa-circle-info" /> {t(locked ? 'xpLockedHint' : 'xpPageHint')}</p>
          )}

          {!shown.length ? (
            <div className="acc-class-empty"><i className="fa-solid fa-sack-dollar" /><p>{t(onlyItem ? 'xpNobody' : 'noData')}</p></div>
          ) : (
            <div className={`wf-list${loading ? ' is-refreshing' : ''}`}>
              {shown.map((r) => {
                const cur = r.currency ?? company;
                const sum = totalByCurrency([r], (x) => x.entries.filter((e) => e.paid).reduce((n, e) => n + e.amount, 0), company);
                const canOpen = canEdit && r.state !== 'locked';
                return (
                  <article key={r._uuid} className={`wf-row${r.entries.length ? '' : ' is-none'}`}>
                    <span className="hr-person wf-person">
                      <HrAvatar url={r.profile_url} name={r.first_name} size="sm" />
                      <span>
                        <b>{fullName(r)}{!sameCurrency(cur, company) && <> <CurrencyChip currency={cur} /></>}</b>
                        <small>{lineOf(r)}</small>
                      </span>
                    </span>
                    <div className="wf-tags">
                      {r.entries.map((e) => (
                        <ExtraTag key={e.item_id} entry={e} name={nameOf.get(e.item_id) ?? ''} currency={cur} disabled={!canOpen} onClick={() => setPerson(r)} />
                      ))}
                      {!r.entries.length && <span className="wf-none">{t('xpNone')}</span>}
                      {r.state === 'missing' && r.entries.length > 0 && <span className="xp-missing"><i className="fa-solid fa-triangle-exclamation" /> {t('xpMissing')}</span>}
                    </div>
                    <span className="wf-total">{r.entries.some((e) => e.paid) ? <b>{sum}</b> : <small>—</small>}</span>
                    {canEdit && (canOpen ? (
                      <button type="button" className="acc-rp-btn wf-add" onClick={() => setPerson(r)}>
                        <i className={`fa-solid ${r.entries.length ? 'fa-pen' : 'fa-plus'}`} /> {t(r.entries.length ? 'edit' : 'wfAddShort')}
                      </button>
                    ) : (
                      <span className="xp-locked" title={t('xpLockedHint')}><i className="fa-solid fa-lock" /> {t('xpLocked')}</span>
                    ))}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
      {person && <ExtraPersonModal period={data.period} person={person} items={items} onClose={() => setPerson(null)} onSaved={load} />}
      {itemOpen && onlyItem && (
        <ExtraItemModal period={data.period} item={onlyItem} people={openPeople} lineOf={lineOf} onClose={() => setItemOpen(false)} onSaved={load} />
      )}
    </>
  );
};

/**
 * ລາຍໄດ້ເພີ່ມ (ໜ້າຕ່າງ ເງິນເດືອນ) — ແຖບ ປ້ອນປະຈຳເດືອນ (ໃຜໄດ້ເທົ່າໃດຂອງແຕ່ລະລາຍການ) ແລະ ລາຍການ (ບໍລິສັດຕັ້ງເອງ).
 * ບໍລິສັດທີ່ບໍ່ມີລາຍການ ບໍ່ເຫັນຫຍັງເພີ່ມໃນໃບເງິນເດືອນ
 */
const ExtraPayPage = () => {
  const t = useT();
  const [tab, setTab] = useState<'month' | 'items'>('month');
  const tabs = [
    { key: 'month', icon: 'fa-calendar-check', label: 'xpTabMonth' },
    { key: 'items', icon: 'fa-layer-group', label: 'xpItems' },
  ] as const;
  return (
    <div className="acs-page wf-page xp-page">
      <div className="acc-type-segment al-tabs" role="tablist">
        {tabs.map((x) => (
          <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} className={tab === x.key ? 'is-active' : ''} onClick={() => setTab(x.key)}>
            <i className={`fa-solid ${x.icon}`} /> {t(x.label)}
          </button>
        ))}
      </div>
      {tab === 'items' ? <ItemsTab /> : <MonthTab onItems={() => setTab('items')} />}
    </div>
  );
};

export default ExtraPayPage;
