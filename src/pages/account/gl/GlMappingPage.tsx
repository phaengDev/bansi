import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Loader, SelectPicker } from 'rsuite';
import { getApi, postApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { useLangField, useT } from '../../../context/LanguageContext';
import { ROLES, isNotReady, type ChartAccount } from './glApi';
import { GlNotReady, accountOptionLabel, useAccountOptions, useChartAccounts } from './glKit';

type Mapping = { source_type: string; source_key: string; account_id: number };
type Category = { _uuid: number; type_code: string; type_name: string; typestatus: number; status: number };
type SubCategory = { _uuid: number; category_id: number; name: string; sort: number; status: number };
type Treasury = {
  _uuid: number;
  account_code?: string | null;
  acountName: string;
  acount_number?: string;
  status: number;
  isCash: boolean;
  banks?: { abbr?: string } | null;
  treasury?: { treasury_name?: string; currency?: { name: string } } | null;
};

const keyOf = (type: string, key: string | number) => `${type}:${key}`;

/**
 * ຜູກບັນຊີ — ບອກລະບົບວ່າເອກະສານແຕ່ລະແບບລົງບັນຊີໃດ:
 * ບົດບາດຂອງລະບົບ (ອາກອນ, ທຶນຍອດຍົກມາ, ບັນຊີເລີ່ມຕົ້ນ …), ລາຍການຍ່ອຍຂອງລາຍຮັບ-ລາຍຈ່າຍ ແລະ ບັນຊີເງິນຄັງ.
 * ລາຍຮັບ-ລາຍຈ່າຍ: ຜູກທີ່ລາຍການຍ່ອຍ (ຕົວທີ່ເລືອກຕອນບັນທຶກ); ແຖວຫົວຂອງປະເພດ = ບັນຊີຂອງທັງກຸ່ມ — ລາຍການຍ່ອຍທີ່ບໍ່ເລືອກ
 * (ລວມທັງອັນທີ່ເພີ່ມໃໝ່ພາຍຫຼັງ) ໃຊ້ບັນຊີນັ້ນ, ປະເພດທີ່ບໍ່ເລືອກ ໃຊ້ບັນຊີເລີ່ມຕົ້ນ (DEFAULT_*). ບັນທຶກເທື່ອດຽວທຸກອັນທີ່ປ່ຽນ
 */
const GlMappingPage = () => {
  const t = useT();
  const lf = useLangField();
  const { rows: accounts, notReady: chartNotReady } = useChartAccounts();
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subCategories, setSubCategories] = useState<SubCategory[]>([]);
  const [treasuries, setTreasuries] = useState<Treasury[]>([]);
  const [draft, setDraft] = useState<Record<string, number | null>>({});
  const [loading, setLoading] = useState(true);
  const [notReady, setNotReady] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getApi('/gl-mapping/fetch');
      setMappings(res.data?.mappings ?? []);
      setCategories(res.data?.categories ?? []);
      setSubCategories(res.data?.sub_categories ?? []);
      setTreasuries(res.data?.treasuries ?? []);
      setDraft({});
    } catch (error) {
      if (isNotReady(error)) setNotReady(true);
      else Notific.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saved = useMemo(() => new Map(mappings.map((m) => [keyOf(m.source_type, m.source_key), Number(m.account_id)])), [mappings]);
  const valueOf = (type: string, key: string | number) => {
    const k = keyOf(type, key);
    return k in draft ? draft[k] : saved.get(k) ?? null;
  };
  const setValue = (type: string, key: string | number, value: number | null) =>
    setDraft((prev) => ({ ...prev, [keyOf(type, key)]: value }));
  const changed = Object.entries(draft).filter(([k, v]) => (saved.get(k) ?? null) !== (v ?? null));

  const accountName = (id: number | null | undefined) => {
    const a = accounts.find((x) => x._uuid === id);
    return a ? `${a.account_code} · ${lf(a, 'name')}` : '—';
  };
  const roleAccount = (role: string) => valueOf('ROLE', role);

  const inGroups = (groups: number[]) => (a: ChartAccount) => groups.includes(Number(a.account_group));
  const assetOptions = useAccountOptions(accounts, inGroups([1]));
  const incomeOptions = useAccountOptions(accounts, inGroups([4, 2, 3]));
  const expenseOptions = useAccountOptions(accounts, inGroups([5, 1]));
  const allOptions = useAccountOptions(accounts);

  const save = async () => {
    if (!changed.length) return;
    try {
      setSaving(true);
      await postApi('/gl-mapping/save', {
        items: changed.map(([k, v]) => {
          const [source_type, source_key] = k.split(':');
          return { source_type, source_key, account_id: v };
        }),
      });
      Notific.success('saveSuccessDone');
      load();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  if (notReady || chartNotReady) return <GlNotReady />;
  if (loading && !mappings.length) return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;

  // ຟັງຊັນ render (ບໍ່ແມ່ນ component ຊ້ອນ) — ບໍ່ດັ່ງນັ້ນ SelectPicker ຈະ mount ໃໝ່ທຸກເທື່ອທີ່ປ່ຽນຄ່າ
  const renderRow = ({ type, k, icon, title, sub, options, fallback, fallbackLabel, required, variant }: {
    type: string;
    k: string | number;
    icon: ReactNode;
    title: ReactNode;
    sub?: ReactNode;
    options: ReturnType<typeof useAccountOptions>;
    fallback?: number | null;
    /** ຂໍ້ຄວາມນຳໜ້າບັນຊີທີ່ໃຊ້ແທນ (ຄ່າເລີ່ມຕົ້ນ: … / ຕາມປະເພດ: …) */
    fallbackLabel?: string;
    required?: boolean;
    /** group = ແຖວຫົວຂອງປະເພດ, sub = ລາຍການຍ່ອຍພາຍໃຕ້ມັນ */
    variant?: 'group' | 'sub';
  }) => {
    const value = valueOf(type, k);
    const dirty = keyOf(type, k) in draft && (saved.get(keyOf(type, k)) ?? null) !== (value ?? null);
    return (
      <div key={keyOf(type, k)} className={`acc-gl-map-row${variant ? ` is-${variant}` : ''}${dirty ? ' is-dirty' : ''}`}>
        <span className="acc-gl-map-icon">{icon}</span>
        <span className="acc-gl-map-text">
          <b>{title}</b>
          {sub && <small>{sub}</small>}
        </span>
        <i className="fa-solid fa-arrow-right-long acc-gl-map-arrow" />
        <SelectPicker
          className="acc-gl-map-picker"
          data={options}
          value={value}
          groupBy="groupLabel"
          cleanable={!required}
          disabled={!canEdit}
          placeholder={fallback ? `${fallbackLabel ?? t('glUseDefault')}: ${accountName(fallback)}` : t('glChooseAccount')}
          renderOption={accountOptionLabel}
          renderValue={(_, item) => accountOptionLabel(_, item)}
          onChange={(v) => setValue(type, k, (v as number) ?? null)}
          popupClassName="acc-book-menu"
          block
        />
      </div>
    );
  };

  const incomeCats = categories.filter((c) => Number(c.typestatus) === 1);
  const expenseCats = categories.filter((c) => Number(c.typestatus) === 2);

  /**
   * ປະເພດໜຶ່ງ: ແຖວຫົວ (ບັນຊີຂອງທັງກຸ່ມ) + ລາຍການຍ່ອຍ. ລາຍການຍ່ອຍທີ່ປິດໃຊ້ ແລະ ບໍ່ໄດ້ຜູກ ບໍ່ສະແດງ (ບັນທຶກໃໝ່ບໍ່ໄດ້ແລ້ວ)
   */
  const renderCategory = (c: Category, options: ReturnType<typeof useAccountOptions>, defaultRole: string) => {
    const groupAccount = valueOf('FINANCE_CATEGORY', c._uuid);
    const subs = subCategories.filter((s) => Number(s.category_id) === c._uuid
      && (Number(s.status) === 1 || valueOf('FINANCE_SUBCATEGORY', s._uuid)));
    return [
      renderRow({
        type: 'FINANCE_CATEGORY', k: c._uuid, variant: 'group', icon: <b>{c.type_code}</b>, title: c.type_name,
        sub: [t('glMapGroupAccount'), subs.length ? t('glMapSubCount').replace('{n}', String(subs.length)) : t('glMapNoSubs'), Number(c.status) === 1 ? null : t('inactive')]
          .filter(Boolean).join(' · '),
        options, fallback: roleAccount(defaultRole),
      }),
      ...subs.map((s) => renderRow({
        type: 'FINANCE_SUBCATEGORY', k: s._uuid, variant: 'sub', icon: <i className="fa-solid fa-turn-up fa-rotate-90" />, title: s.name,
        sub: Number(s.status) === 1 ? undefined : t('inactive'),
        options,
        fallback: groupAccount ?? roleAccount(defaultRole),
        fallbackLabel: groupAccount ? t('glFollowCategory') : t('glUseDefault'),
      })),
    ];
  };

  return (
    <div className="acs-page acc-gl">
      <div className="acc-gl-map-bar">
        <p><i className="fa-solid fa-circle-info" /> {t('glMappingIntro')}</p>
        <button type="button" className="acc-class-add" disabled={!changed.length || saving || !canEdit} onClick={save}>
          {saving ? <Loader size="xs" /> : <i className="fa-solid fa-floppy-disk" />} {t('save')}
          {changed.length > 0 && <em>{changed.length}</em>}
        </button>
      </div>

      <section className="acc-gl-map">
        <header><i className="fa-solid fa-gears" /> {t('glMapRoles')}<small>{t('glMapRolesHint')}</small></header>
        {ROLES.map((r) => renderRow({
          type: 'ROLE', k: r.key, required: true,
          icon: <i className="fa-solid fa-key" />, title: t(r.label), sub: t(r.hint),
          options: allOptions.filter((o) => (r.groups as readonly number[]).includes(o.group)),
        }))}
      </section>

      <section className="acc-gl-map">
        <header><i className="fa-solid fa-building-columns" /> {t('glMapTreasury')}<small>{t('glMapTreasuryHint')}</small></header>
        {treasuries.map((a) => renderRow({
          type: 'TREASURY_ACCOUNT', k: a._uuid,
          icon: <i className={`fa-solid ${a.isCash ? 'fa-money-bill-wave' : 'fa-building-columns'}`} />,
          title: a.acountName,
          sub: [a.account_code, a.banks?.abbr ?? (a.isCash ? t('glCash') : null), a.acount_number, a.treasury?.currency?.name].filter(Boolean).join(' · '),
          options: assetOptions,
          fallback: roleAccount(a.isCash ? 'DEFAULT_CASH' : 'DEFAULT_BANK'),
        }))}
        {!treasuries.length && <p className="acc-gl-map-empty">{t('noData')}</p>}
      </section>

      <section className="acc-gl-map">
        <header><i className="fa-solid fa-arrow-trend-up" /> {t('glMapIncome')}<small>{t('glMapIncomeHint')}</small></header>
        {incomeCats.flatMap((c) => renderCategory(c, incomeOptions, 'DEFAULT_REVENUE'))}
        {!incomeCats.length && <p className="acc-gl-map-empty">{t('noData')}</p>}
      </section>

      <section className="acc-gl-map">
        <header><i className="fa-solid fa-arrow-trend-down" /> {t('glMapExpense')}<small>{t('glMapExpenseHint')}</small></header>
        {expenseCats.flatMap((c) => renderCategory(c, expenseOptions, 'DEFAULT_EXPENSE'))}
        {!expenseCats.length && <p className="acc-gl-map-empty">{t('noData')}</p>}
      </section>
    </div>
  );
};

export default GlMappingPage;
