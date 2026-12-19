import { useState } from 'react';
import { SelectPicker } from 'rsuite';
import { canCreate } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { isPartnerOf, type Kind, type Partner } from './arapApi';
import { PartnerForm } from './PartnerForm';
import PartnerLogo from './PartnerLogo';

/** ຄູ່ຄ້າໃນ picker — ໂລໂກ້ + ລະຫັດ + ຊື່ + ເບີໂທ */
export const partnerLabel = (_: unknown, item: any) => item && (
  <span className="acc-gl-opt">
    <PartnerLogo url={item.partner.logo_url} name={item.partner.name} size="xs" />
    <span className="acc-gl-code acc-tone is-slate">{item.partner.partner_code}</span>
    <span>{item.partner.name}{item.partner.phone ? <small className="text-muted"> · {item.partner.phone}</small> : null}</span>
  </span>
);

/**
 * ເລືອກລູກຄ້າ / ຜູ້ສະໜອງ + ປຸ່ມເພີ່ມໃໝ່ທັນທີ (ຟອມຄູ່ຄ້າ — ເພີ່ມແລ້ວເລືອກໃຫ້ເລີຍ). ໃຊ້ຮ່ວມ: ໃບແຈ້ງໜີ້ / ໃບບິນ,
 * ໃບສະເໜີລາຄາ (CRM). ລາຍຊື່ (usePartners) ຢູ່ຟອມຜູ້ເອີ້ນ ເພາະມັນໃຊ້ຂໍ້ມູນຂອງຄູ່ຄ້າທີ່ເລືອກນຳ.
 * ຄູ່ຄ້າທີ່ຖືກປິດແລ້ວ ເລືອກບໍ່ໄດ້. keepCurrent = ຄ່າເດີມທີ່ປິດແລ້ວຍັງສະແດງ (CRM — api ຮັບຄ່າເດີມ; ໃບແຈ້ງໜີ້ບໍ່ຮັບ ຈຶ່ງບໍ່ເປີດ).
 * onChange ສົ່ງຂໍ້ມູນຄູ່ຄ້າໄປນຳ — ອັນທີ່ຫາກໍ່ເພີ່ມໃໝ່ ຍັງບໍ່ຢູ່ໃນລາຍຊື່ຈົນກວ່າຈະໂຫຼດຄືນ
 */
const PartnerPicker = ({ kind, partners, reload, value, onChange, invalid, placeholder, keepCurrent = false }: {
  kind: Kind;
  partners: Partner[];
  reload: () => void;
  value: number | null;
  onChange: (id: number | null, partner: Partner | null) => void;
  invalid?: boolean;
  placeholder?: string;
  keepCurrent?: boolean;
}) => {
  const t = useT();
  const [adding, setAdding] = useState(false);
  const options = partners
    .filter((p) => (keepCurrent && p._uuid === value) || (isPartnerOf(kind, p) && Number(p.status) === 1))
    .map((p) => ({ value: p._uuid, label: `${p.partner_code} ${p.name} ${p.phone ?? ''}`, partner: p }));

  return (
    <>
      <div className="acc-arap-picker-row">
        <SelectPicker block data={options} value={value}
          onChange={(v) => onChange((v as number | null) ?? null, partners.find((p) => p._uuid === v) ?? null)}
          placeholder={placeholder ?? t('arapChoosePartner')} renderOption={partnerLabel} renderValue={(_, item) => partnerLabel(_, item)}
          className={invalid ? 'has-error' : ''} popupClassName="acc-book-menu"
          locale={{ noResultsText: t('arapNoPartnerYet'), searchPlaceholder: t('search') }}
        />
        <button type="button" className="acc-arap-quick-add" disabled={!canCreate} onClick={() => setAdding(true)}>
          <i className="fa-solid fa-user-plus" /> {t('arapPartnerAdd')}
        </button>
      </div>
      {adding && (
        <PartnerForm kind={kind} data={null} partners={partners} onClose={() => setAdding(false)}
          onSaved={(created) => {
            reload();
            if (created?._uuid) onChange(created._uuid, created);
          }}
        />
      )}
    </>
  );
};

export default PartnerPicker;
