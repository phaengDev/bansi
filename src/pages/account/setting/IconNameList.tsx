import { useState } from 'react';
import { Input } from 'rsuite';
import { useT } from '../../../context/LanguageContext';

/** 1 ແຖວ — key ຕ້ອງບໍ່ຊ້ຳ (ແຖວໃໝ່ໃຊ້ key ຊົ່ວຄາວ) */
export type IconNameRow = { key: string; name: string; icon: string };

/**
 * ລາຍການປະເພດທີ່ບໍລິສັດຕັ້ງເອງ (ປະເພດເອກະສານ CRM, ປະເພດຊັບສິນ…): ໄອຄອນ + ຊື່ + ຍ້າຍຂຶ້ນ / ລົງ + ລຶບ, ປຸ່ມເພີ່ມຢູ່ລຸ່ມ.
 * ບັນທຶກເອງຢູ່ dialog ທີ່ໃຊ້ (ສົ່ງ rows ຕາມລຳດັບ); checked = ກົດບັນທຶກແລ້ວ (ຊື່ຫວ່າງເປັນສີແດງ)
 */
export const IconNameList = <T extends IconNameRow>({ rows, onChange, icons, max, newRow, placeholder, itemLabel, checked, addLabel }: {
  rows: T[];
  onChange: (rows: T[]) => void;
  icons: string[];
  max: number;
  newRow: (key: string) => T;
  placeholder: string;
  /** ຊື່ແຖວທີ່ຍັງບໍ່ມີຊື່ (ໃຊ້ໃນ aria-label) — "ປະເພດ 3" */
  itemLabel: string;
  checked: boolean;
  addLabel?: string;
}) => {
  const t = useT();
  /** ແຖວທີ່ເປີດແຖບໄອຄອນຢູ່ */
  const [picking, setPicking] = useState<string | null>(null);
  /** ແຖວທີ່ຫາກໍ່ເພີ່ມ — ໃຫ້ພິມຊື່ໄດ້ເລີຍ */
  const [fresh, setFresh] = useState<string | null>(null);

  const patch = (key: string, next: Partial<IconNameRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...next } : r)));
  const swap = (i: number, j: number) => {
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const add = () => {
    if (rows.length >= max) return;
    const key = `a${Date.now()}`;
    onChange([...rows, newRow(key)]);
    setFresh(key);
  };

  return (
    <>
      <ol className="crm-stage-edit is-docs">
        {rows.map((r, i) => {
          const label = r.name.trim() || `${itemLabel} ${i + 1}`;
          return (
            <li key={r.key}>
              <button type="button" className="crm-doc-pick" title={t('crmDocIconPick')} aria-label={`${t('crmDocIconPick')} ${label}`} aria-expanded={picking === r.key} onClick={() => setPicking(picking === r.key ? null : r.key)}>
                <i className={`fa-solid ${r.icon}`} />
              </button>
              <Input value={r.name} onChange={(v) => patch(r.key, { name: v })} maxLength={100} autoFocus={fresh === r.key} placeholder={placeholder} aria-label={`${t('fcName')} ${i + 1}`}
                className={checked && !r.name.trim() ? 'has-error' : ''} onPressEnter={add}
              />
              <span className="crm-stage-tools">
                <button type="button" disabled={i === 0} title={t('aprMoveUp')} aria-label={`${t('aprMoveUp')} ${label}`} onClick={() => swap(i, i - 1)}><i className="fa-solid fa-arrow-up" /></button>
                <button type="button" disabled={i === rows.length - 1} title={t('aprMoveDown')} aria-label={`${t('aprMoveDown')} ${label}`} onClick={() => swap(i, i + 1)}><i className="fa-solid fa-arrow-down" /></button>
                <button type="button" className="is-danger" disabled={rows.length === 1} title={t('delete')} aria-label={`${t('delete')} ${label}`} onClick={() => onChange(rows.filter((x) => x.key !== r.key))}><i className="fa-solid fa-trash-can" /></button>
              </span>
              {picking === r.key && (
                <div className="crm-doc-icons" role="radiogroup" aria-label={t('crmDocIconPick')}>
                  {(icons.includes(r.icon) ? icons : [r.icon, ...icons]).map((icon) => (
                    <button key={icon} type="button" role="radio" aria-checked={r.icon === icon} aria-label={icon.slice(3)} className={r.icon === icon ? 'is-active' : ''} onClick={() => { patch(r.key, { icon }); setPicking(null); }}>
                      <i className={`fa-solid ${icon}`} />
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <button type="button" className="crm-btn is-small" disabled={rows.length >= max} onClick={add}><i className="fa-solid fa-plus" /> {addLabel ?? t('trCatAdd')}</button>
    </>
  );
};
