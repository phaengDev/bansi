import { useState } from 'react';
import { useT } from '../../context/LanguageContext';
import { InputField } from '../../utils/inputFields';
import { PickerField } from '../account/setting/settingKit';
import { RESIGNED, fullName, initialOf, type Bank } from './hrApi';

/** ຮູບພະນັກງານ / ຜູ້ໃຊ້ — ບໍ່ມີຮູບ ຫຼື ໄຟລ໌ຮູບຫາຍ = ຕົວອັກສອນທຳອິດຂອງຊື່ */
export const HrAvatar = ({ url, name, size = 'md' }: { url?: string | null; name?: string | null; size?: 'sm' | 'md' | 'lg' }) => {
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <span className={`hr-avatar is-${size}`}>
      {url && url !== broken ? <img src={url} alt="" loading="lazy" onError={() => setBroken(url)} /> : <b>{initialOf(name)}</b>}
    </span>
  );
};

/** ທະນາຄານໃນ picker — ໂລໂກ້ + ຕົວຫຍໍ້ + ຊື່ (item = option ຈາກ useBanks) */
/**
 * ແຖວພະນັກງານໃນ SelectPicker / CheckPicker (renderOption / renderValue) — ຮູບ + ລະຫັດ + ຊື່ + ພະແນກ · ສາຂາ (ບໍ່ໃຊ້ສາຂາ = ບໍ່ມີ);
 * item ຕ້ອງມີ employee (ແຖວ /employee/option)
 */
export const employeeLabel = (_: unknown, item: any) => item?.employee && (
  <span className="hr-opt">
    <HrAvatar url={item.employee.profile_url} name={item.employee.first_name} size="sm" />
    <span>
      <b>{item.employee.emp_code}</b> {fullName(item.employee)}
      <small>{[item.employee.department?.depart_name, item.employee.branch?.name].filter(Boolean).join(' · ')}</small>
    </span>
  </span>
);

export const bankLabel = (_: unknown, item: any) => {
  const bank: Bank | undefined = item?.abbr ? item : undefined;
  if (!bank) return null;
  return (
    <span className="acc-xfer-opt hr-bank-opt">
      <span className="acc-xfer-logo">{bank.url ? <img src={bank.url} alt="" /> : <i className="fa-solid fa-building-columns" />}</span>
      <span className="acc-xfer-opt-text">
        <b>{bank.abbr}</b>
        <small>{bank.name_la}</small>
      </span>
    </span>
  );
};

/** ເລກບັນຊີທະນາຄານ: ຕົວເລກ, ຍະຫວ່າງ ຫຼື ຂີດ (ສູງສຸດ 50 ຕົວ ຕາມຖັນໃນ DB) */
export const BANK_ACCOUNT_NO = /^\d[\d\s-]{3,48}\d$/;

export type BankAccountNames = { bank: string; no: string; name: string };

/** ລ້າງທະນາຄານ → ລ້າງເລກ ແລະ ຊື່ບັນຊີນຳ (ໃຊ້ໃນ onChange ຂອງຟອມ) */
export const withBankCleared = <T extends Record<string, any>>(next: T, prev: T, names: BankAccountNames): T =>
  !next[names.bank] && prev[names.bank] ? { ...next, [names.no]: '', [names.name]: '' } : next;

/**
 * ບັນຊີທະນາຄານ: ທະນາຄານ + ເລກບັນຊີ + ຊື່ບັນຊີ ໃນ <Form> ຂອງຟອມແມ່ — ໃຊ້ຮ່ວມ: ບັນຊີຮັບເງິນເດືອນ (ພະນັກງານ),
 * ບັນຊີທີ່ລູກຄ້າໃຊ້ຊຳລະໜີ້ (ສັນຍາສິນເຊື່ອ). ຍັງບໍ່ເລືອກທະນາຄານ = ເລກ / ຊື່ ປ້ອນບໍ່ໄດ້
 */
export const BankAccountFields = ({ names, banks, bankId, placeholder, required = false }: {
  names: BankAccountNames;
  /** option ຈາກ useBanks (ລວມທະນາຄານປັດຈຸບັນທີ່ອາດປິດໃຊ້ແລ້ວ) */
  banks: Record<string, any>[];
  bankId: unknown;
  /** ຂໍ້ຄວາມຕອນຍັງບໍ່ເລືອກທະນາຄານ */
  placeholder?: string;
  /** ຕ້ອງມີບັນຊີ (ເຊັ່ນ ທະນາຄານຕັດບັນຊີອັດຕະໂນມັດ) */
  required?: boolean;
}) => {
  const t = useT();
  return (
    <>
      <PickerField name={names.bank} label={t('hrBank')} data={banks} required={required} placeholder={placeholder ?? t('select')}
        renderOption={bankLabel} renderValue={bankLabel}
      />
      <InputField name={names.no} label={t('hrBankAccountNo')} required={required} icon={<i className="fa-solid fa-credit-card" />}
        placeholder={bankId ? '010-12-00-xxxxxxxx-001' : t('hrPickBankFirst')} disabled={!bankId}
      />
      <div className="is-wide">
        <InputField name={names.name} label={t('hrBankAccountName')} required={false} icon={<i className="fa-solid fa-signature" />}
          placeholder={bankId ? t('hrBankAccountNamePlaceholder') : t('hrPickBankFirst')} disabled={!bankId}
        />
      </div>
    </>
  );
};

export const WorkStatusPill = ({ status }: { status: number }) => {
  const t = useT();
  const resigned = Number(status) === RESIGNED;
  return (
    <span className={`acs-pill ${resigned ? 'is-muted' : 'is-green'}`}>
      <i className={`fa-solid ${resigned ? 'fa-door-open' : 'fa-briefcase'}`} /> {t(resigned ? 'hrResigned' : 'hrWorking')}
    </span>
  );
};
