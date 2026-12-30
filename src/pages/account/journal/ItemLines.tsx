import { useState, type KeyboardEvent } from 'react';
import { AutoComplete, Input, NumberInput } from 'rsuite';
import { formatNumber } from '../../../utils/configApi';
import { toThousands } from '../../../utils/formater';
import { useT } from '../../../context/LanguageContext';
import { UNITS } from './journalKit';
import { filledLines, lineErrors, lineTotalOf, newLine, num, type ItemLine } from './lineMath';

/** ລາຄາ: ທົດສະນິຍົມສະເພາະທີ່ພິມແທ້ (1,500 / 12.5) */
const plainNumber = (value: unknown) => (value === '' || value === null || value === undefined ? '' : num(value).toLocaleString('en-US', { maximumFractionDigits: 2 }));
const numberOrNull = (value: string | number | null) => (value === '' || value === null ? null : num(value));

/**
 * ຕາຕະລາງປ້ອນລາຍການຫຼາຍແຖວ — ໃຊ້ຮ່ວມ: ບັນທຶກລາຍຈ່າຍ (ມີສ່ວນຫຼຸດ), ສະເໜີງົບ. Enter ໃນແຖວສຸດທ້າຍ = ເພີ່ມແຖວໃໝ່.
 * checked = ກົດບັນທຶກແລ້ວ → ໝາຍຊ່ອງທີ່ປ້ອນບໍ່ຄົບເປັນສີແດງ
 */
const ItemLines = ({ lines, onChange, checked, withDiscount, decimals = 0, subtotalLabel, subtotalText }: {
  lines: ItemLine[];
  onChange: (update: (lines: ItemLine[]) => ItemLine[]) => void;
  checked?: boolean;
  withDiscount?: boolean;
  /** ທົດສະນິຍົມຂອງ "ເປັນເງິນ" */
  decimals?: number;
  subtotalLabel?: string;
  /** ຍອດລວມພ້ອມສະກຸນ */
  subtotalText: string;
}) => {
  const t = useT();
  /** ແຖວທີ່ຫາກໍ່ເພີ່ມ — ໂຟກັສຊ່ອງຊື່ລາຍການໃຫ້ພິມຕໍ່ໄດ້ເລີຍ */
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const update = (key: number, patch: Partial<ItemLine>) => onChange((list) => list.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const add = () => {
    const line = newLine();
    onChange((list) => [...list, line]);
    setFocusKey(line.key);
  };
  const remove = (key: number) => onChange((list) => (list.length > 1 ? list.filter((l) => l.key !== key) : list));
  const onKey = (e: KeyboardEvent, index: number) => {
    if (e.key === 'Enter' && index === lines.length - 1) {
      e.preventDefault();
      add();
    }
  };
  const filled = filledLines(lines);
  const rowClass = `acc-ex-row${withDiscount ? '' : ' is-plan'}`;
  return (
    <div className="is-wide acc-ex-lines">
      <div className={`${rowClass} is-head`} aria-hidden="true">
        <span>#</span>
        <span>{t('expenseItemName')}</span>
        <span>{t('expenseQty')}</span>
        <span>{t('expenseUnit')}</span>
        <span>{t('expenseUnitPrice')}</span>
        {withDiscount && <span>{t('expenseDiscount')}</span>}
        <span>{t('expenseLineTotal')}</span>
        <span />
      </div>
      {lines.map((line, index) => {
        const blank = !filled.includes(line);
        const err = checked && !blank ? lineErrors(line) : null;
        const blankError = checked && blank && !filled.length && index === 0;
        return (
          <div key={line.key} className={rowClass} onKeyDown={(e) => onKey(e, index)}>
            <span className="acc-ex-no">{index + 1}</span>
            <label className={`acc-ex-cell is-name${err?.name || blankError ? ' has-error' : ''}`}>
              <small>{t('expenseItemName')}</small>
              <Input value={line.name} placeholder={t('expenseItemPlaceholder')} autoFocus={focusKey === line.key} maxLength={255}
                aria-label={`${t('expenseItemName')} ${index + 1}`}
                onChange={(value) => update(line.key, { name: value })}
              />
            </label>
            <label className={`acc-ex-cell is-qty${err?.qty ? ' has-error' : ''}`}>
              <small>{t('expenseQty')}</small>
              <NumberInput value={line.qty} min={0} controls={false} aria-label={`${t('expenseQty')} ${index + 1}`}
                onChange={(value) => update(line.key, { qty: numberOrNull(value) })}
              />
            </label>
            <div className="acc-ex-cell is-unit">
              <small>{t('expenseUnit')}</small>
              <AutoComplete data={UNITS} value={line.unit} placeholder="—" filterBy={(value, item) => String(item.label).includes(value)}
                aria-label={`${t('expenseUnit')} ${index + 1}`}
                onChange={(value) => update(line.key, { unit: String(value ?? '') })}
              />
            </div>
            <label className={`acc-ex-cell is-money${err?.price ? ' has-error' : ''}`}>
              <small>{t('expenseUnitPrice')}</small>
              <NumberInput value={line.price} min={0} controls={false} formatter={withDiscount ? toThousands : plainNumber}
                aria-label={`${t('expenseUnitPrice')} ${index + 1}`}
                onChange={(value) => update(line.key, { price: numberOrNull(value) })}
              />
            </label>
            {withDiscount && (
              <label className={`acc-ex-cell is-money${err?.discount ? ' has-error' : ''}`}
                title={err?.discount ? t('expenseDiscountTooHigh') : undefined}
              >
                <small>{t('expenseDiscount')}</small>
                <NumberInput value={line.discount} min={0} controls={false} formatter={toThousands} placeholder="0"
                  aria-label={`${t('expenseDiscount')} ${index + 1}`}
                  onChange={(value) => update(line.key, { discount: numberOrNull(value) })}
                />
              </label>
            )}
            <span className="acc-ex-cell is-total">
              <small>{t('expenseLineTotal')}</small>
              <b>{formatNumber(lineTotalOf(line, decimals))}</b>
            </span>
            <button type="button" className="acc-ex-remove" disabled={lines.length === 1}
              aria-label={t('expenseRemoveLine')} title={t('expenseRemoveLine')} onClick={() => remove(line.key)}
            >
              <i className="fa-solid fa-xmark" />
            </button>
          </div>
        );
      })}
      <div className="acc-ex-foot">
        <button type="button" className="acc-ex-add" onClick={add}>
          <i className="fa-solid fa-plus" /> {t('expenseAddLine')}
          <kbd>Enter</kbd>
        </button>
        <span className="acc-ex-subtotal">
          <small>{subtotalLabel ?? t('expenseSubtotal')}</small>
          <b>{subtotalText}</b>
        </span>
      </div>
    </div>
  );
};

export default ItemLines;
