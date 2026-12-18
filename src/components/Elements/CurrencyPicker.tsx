import { Form, NumberInput, SelectPicker, type SelectPickerProps } from 'rsuite';
import { useT } from '../../context/LanguageContext';
import { useCurrency, type CurrencyOption } from '../../utils/selectOption';
import CurrencyFlag from './CurrencyFlag';

/**
 * ຊ່ອງເລືອກສະກຸນເງິນ ອັນດຽວຂອງທັງລະບົບ — ທຸງ + ລະຫັດ + ຊື່ລາວ + ສັນຍາລັກ, ຄົ້ນຫາໄດ້ທັງລະຫັດ ແລະ ຊື່ລາວ.
 * ຂໍ້ມູນມາຈາກ useCurrency() (ໂຫຼດເທື່ອດຽວ ໃຊ້ຮ່ວມກັນ). ແກ້ຮູບແບບບ່ອນນີ້ = ປ່ຽນທຸກຟອມ:
 * ຜັງບັນຊີ, ປະເພດບັນຊີ, ບັນທຶກທົ່ວໄປ, ໃບແຈ້ງໜີ້/ໃບບິນ ລູກໜີ້-ເຈົ້າໜີ້
 */

/** ແຖວສະກຸນເງິນໃນລາຍການ ແລະ ຄ່າທີ່ເລືອກ */
export const currencyOptionLabel = (_: unknown, item?: CurrencyOption | null) => item && (
  <span className="cur-opt">
    <CurrencyFlag icon={item.icon} currency={item.label} />
    <b>{item.label}</b>
    {item.laos && <small>{item.laos}</small>}
    {item.genus && <em>{item.genus}</em>}
  </span>
);

/** ຄ່າທີ່ເລືອກໃນກ່ອງແຄບ — ທຸງ + ລະຫັດ (item ຍັງບໍ່ມີ ຕອນລາຍການສະກຸນກຳລັງໂຫຼດ) */
const currencyCodeLabel = (_: unknown, item?: CurrencyOption | null) => item && (
  <span className="cur-opt">
    <CurrencyFlag icon={item.icon} currency={item.label} />
    <b>{item.label}</b>
  </span>
);

export type CurrencyPickerProps = Omit<SelectPickerProps<number>, 'data' | 'value' | 'onChange'> & {
  value?: number | null;
  onChange?: (value: number | null, option: CurrencyOption | undefined) => void;
  /** ສະກຸນທີ່ບໍ່ໃຫ້ເລືອກ (ເຊັ່ນ ສະກຸນດຽວກັນກັບອີກຊ່ອງ) */
  exclude?: number[];
  /** ກ່ອງແຄບ (ຄຽງຊ່ອງຈຳນວນເງິນ): ຄ່າທີ່ເລືອກສະແດງແຕ່ ທຸງ + ລະຫັດ; ລາຍການຕອນເປີດຍັງເຕັມ */
  compact?: boolean;
};

export const CurrencyPicker = ({ value, onChange, exclude, placeholder, compact, ...rest }: CurrencyPickerProps) => {
  const t = useT();
  const currencies = useCurrency();
  const data = exclude?.length ? currencies.filter((c) => !exclude.includes(c.value)) : currencies;
  return (
    <SelectPicker<number>
      block
      data={data}
      value={value ?? null}
      onChange={(next) => onChange?.(next ?? null, currencies.find((c) => c.value === next))}
      loading={currencies.loading}
      placeholder={placeholder ?? t('select')}
      searchable={data.length > 5}
      searchBy={(keyword, _label, item) => {
        const q = keyword.trim().toLowerCase();
        const c = item as unknown as CurrencyOption;
        return !q || [c.label, c.laos, c.genus].some((x) => String(x ?? '').toLowerCase().includes(q));
      }}
      renderOption={(label, item) => currencyOptionLabel(label, item as unknown as CurrencyOption)}
      renderValue={(v, item) => (compact ? currencyCodeLabel : currencyOptionLabel)(v, item as unknown as CurrencyOption)}
      popupClassName="acc-book-menu"
      popupStyle={compact ? { minWidth: 240 } : undefined}
      locale={{ searchPlaceholder: t('search') }}
      {...rest}
    />
  );
};

/** ຊ່ອງເລືອກສະກຸນເງິນໃນ <Form> ຂອງ rsuite (ມີ label, * ແລະ ຂໍ້ຄວາມ error ຂອງ model) */
export const CurrencyField = ({ name, label, required = true, className, ...rest }: Omit<CurrencyPickerProps, 'value' | 'onChange'> & {
  name: string;
  label: string;
  required?: boolean;
}) => (
  <Form.Group controlId={`${name}-1`} className={className}>
    <Form.Label className="form-label">
      {label}
      {required && <span className="text-danger">*</span>}
    </Form.Label>
    {/* prop ຂອງ SelectPicker (onSelect…) ບໍ່ກົງ type ກັບ Form.Control — ສົ່ງຕໍ່ໃຫ້ accepter ຕາມເດີມ */}
    <Form.Control name={name} accepter={CurrencyPicker} {...(rest as Record<string, unknown>)} />
  </Form.Group>
);

/**
 * ຈຳນວນເງິນ + ສະກຸນ ໃນກ່ອງດຽວ (ໃນ <Form> ຂອງ rsuite): ປ້າຍເລືອກສະກຸນ (ທຸງ + ລະຫັດ) ຢູ່ໃນກ່ອງທາງຊ້າຍ, ຈຳນວນທີ່ຜູກກັບ name,
 * ສັນຍາລັກສະກຸນທາງຂວາ. ສະກຸນຢູ່ນອກ model ຂອງຟອມ (currency / onCurrency); formatter / symbol = ຂອງສະກຸນນັ້ນ (ເຊັ່ນ usePayMoney())
 */
export const CurrencyAmountField = ({ name, label, currency, onCurrency, formatter, symbol, required = false, disabled, currencyDisabled, placeholder = '0', className }: {
  name: string;
  label: string;
  currency: number | null;
  onCurrency: (value: number | null, option: CurrencyOption | undefined) => void;
  formatter?: (value: unknown) => string;
  /** ສັນຍາລັກທາງຂວາຂອງກ່ອງ (₭, $, ¥ …) */
  symbol?: string;
  required?: boolean;
  disabled?: boolean;
  /** ລັອກແຕ່ສະກຸນ (ບໍ່ໃສ່ = ຕາມ disabled) */
  currencyDisabled?: boolean;
  placeholder?: string;
  className?: string;
}) => (
  <Form.Group controlId={`${name}-1`} className={`mb-2${className ? ` ${className}` : ''}`}>
    <Form.Label className="fs-5 form-label">
      {label}
      {required && <span className="text-danger">*</span>}
    </Form.Label>
    <div className={`cur-amount${disabled ? ' is-disabled' : ''}`}>
      <CurrencyPicker compact appearance="subtle" className="cur-amount-pick" value={currency} onChange={onCurrency} cleanable={false}
        searchable={false} disabled={currencyDisabled ?? disabled}
      />
      <Form.Control name={name} accepter={NumberInput} formatter={formatter} controls={false} disabled={disabled} placeholder={placeholder} suffix={symbol} />
    </div>
  </Form.Group>
);

export default CurrencyPicker;
