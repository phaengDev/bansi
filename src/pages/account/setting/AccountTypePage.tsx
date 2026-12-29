import { useEffect, useState } from 'react';
import CurrencyFlag from '../../../components/Elements/CurrencyFlag';
import { Loader } from 'rsuite';
import { deleteApi, getApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../../utils/localStorage';
import { useAccountClasses, useCurrency } from '../../../utils/selectOption';
import { useT } from '../../../context/LanguageContext';
import type { AccountClass } from './AccountClassForm';
import AccountTypeForm, { type AccountType } from './AccountTypeForm';
import TreasuryCategoryForm, { type ReservedCode, type TreasuryCategory } from './TreasuryCategoryForm';
import { toneOf } from './accountTone';
import { SearchBox } from './settingKit';

type StatusFilter = 'all' | 'active' | 'inactive';
type Data = { categories: TreasuryCategory[]; currencies: AccountType[]; accounts: Record<number, number>; reserved: ReservedCode[] };
/** ຟອມທີ່ເປີດຢູ່: ປະເພດ (data null = ເພີ່ມ) ຫຼື ສະກຸນເງິນຂອງປະເພດ */
type Editing =
  | { kind: 'category'; data: TreasuryCategory | null }
  | { kind: 'currency'; data: AccountType | null; category: TreasuryCategory | null };

const isActive = (r: { status: number }) => Number(r.status) === 1;

/**
 * ປະເພດບັນຊີ (ເງິນຄັງ) — 4 ຊັ້ນ: ໝວດ (101/102) → ປະເພດ ຕາມຜັງທາງການ (1022, ບໍ່ຜູກສະກຸນເງິນ) → ສະກຸນເງິນ (10221 USD,
 * 10222 THB) → ບັນຊີແທ້ (102211 BCEL USD — ໜ້າ ເງິນສົດ ແລະ ທະນາຄານ). ດຶງເທື່ອດຽວຈາກ GET /treasury-category/fetch ແລ້ວ
 * ກັ່ນຢູ່ໜ້າ: ໝວດ / ສະກຸນເງິນ / ສະຖານະ / ຄຳຄົ້ນ. ສະກຸນເງິນທີ່ບໍ່ມີປະເພດ (ຂໍ້ມູນເກົ່າ) ຂຶ້ນຢູ່ບັດ "ຍັງບໍ່ໄດ້ຈັດເຂົ້າປະເພດ" ຂອງໝວດມັນ
 */
const AccountTypePage = () => {
  const t = useT();
  const currencyOptions = useCurrency();
  const classes = useAccountClasses();
  const [data, setData] = useState<Data>({ categories: [], currencies: [], accounts: {}, reserved: [] });
  const [isLoading, setIsLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [typeId, setTypeId] = useState<number | null>(null);
  const [currencyId, setCurrencyId] = useState<number | null>(null);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const [editing, setEditing] = useState<Editing | null>(null);

  const fetchData = async () => {
    try {
      setIsLoading(true);
      const res = await getApi('/treasury-category/fetch');
      setData({
        categories: res.data?.categories ?? [], currencies: res.data?.currencies ?? [],
        accounts: res.data?.accounts ?? {}, reserved: res.data?.reserved ?? [],
      });
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const { categories, currencies, accounts } = data;
  const currencyOf = (item: AccountType) => {
    if (item.currency) return item.currency;
    const opt = currencyOptions.find((c) => c.value === Number(item.currencyId));
    return opt ? { name: opt.label, icon: opt.icon ?? undefined, laos: opt.laos ?? undefined } : null;
  };
  const leavesOf = (catId: number | null, groupId?: number) => currencies
    .filter((c) => (catId == null ? !c.categoryId && Number(c.typeId) === groupId : Number(c.categoryId) === catId))
    .sort((a, b) => String(a.treasury_code).localeCompare(String(b.treasury_code)));

  /** ບັດໜຶ່ງ = ປະເພດ + ສະກຸນເງິນຂອງມັນ; ບັດ "ຍັງບໍ່ໄດ້ຈັດ" = ສະກຸນເງິນເກົ່າທີ່ບໍ່ມີປະເພດ (ຕໍ່ໝວດ) */
  type Card = { key: string; groupId: number; category: TreasuryCategory | null; leaves: AccountType[] };
  const allCards: Card[] = [
    ...categories.map((c) => ({ key: `c${c._uuid}`, groupId: Number(c.typeId), category: c, leaves: leavesOf(c._uuid) })),
    ...[...new Set(currencies.filter((c) => !c.categoryId).map((c) => Number(c.typeId)))]
      .map((groupId) => ({ key: `u${groupId}`, groupId, category: null, leaves: leavesOf(null, groupId) })),
  ];

  // ---- ກັ່ນ: ຄຳຄົ້ນ + ສະຖານະ ເປັນພື້ນ; chip ແຕ່ລະມິຕິນັບໂດຍບໍ່ນັບຕົວກັ່ນຂອງມິຕິນັ້ນເອງ ----
  const q = keyword.trim().toLowerCase();
  const matches = (card: Card) => {
    const words = [card.category?.category_code, card.category?.category_name, card.category?.description,
      ...card.leaves.flatMap((l) => [l.treasury_code, l.treasury_name, currencyOf(l)?.name])];
    const statusOk = status === 'all' || (card.category ? isActive(card.category) : card.leaves.some(isActive)) === (status === 'active');
    return statusOk && (!q || words.join(' ').toLowerCase().includes(q));
  };
  const hasCurrency = (card: Card, id: number | null) => id == null || card.leaves.some((l) => Number(l.currencyId) === id);
  const base = allCards.filter(matches);
  const byCurrency = base.filter((c) => hasCurrency(c, currencyId));
  const byClass = base.filter((c) => typeId == null || c.groupId === typeId);
  const shown = byCurrency.filter((c) => typeId == null || c.groupId === typeId);

  const classCount = (id: number) => byCurrency.filter((c) => c.groupId === id).length;
  const currencyCount = (id: number) => byClass.filter((c) => hasCurrency(c, id)).length;
  const usedCurrencyIds = new Set(currencies.map((c) => Number(c.currencyId)));
  const currencyChips = currencyOptions.filter((c) => usedCurrencyIds.has(Number(c.value)) || c.value === currencyId);

  const hasFilter = !!q || typeId != null || currencyId != null || status !== 'all';
  const clearFilters = () => {
    setKeyword('');
    setTypeId(null);
    setCurrencyId(null);
    setStatus('all');
  };

  const groupMap = new Map<number, { cls?: AccountClass; cards: Card[] }>();
  shown.forEach((card) => {
    const g = groupMap.get(card.groupId) ?? { cls: classes.find((c) => c._uuid === card.groupId) ?? card.category?.types, cards: [] };
    g.cards.push(card);
    groupMap.set(card.groupId, g);
  });
  const groups = [...groupMap.entries()]
    .map(([id, g]) => ({ id, ...g }))
    .sort((a, b) => String(a.cls?.type_code ?? '').localeCompare(String(b.cls?.type_code ?? '')));

  const removeCategory = (item: TreasuryCategory) =>
    Notific.confirm(`${t('trCatDeleteConfirm')} (${item.category_code} · ${item.category_name})`, async () => {
      try {
        await deleteApi(`/treasury-category/${btoa(String(item._uuid))}`);
        Notific.success('acsDeleted');
        setEditing(null);
        fetchData();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });

  /** ລຶບສະກຸນເງິນ — backend ປະຕິເສດ (400) ຖ້າຍັງມີບັນຊີເງິນຄັງໃຊ້ຢູ່ */
  const removeCurrency = (item: AccountType) =>
    Notific.confirm(`${t('accountTypeDeleteConfirm')} (${item.treasury_code} · ${item.treasury_name})`, async () => {
      try {
        await deleteApi(`/type-treasury/${btoa(String(item._uuid))}`);
        Notific.success('acsDeleted');
        setEditing(null);
        fetchData();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });

  const toggleGroup = (id: number) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const activeCategories = categories.filter(isActive).length;
  const totalAccounts = Object.values(accounts).reduce((n, v) => n + v, 0);
  const statusTabs: { key: StatusFilter; label: string; count: number }[] = [
    { key: 'all', label: t('all'), count: allCards.length },
    { key: 'active', label: t('active'), count: activeCategories },
    { key: 'inactive', label: t('inactive'), count: categories.length - activeCategories },
  ];

  const renderCard = (card: Card, tone: string) => {
    const cat = card.category;
    const active = cat ? isActive(cat) : true;
    return (
      <article key={card.key} className={`acc-type-card acc-trc-card${active ? '' : ' is-off'}${cat ? '' : ' is-loose'}`}>
        <div className="acc-type-card-top">
          <span className="acc-type-card-code">{cat?.category_code ?? '—'}</span>
          {cat && (
            <span className={`acc-class-status${active ? ' is-active' : ''}`}>
              <i className="fa-solid fa-circle" /> {active ? t('active') : t('inactive')}
            </span>
          )}
          {cat && (
            <>
              <button type="button" className="acc-type-card-edit" disabled={!canEdit} aria-label={t('edit')} title={t('edit')}
                onClick={() => setEditing({ kind: 'category', data: cat })}
              >
                <i className="fa-solid fa-pen" />
              </button>
              <button type="button" className="acc-type-card-edit is-danger" disabled={!canDelete} aria-label={t('delete')} title={t('delete')}
                onClick={() => removeCategory(cat)}
              >
                <i className="fa-solid fa-trash" />
              </button>
            </>
          )}
        </div>
        <h4 title={cat?.category_name}>{cat?.category_name ?? t('trCatLoose')}</h4>
        <p className="acc-type-card-desc" title={cat?.description ?? ''}>{cat ? cat.description || '—' : t('trCatLooseHint')}</p>

        <ul className="acc-trc-list">
          {card.leaves.map((leaf) => {
            const cur = currencyOf(leaf);
            const count = accounts[leaf._uuid] ?? 0;
            return (
              <li key={leaf._uuid} className={isActive(leaf) ? '' : 'is-off'}>
                <span className={`acc-trc-code acc-tone ${tone}`}>{leaf.treasury_code}</span>
                <span className="acc-trc-cur">
                  <b>{cur ? <><CurrencyFlag icon={cur.icon} currency={cur.name} /> {cur.name}</> : t('notSpecified')}</b>
                  <small title={leaf.treasury_name}>{leaf.treasury_name}</small>
                </span>
                <span className={`acc-trc-count${count ? '' : ' is-zero'}`}>{t('trCurAccounts').replace('{n}', String(count))}</span>
                <button type="button" className="acc-trc-btn" disabled={!canEdit} aria-label={t('edit')} title={t('edit')}
                  onClick={() => setEditing({ kind: 'currency', data: leaf, category: cat })}
                >
                  <i className="fa-solid fa-pen" />
                </button>
                <button type="button" className="acc-trc-btn is-danger" disabled={!canDelete || count > 0} aria-label={t('delete')}
                  title={count > 0 ? t('trCurInUse') : t('delete')} onClick={() => removeCurrency(leaf)}
                >
                  <i className="fa-solid fa-trash" />
                </button>
              </li>
            );
          })}
          {!card.leaves.length && <li className="acc-trc-none"><i className="fa-solid fa-circle-info" /> {t('trCatNoCurrency')}</li>}
        </ul>

        {cat && (
          <button type="button" className="acc-trc-add" disabled={!canCreate} onClick={() => setEditing({ kind: 'currency', data: null, category: cat })}>
            <i className="fa-solid fa-plus" /> {t('trCurAdd')}
          </button>
        )}
      </article>
    );
  };

  const editingCategory = editing?.kind === 'currency' ? editing.category : null;

  return (
    <div className="acc-type">
      <div className="acc-type-head">
        <div className="acc-type-kpis">
          <div className="acc-type-kpi">
            <i className="fa-solid fa-folder-tree" />
            <span><small>{t('trCatPlural')}</small><b>{categories.length}</b></span>
          </div>
          <div className="acc-type-kpi is-green">
            <i className="fa-solid fa-coins" />
            <span><small>{t('trCurPlural')}</small><b>{currencies.length}</b></span>
          </div>
          <div className="acc-type-kpi is-violet">
            <i className="fa-solid fa-building-columns" />
            <span><small>{t('trAccountsPlural')}</small><b>{totalAccounts}</b></span>
          </div>
        </div>
        <button type="button" className="acc-class-add" disabled={!canCreate} onClick={() => setEditing({ kind: 'category', data: null })}>
          <i className="fa-solid fa-plus" /> {t('trCatAdd')}
        </button>
      </div>

      <div className="acc-type-filters">
        <div className="acc-type-filter-top">
          <SearchBox value={keyword} onChange={setKeyword} placeholder={t('accountTypeSearch')} grow />
          <div className="acc-type-segment" role="tablist">
            {statusTabs.map((s) => (
              <button key={s.key} type="button" role="tab" aria-selected={status === s.key}
                className={status === s.key ? 'is-active' : ''} onClick={() => setStatus(s.key)}
              >
                {s.label} <em>{s.count}</em>
              </button>
            ))}
          </div>
          {hasFilter && (
            <button type="button" className="acc-type-clear" onClick={clearFilters}>
              <i className="fa-solid fa-filter-circle-xmark" /> {t('accountTypeClearFilter')}
            </button>
          )}
        </div>

        <div className="acc-type-filter-row">
          <span className="acc-type-filter-label"><i className="fa-solid fa-sitemap" /> {t('accountSetAccountClass')}</span>
          <div className="acc-type-chips">
            <button type="button" className={`acc-type-chip${typeId == null ? ' is-active' : ''}`} onClick={() => setTypeId(null)}>
              {t('all')} <em>{byCurrency.length}</em>
            </button>
            {classes.map((c) => (
              <button key={c._uuid} type="button"
                className={`acc-type-chip acc-tone ${toneOf(c.type_code)}${typeId === c._uuid ? ' is-active' : ''}${classCount(c._uuid) ? '' : ' is-empty'}`}
                onClick={() => setTypeId(typeId === c._uuid ? null : c._uuid)} title={`${c.type_code} · ${c.type_name}`}
              >
                <i className="acc-type-dot" /> <b>{c.type_code}</b> {c.type_name} <em>{classCount(c._uuid)}</em>
              </button>
            ))}
          </div>
        </div>

        <div className="acc-type-filter-row">
          <span className="acc-type-filter-label"><i className="fa-solid fa-coins" /> {t('accountTypeCurrency')}</span>
          <div className="acc-type-chips">
            <button type="button" className={`acc-type-chip${currencyId == null ? ' is-active' : ''}`} onClick={() => setCurrencyId(null)}>
              {t('all')} <em>{byClass.length}</em>
            </button>
            {currencyChips.map((c) => {
              const id = Number(c.value);
              return (
                <button key={id} type="button"
                  className={`acc-type-chip${currencyId === id ? ' is-active' : ''}${currencyCount(id) ? '' : ' is-empty'}`}
                  onClick={() => setCurrencyId(currencyId === id ? null : id)}
                >
                  <CurrencyFlag icon={c.icon} currency={c.label} /> {c.label} <em>{currencyCount(id)}</em>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {isLoading && !allCards.length ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : groups.length ? (
        groups.map(({ id, cls, cards }) => {
          const open = !collapsed.has(id);
          const tone = toneOf(cls?.type_code ?? '');
          return (
            <section key={id} className={`acc-type-group acc-tone ${tone}`}>
              <button type="button" className="acc-type-group-head" aria-expanded={open} onClick={() => toggleGroup(id)}>
                <span className="acc-type-group-code">{cls?.type_code ?? '—'}</span>
                <span className="acc-type-group-name">{cls?.type_name ?? t('notSpecified')}</span>
                <span className="acc-type-group-count">{cards.length}</span>
                <i className={`fa-solid fa-chevron-${open ? 'up' : 'down'} ms-auto`} />
              </button>
              {open && <div className="acc-type-grid acc-trc-grid">{cards.map((card) => renderCard(card, tone))}</div>}
            </section>
          );
        })
      ) : (
        <div className="acc-class-empty">
          <i className={`fa-solid ${hasFilter ? 'fa-filter-circle-xmark' : 'fa-folder-tree'}`} />
          <p>{hasFilter ? t('accountTypeNoMatch') : t('noData')}</p>
          {hasFilter && <button type="button" className="acc-type-clear mt-2" onClick={clearFilters}>{t('accountTypeClearFilter')}</button>}
        </div>
      )}

      {editing?.kind === 'category' && (
        <TreasuryCategoryForm
          data={editing.data}
          classes={classes}
          usedCodes={categories.map((c) => String(c.category_code))}
          reserved={data.reserved}
          onClose={() => setEditing(null)}
          onSaved={fetchData}
          onDelete={editing.data ? () => removeCategory(editing.data!) : undefined}
        />
      )}
      {editing?.kind === 'currency' && (
        <AccountTypeForm
          data={editing.data}
          category={editingCategory}
          usedCodes={currencies.map((c) => String(c.treasury_code))}
          takenCurrencies={editingCategory
            ? leavesOf(editingCategory._uuid).filter((l) => l._uuid !== editing.data?._uuid).map((l) => Number(l.currencyId))
            : []}
          accountCount={editing.data ? accounts[editing.data._uuid] ?? 0 : 0}
          onClose={() => setEditing(null)}
          onSaved={fetchData}
          onDelete={editing.data && !(accounts[editing.data._uuid] ?? 0) ? () => removeCurrency(editing.data!) : undefined}
        />
      )}
    </div>
  );
};

export default AccountTypePage;
