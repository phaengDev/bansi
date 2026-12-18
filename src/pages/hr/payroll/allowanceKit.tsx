import { useEffect, useRef, useState } from 'react';
import { DatePicker, Form, NumberInput } from 'rsuite';
import type { FormInstance } from 'rsuite';
import moment from 'moment';
import { deleteApi, getApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { useT } from '../../../context/LanguageContext';
import { PickerField, SettingModal } from '../../account/setting/settingKit';
import { runSave, toApiDate } from '../../account/setting/settingApi';
import { payCurrencyAt, payMoney, usePayMoney, type PayCurrency, type PayCurrencyInfo } from './payrollApi';
import { PayCurrencyNote } from './payCurrencyKit';

/**
 * ເງິນອຸດໜູນ — api-bansi /allowance/* (ສະເພາະຜູ້ມີສິດເມນູເງິນເດືອນ). ປະເພດ: ລາຍເດືອນ / ຕໍ່ມື້ທີ່ມາວຽກ, ຄິດອາກອນ, ນັບ ປກສ;
 * ຈຳນວນຕາມຕຳແໜ່ງ (ເລື່ອນຕຳແໜ່ງ = ປ່ຽນເອງ) ແລະ ລາຍຄົນ (ມີວັນເລີ່ມມີຜົນ — ທັບຂອງຕຳແໜ່ງ)
 */
export const ALLOWANCE_MONTHLY = 1;
export const ALLOWANCE_PER_DAY = 2;

export type AllowanceType = {
  _uuid: number;
  name: string;
  basis: number;
  taxable: number;
  in_sso: number;
  sort: number;
  status: number;
  positions: { position_id: number; amount: number }[];
  used: number;
};

/** ເງິນອຸດໜູນທີ່ໃຊ້ຢູ່ມື້ນີ້ — source: position ຕາມຕຳແໜ່ງ, personal ລາຍຄົນ */
export type CurrentAllowance = { type_id: number; name: string; basis: number; amount: number; source: 'position' | 'personal' };
/** currency = ສະກຸນຂອງແຖວ (ສະກຸນເງິນເດືອນຂອງຄົນໃນວັນເລີ່ມ) */
export type AllowanceRow = {
  _uuid: number; type_id: number; name: string; basis: number; amount: number; start_date: string; end_date: string | null; note: string | null;
  currency?: PayCurrency;
};

const day = (value: string | null) => (value ? moment(value).format('DD/MM/YYYY') : '');

/** "ລາຍເດືອນ" / "ຕໍ່ມື້" */
export const BasisChip = ({ basis }: { basis: number }) => {
  const t = useT();
  return <span className={`al-basis${basis === ALLOWANCE_PER_DAY ? ' is-day' : ''}`}>{t(basis === ALLOWANCE_PER_DAY ? 'alPerDay' : 'alMonthly')}</span>;
};

/** ຈຳນວນ + ຫົວໜ່ວຍ (₭ / ເດືອນ ຫຼື ₭ / ມື້) — money ຈາກ usePayMoney (ສະກຸນເງິນເດືອນ) */
export const amountText = (amount: number, basis: number, t: (k: string) => string, money: (value: number) => string) =>
  `${money(amount)} / ${t(basis === ALLOWANCE_PER_DAY ? 'shDay' : 'alMonth')}`;

/** ປະເພດທີ່ເປີດໃຊ້ (ໂຫຼດຄັ້ງດຽວຕໍ່ການເປີດ) */
export const useAllowanceTypes = () => {
  const [types, setTypes] = useState<AllowanceType[]>([]);
  useEffect(() => {
    let alive = true;
    getApi('/allowance/type/fetch').then((res) => alive && setTypes(res.data?.data ?? [])).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return types;
};

/**
 * ຕັ້ງ / ປ່ຽນ ເງິນອຸດໜູນລາຍຄົນ (POST /allowance/employee/:id) — ປະເພດ, ຈຳນວນ (0 = ບໍ່ໄດ້ຮັບ ເຖິງຕຳແໜ່ງມີ), ວັນເລີ່ມມີຜົນ.
 * ແຖວເກົ່າຂອງປະເພດນັ້ນຖືກປິດໃນມື້ກ່ອນວັນເລີ່ມ (ເດືອນທີ່ປ່ຽນແບ່ງຕາມມື້). pay = ສະກຸນເງິນເດືອນຂອງຄົນ (ຈຳນວນເປັນສະກຸນຂອງວັນເລີ່ມ)
 */
export const AllowanceModal = ({ employeeId, employeeName, types, typeId, amount, pay, onClose, onSaved }: {
  employeeId: number;
  employeeName: string;
  types: AllowanceType[];
  typeId?: number | null;
  amount?: number | null;
  pay?: PayCurrencyInfo | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const formRef = useRef<FormInstance>(null);
  const [saving, setSaving] = useState(false);
  const [inputs, setInputs] = useState<any>({
    type_id: typeId ?? null,
    amount: amount ?? 0,
    start_date: moment().startOf('month').toDate(),
    note: '',
  });
  const model = createModel<any>({ type_id: requiredField(t('selectRequired'), 'number') });
  const type = types.find((x) => x._uuid === inputs.type_id);
  const fx = usePayMoney(payCurrencyAt(pay, toApiDate(inputs.start_date)));
  const submit = async () => {
    if (!formRef.current?.check()) return;
    // ສະກຸນອື່ນເກັບເຊັນ (2 ຕຳແໜ່ງ), ກີບເຕັມ
    const value = Math.max(0, Number(inputs.amount) || 0);
    const rounded = fx.cur.decimals ? Math.round(value * 100) / 100 : Math.round(value);
    const ok = await runSave(() => postApi(`/allowance/employee/${btoa(String(employeeId))}`, {
      type_id: inputs.type_id, amount: rounded, start_date: toApiDate(inputs.start_date), note: inputs.note,
    }), setSaving);
    if (ok) {
      onSaved();
      onClose();
    }
  };
  return (
    <SettingModal title={t('alSetPersonal')} hint={employeeName} icon="fa-coins" saving={saving} onClose={onClose} onSubmit={submit}>
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <div className="acc-book-grid">
          <div className="is-wide">
            <PickerField name="type_id" label={t('alType')} data={types.filter((x) => x.status === 1).map((x) => ({ value: x._uuid, label: x.name }))}
              placeholder={t('select')} cleanable={false} disabled={!!typeId}
            />
          </div>
          <InputField name="amount" label={type?.basis === ALLOWANCE_PER_DAY ? t('alAmountPerDay') : t('alAmountPerMonth')} accepter={NumberInput}
            formatter={fx.formatter} controls={false} prefix={fx.symbol} suffix={fx.cur.code} required={false}
          />
          <InputField name="start_date" label={t('alStartDate')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block cleanable={false} />
          <div className="is-wide">
            <InputField name="note" label={t('attNote')} required={false} />
          </div>
          <p className="is-wide hr-note"><i className="fa-solid fa-circle-info" /> {t('alPersonalHint')}</p>
          <PayCurrencyNote info={pay} className="is-wide hr-note is-warn" />
        </div>
      </Form>
    </SettingModal>
  );
};

/**
 * ເງິນອຸດໜູນຂອງພະນັກງານ (ລາຍລະອຽດພະນັກງານ — ສະເພາະຜູ້ມີສິດເງິນເດືອນ): ທີ່ໃຊ້ຢູ່ມື້ນີ້ (ຕາມຕຳແໜ່ງ / ລາຍຄົນ)
 * + ປະຫວັດລາຍຄົນ (ຢຸດ / ລຶບ ອັນທີ່ຍັງບໍ່ເຂົ້າເງິນເດືອນທີ່ຈ່າຍແລ້ວ)
 */
export const AllowanceSection = ({ employeeId, employeeName }: { employeeId: number; employeeName: string }) => {
  const t = useT();
  const types = useAllowanceTypes();
  // current = ສະກຸນປັດຈຸບັນ (api ກັ່ນແລ້ວ); history ມີສະກຸນຂອງແຕ່ລະແຖວ
  const [data, setData] = useState<{ current: CurrentAllowance[]; history: AllowanceRow[] } & PayCurrencyInfo | null>(null);
  const fx = usePayMoney(data?.currency);
  const [editing, setEditing] = useState<{ typeId: number | null; amount: number | null } | null>(null);
  const load = () => getApi(`/allowance/employee/${btoa(String(employeeId))}`).then((res) => setData(res.data)).catch(() => setData(null));
  useEffect(() => {
    load();
  }, [employeeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const end = (row: AllowanceRow) => Notific.confirm(`${t('alEndConfirm')} ${row.name}`, async () => {
    try {
      await putApi(`/allowance/employee/end/${btoa(String(row._uuid))}`, { end_date: moment().endOf('month').format('YYYY-MM-DD') });
      Notific.success('saveSuccessDone');
      load();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });
  const remove = (row: AllowanceRow) => Notific.confirm(`${t('alDeleteConfirm')} ${row.name}`, async () => {
    try {
      await deleteApi(`/allowance/employee/row/${btoa(String(row._uuid))}`);
      Notific.success('acsDeleted');
      load();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });

  if (!data) return null;
  const total = data.current.filter((c) => c.basis === ALLOWANCE_MONTHLY).reduce((n, c) => n + c.amount, 0);
  return (
    <section className="hr-profile-block al-section">
      <header>
        <h6><i className="fa-solid fa-coins" /> {t('alTitle')}</h6>
        {canEdit && (
          <button type="button" className="acc-rp-btn" onClick={() => setEditing({ typeId: null, amount: null })}>
            <i className="fa-solid fa-plus" /> {t('alSetPersonal')}
          </button>
        )}
      </header>
      <PayCurrencyNote info={data} className="hr-note" />
      {!data.current.length ? (
        <p className="al-empty">{t('alNone')}</p>
      ) : (
        <ul className="al-current">
          {data.current.map((c) => (
            <li key={c.type_id}>
              <span>
                <b>{c.name}</b>
                <small>
                  <BasisChip basis={c.basis} /> {t(c.source === 'personal' ? 'alFromPersonal' : 'alFromPosition')}
                </small>
              </span>
              <em>{amountText(c.amount, c.basis, t, fx.money)}</em>
              {canEdit && (
                <button type="button" className="acc-gl-act" title={t('edit')} onClick={() => setEditing({ typeId: c.type_id, amount: c.amount })}>
                  <i className="fa-solid fa-pen" />
                </button>
              )}
            </li>
          ))}
          {total > 0 && <li className="al-total"><span>{t('alMonthlyTotal')}</span><em>{fx.money(total)}</em></li>}
        </ul>
      )}
      {!!data.history.length && (
        <details className="al-history">
          <summary>{t('alHistory')} ({data.history.length})</summary>
          <ul>
            {data.history.map((row) => (
              <li key={row._uuid} className={row.end_date && row.end_date < moment().format('YYYY-MM-DD') ? 'is-ended' : ''}>
                <span>{row.name} · {amountText(row.amount, row.basis, t, (v) => payMoney(v, row.currency ?? fx.cur))}</span>
                <small>{day(row.start_date)} – {row.end_date ? day(row.end_date) : t('alOngoing')}{row.note ? ` · ${row.note}` : ''}</small>
                {canEdit && !row.end_date && (
                  <button type="button" className="acc-gl-act" title={t('alEnd')} onClick={() => end(row)}><i className="fa-solid fa-stop" /></button>
                )}
                {canEdit && (
                  <button type="button" className="acc-gl-act is-danger" title={t('delete')} onClick={() => remove(row)}><i className="fa-solid fa-trash" /></button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {editing && (
        <AllowanceModal employeeId={employeeId} employeeName={employeeName} types={types} typeId={editing.typeId} amount={editing.amount} pay={data}
          onClose={() => setEditing(null)} onSaved={load}
        />
      )}
    </section>
  );
};
