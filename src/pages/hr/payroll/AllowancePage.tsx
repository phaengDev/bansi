import { useEffect, useRef, useState } from 'react';
import { Form, Loader, NumberInput } from 'rsuite';
import type { FormInstance } from 'rsuite';
import { deleteApi, getApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../../utils/localStorage';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { useT } from '../../../context/LanguageContext';
import { usePositions } from '../../../utils/selectOption';
import {
  CardAction, ChoiceTiles, FormStep, ListState, MetaChip, SearchBox, SettingCard, SettingModal, SettingToolbar, SwitchRow,
} from '../../account/setting/settingKit';
import { runSave, saveSetting, useStatusToggle } from '../../account/setting/settingApi';
import { HrAvatar } from '../hrKit';
import { fullName, useHrList } from '../hrApi';
import { useBranchView } from '../branch/branchKit';
import { payAmount, usePayMoney, type PayCurrencyInfo } from './payrollApi';
import { CurrencyChip, sameCurrency } from './payCurrencyKit';
import { ALLOWANCE_MONTHLY, ALLOWANCE_PER_DAY, AllowanceModal, BasisChip, type AllowanceType } from './allowanceKit';

/** ຟອມປະເພດ — ຊື່, ວິທີຄິດ, ອາກອນ / ປກສ, ຈຳນວນຕາມຕຳແໜ່ງ (ຫວ່າງ = ຕຳແໜ່ງນັ້ນບໍ່ໄດ້ຮັບ) */
const TypeForm = ({ data, count, onClose, onSaved }: { data: AllowanceType | null; count: number; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const fx = usePayMoney();
  const formRef = useRef<FormInstance>(null);
  const positions = usePositions();
  const [saving, setSaving] = useState(false);
  const [basis, setBasis] = useState(data?.basis ?? ALLOWANCE_MONTHLY);
  const [taxable, setTaxable] = useState(data ? data.taxable === 1 : true);
  const [inSso, setInSso] = useState(data ? data.in_sso === 1 : true);
  const [amounts, setAmounts] = useState<Record<number, number | null>>(
    () => Object.fromEntries((data?.positions ?? []).map((p) => [p.position_id, p.amount])),
  );
  const [inputs, setInputs] = useState<any>({ name: data?.name ?? '' });
  const model = createModel<any>({ name: requiredField(t('inputRequired'), 'string') });
  const set = Object.values(amounts).filter((v) => Number(v) > 0).length;

  const submit = async () => {
    if (!formRef.current?.check()) return;
    const payload = {
      name: String(inputs.name).trim(),
      basis,
      taxable: taxable ? 1 : 0,
      in_sso: inSso ? 1 : 0,
      positions: Object.entries(amounts).filter(([, v]) => Number(v) > 0).map(([id, v]) => ({ position_id: Number(id), amount: Math.round(Number(v)) })),
      ...(data ? {} : { status: 1, sort: count + 1 }),
    };
    if (await runSave(() => saveSetting('/allowance/type', data?._uuid, payload), setSaving)) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t(data ? 'alTypeEdit' : 'alTypeAdd')} hint={t('alTypeHint')} icon="fa-coins" saving={saving}
      onClose={onClose} onSubmit={submit} className="is-steps" keyboard={false} wide
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <FormStep no={1} done={!!String(inputs.name).trim()} title={t('alTypeInfo')} hint={t('alTypeInfoHint')}>
          <div className="is-wide">
            <InputField name="name" label={t('alTypeName')} placeholder={t('alTypeNamePlaceholder')} icon={<i className="fa-solid fa-coins" />} />
          </div>
          <ChoiceTiles<number>
            className="is-wide"
            label={t('alBasis')}
            value={basis}
            onChange={setBasis}
            options={[
              { value: ALLOWANCE_MONTHLY, label: t('alMonthly'), icon: 'fa-calendar', hint: t('alMonthlyHint') },
              { value: ALLOWANCE_PER_DAY, label: t('alPerDay'), icon: 'fa-calendar-day', hint: t('alPerDayHint') },
            ]}
          />
          <SwitchRow checked={taxable} onChange={setTaxable} className={`hr-qr-require${taxable ? ' is-on' : ''}`} label={t('alTaxable')}>
            <span><b>{t('alTaxable')}</b><small>{t(taxable ? 'alTaxableOn' : 'alTaxableOff')}</small></span>
          </SwitchRow>
          <SwitchRow checked={inSso} onChange={setInSso} className={`hr-qr-require${inSso ? ' is-on' : ''}`} label={t('alInSso')}>
            <span><b>{t('alInSso')}</b><small>{t(inSso ? 'alInSsoOn' : 'alInSsoOff')}</small></span>
          </SwitchRow>
        </FormStep>

        <FormStep no={2} done={set > 0} title={t('alByPosition')} hint={t('alByPositionHint')}
          note={set ? <>{set} {t('hrPositions')}</> : undefined}
        >
          <div className="is-wide al-position-grid">
            {!positions.length && <p className="al-empty">{t('hrNoPositions')}</p>}
            {positions.map((p) => (
              <label key={p._uuid} className={Number(amounts[p._uuid]) > 0 ? 'is-set' : ''}>
                <span>{p.position_name}</span>
                <NumberInput value={amounts[p._uuid] ?? ''} formatter={fx.formatter} controls={false} prefix={fx.symbol} placeholder="0"
                  onChange={(v) => setAmounts((prev) => ({ ...prev, [p._uuid]: v === '' || v === null ? null : Number(String(v).replace(/,/g, '')) }))}
                />
              </label>
            ))}
          </div>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

/** ແຖບ "ປະເພດ" — ບັດຂອງແຕ່ລະປະເພດ */
const TypesTab = ({ rows, loading, reload }: { rows: AllowanceType[]; loading: boolean; reload: () => void }) => {
  const t = useT();
  const fx = usePayMoney();
  const statusToggle = useStatusToggle('/allowance/type', reload);
  const [editing, setEditing] = useState<AllowanceType | null | undefined>(undefined);
  const positions = usePositions();
  const posName = (id: number) => positions.find((p) => p._uuid === id)?.position_name ?? '—';
  const remove = (row: AllowanceType) => Notific.confirm(`${t('alTypeDeleteConfirm')} ${row.name}`, async () => {
    try {
      await deleteApi(`/allowance/type/${btoa(String(row._uuid))}`);
      Notific.success('acsDeleted');
      reload();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });
  return (
    <>
      <SettingToolbar
        stats={[{ label: t('alTypes'), value: rows.filter((r) => r.status === 1).length }]}
        addLabel={t('alTypeAdd')}
        onAdd={() => setEditing(null)}
        canAdd={canCreate}
      />
      <ListState loading={loading} empty={!rows.length} icon="fa-coins">
        <div className="acs-grid">
          {rows.map((r) => (
            <SettingCard
              key={r._uuid}
              tone="is-gold"
              badge={<i className="fa-solid fa-coins" />}
              title={r.name}
              subtitle={r.positions.length
                ? r.positions.slice(0, 3).map((p) => `${posName(p.position_id)} ${fx.money(p.amount)}`).join(' · ') + (r.positions.length > 3 ? ' …' : '')
                : t('alPersonalOnly')}
              meta={
                <>
                  <BasisChip basis={r.basis} />
                  <MetaChip icon="fa-receipt" tone={r.taxable ? undefined : 'green'}>{t(r.taxable ? 'alTaxableShort' : 'alUntaxedShort')}</MetaChip>
                  <MetaChip icon="fa-shield-heart" tone={r.in_sso ? undefined : 'green'}>{t(r.in_sso ? 'alInSsoShort' : 'alNoSsoShort')}</MetaChip>
                  {r.used > 0 && <MetaChip icon="fa-user" tone="violet">{r.used} {t('hrPeople')}</MetaChip>}
                </>
              }
              active={r.status === 1}
              onToggle={(on) => statusToggle.toggle(r._uuid, on)}
              toggling={statusToggle.busyId === r._uuid}
              canEdit={canEdit}
              onEdit={() => setEditing(r)}
              actions={!r.used && <CardAction text icon="fa-trash" label={t('delete')} tone="danger" disabled={!canDelete} onClick={() => remove(r)} />}
            />
          ))}
        </div>
      </ListState>
      {editing !== undefined && <TypeForm data={editing} count={rows.length} onClose={() => setEditing(undefined)} onSaved={reload} />}
    </>
  );
};

/** currency / currency_change = ສະກຸນເງິນເດືອນຂອງຄົນ (ສະກຸນອື່ນ = ບໍ່ມີຈຳນວນຕາມຕຳແໜ່ງ, ລາຍຄົນເທົ່ານັ້ນ) */
type OverviewRow = PayCurrencyInfo & {
  _uuid: number; emp_code: string; first_name: string; last_name: string | null; profile_url: string | null; department_id: number; branch_id: number | null;
  position: { _uuid: number; position_name: string } | null;
  amounts: Record<string, { amount: number; source: 'position' | 'personal' }>;
};

/** ແຖບ "ລາຍຄົນ" — ຕາຕະລາງ ພະນັກງານ × ປະເພດ (ມື້ນີ້); ກົດຕາລາງ = ຕັ້ງ / ປ່ຽນ ຈຳນວນລາຍຄົນ */
const PeopleTab = ({ types }: { types: AllowanceType[] }) => {
  const t = useT();
  const fx = usePayMoney();
  const company = fx.cur;
  const [rows, setRows] = useState<OverviewRow[] | null>(null);
  const [keyword, setKeyword] = useState('');
  const branches = useBranchView();
  const [editing, setEditing] = useState<{ row: OverviewRow; type: AllowanceType } | null>(null);
  const active = types.filter((x) => x.status === 1);
  const load = () => getApi('/allowance/overview').then((res) => setRows(res.data?.data ?? [])).catch((error) => Notific.error(getErrorMessage(error)));
  useEffect(() => {
    load();
  }, []);
  const q = keyword.trim().toLowerCase();
  const inBranch = (rows ?? []).filter((r) => branches.keep(r.branch_id));
  const shown = inBranch.filter((r) => !q || `${r.emp_code} ${fullName(r)} ${r.position?.position_name ?? ''}`.toLowerCase().includes(q));
  const monthlyTotal = (r: OverviewRow) => active.filter((x) => x.basis === ALLOWANCE_MONTHLY).reduce((n, x) => n + (r.amounts[x._uuid]?.amount ?? 0), 0);

  if (!rows) return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;
  return (
    <>
      <div className="acs-toolbar">
        <div className="acs-stats"><span><b>{inBranch.length}</b> {t('hrEmployees')}</span></div>
        {branches.filter}
        <SearchBox value={keyword} onChange={setKeyword} placeholder={t('search')} />
      </div>
      {!active.length ? (
        <div className="acc-class-empty"><i className="fa-solid fa-coins" /><p>{t('alNoTypes')}</p></div>
      ) : (
        <div className="acc-gl-group">
          <div className="acc-rp-scroll">
            <table className="acc-gl-table al-grid">
              <thead>
                <tr>
                  <th>{t('hrEmployee')}</th>
                  {active.map((x) => <th key={x._uuid} className="is-num">{x.name}<small><BasisChip basis={x.basis} /></small></th>)}
                  <th className="is-num">{t('alMonthlyTotal')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r._uuid}>
                    <td>
                      <span className="hr-person">
                        <HrAvatar url={r.profile_url} name={r.first_name} size="sm" />
                        <span>
                          <b>{fullName(r)}{r.currency && !sameCurrency(r.currency, company) && <> <CurrencyChip currency={r.currency} /></>}</b>
                          <small className="acc-gl-ref">{[r.emp_code, r.position?.position_name, branches.nameIn(r.branch_id)].filter(Boolean).join(' · ')}</small>
                        </span>
                      </span>
                    </td>
                    {active.map((x) => {
                      const cell = r.amounts[x._uuid];
                      return (
                        <td key={x._uuid} className="is-num">
                          <button type="button" className={`al-cell${cell ? ` is-${cell.source}` : ''}`} disabled={!canEdit}
                            title={cell ? t(cell.source === 'personal' ? 'alFromPersonal' : 'alFromPosition') : t('alSetPersonal')}
                            onClick={() => setEditing({ row: r, type: x })}
                          >
                            {cell ? payAmount(cell.amount, r.currency ?? company) : <i className="fa-solid fa-plus" />}
                          </button>
                        </td>
                      );
                    })}
                    <td className="is-num al-total-cell">{monthlyTotal(r) ? payAmount(monthlyTotal(r), r.currency ?? company) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="sh-legend">
        <span><span className="al-cell is-position">{fx.symbol}</span> {t('alFromPosition')}</span>
        <span><span className="al-cell is-personal">{fx.symbol}</span> {t('alFromPersonal')}</span>
      </div>
      {editing && (
        <AllowanceModal employeeId={editing.row._uuid} employeeName={`${editing.row.emp_code} ${fullName(editing.row)}`} types={types}
          typeId={editing.type._uuid} amount={editing.row.amounts[editing.type._uuid]?.amount ?? null} pay={editing.row}
          onClose={() => setEditing(null)} onSaved={load}
        />
      )}
    </>
  );
};

/**
 * ເງິນອຸດໜູນ (ໜ້າຕ່າງ ເງິນເດືອນ) — ແຖບ ປະເພດ (ຕັ້ງຈຳນວນຕາມຕຳແໜ່ງ) ແລະ ລາຍຄົນ (ຕາຕະລາງທຸກຄົນ ຕັ້ງ/ປ່ຽນ ໄດ້ຈາກຕາລາງ).
 * ໃບເງິນເດືອນຄິດໃຫ້ເອງ: ລາຍເດືອນແບ່ງຕາມມື້ທີ່ເປັນພະນັກງານ, ຕໍ່ມື້ × ມື້ທີ່ມາວຽກ
 */
const AllowancePage = () => {
  const t = useT();
  const { rows, loading, reload } = useHrList<AllowanceType>('/allowance/type/fetch');
  const [tab, setTab] = useState<'types' | 'people'>('types');
  return (
    <div className="acs-page al-page">
      <div className="acc-type-segment al-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'types'} className={tab === 'types' ? 'is-active' : ''} onClick={() => setTab('types')}>
          <i className="fa-solid fa-layer-group" /> {t('alTabTypes')}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'people'} className={tab === 'people' ? 'is-active' : ''} onClick={() => setTab('people')}>
          <i className="fa-solid fa-users" /> {t('alTabPeople')}
        </button>
      </div>
      {tab === 'types' ? <TypesTab rows={rows} loading={loading} reload={reload} /> : <PeopleTab types={rows} />}
    </div>
  );
};

export default AllowancePage;
