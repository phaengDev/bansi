import { CheckPicker } from 'rsuite';
import { useT } from '../../../context/LanguageContext';
import { useMyBranches } from '../../account/accountMenus';
import { ChoiceTiles, FormSection } from '../../account/setting/settingKit';
import { useBranchChoices } from './branchKit';

/** ສາຂາທີ່ບັນຊີເຫັນ: mode null = ຍັງບໍ່ໄດ້ເລືອກ (ຕ້ອງເລືອກກ່ອນບັນທຶກ), all = ທຸກສາຂາ, branch = ສະເພາະ ids; ຫົວໜ້າສາຂາໃຊ້ແຕ່ ids */
export type BranchScopeValue = { mode: 'all' | 'branch' | null; ids: number[] };

/**
 * ສ່ວນ "ຂອບເຂດສາຂາ" ຂອງຟອມຜູ້ໃຊ້ (ບໍ່ໃຊ້ກັບ ຜູ້ດູແລລະບົບ = ທຸກສາຂາສະເໝີ). ຫົວໜ້າສາຂາ = ເລືອກສາຂາໃນ dropdown (ຫຼາຍແຫ່ງໄດ້);
 * ຜູ້ໃຊ້ທົ່ວໄປ = ທຸກສາຂາ ຫຼື ສະເພາະສາຂາ. ຫົວໜ້າສາຂາທີ່ສ້າງບັນຊີ ໃຫ້ໄດ້ສະເພາະສາຂາຂອງຕົນ (ບໍ່ມີຕົວເລືອກ ທຸກສາຂາ).
 * ຂຶ້ນສະເພາະບໍລິສັດທີ່ເປີດໃຊ້ສາຂາ (UserPage)
 */
const BranchScopeSection = ({ value, onChange, isHead, invalid }: {
  value: BranchScopeValue;
  onChange: (next: BranchScopeValue) => void;
  /** ບັນຊີນີ້ແມ່ນຫົວໜ້າສາຂາ */
  isHead: boolean;
  /** ກົດບັນທຶກແລ້ວ ແຕ່ຍັງເລືອກບໍ່ຄົບ — ເນັ້ນບ່ອນທີ່ຂາດ */
  invalid: boolean;
}) => {
  const t = useT();
  const mine = useMyBranches();
  const inBranch = isHead || value.mode === 'branch';
  const choices = useBranchChoices();

  // ຫົວໜ້າສາຂາຄຸມແຫ່ງດຽວ = ບໍ່ມີຫຍັງໃຫ້ເລືອກ
  const fixed = !!mine && choices.length === 1;
  const picks = inBranch && (
    <div className="is-wide rs-form-group hr-scope-branches">
      <label className="form-label">{fixed ? t('hrBranch') : <>{t('hrScopePick')}<span className="text-danger">*</span></>}</label>
      <CheckPicker block data={choices} value={value.ids} onChange={(ids) => onChange({ ...value, ids })} disabled={fixed} cleanable={!fixed}
        className={invalid && !value.ids.length ? 'is-invalid' : ''} popupClassName="acc-book-menu" aria-label={t('hrScopePick')}
        placeholder={t('hrScopePickPlaceholder')} searchable={choices.length > 8} countable={false} placement="autoVerticalStart" locale={{ searchPlaceholder: t('search') }}
        renderOption={(label, item) => <span className="hr-scope-opt"><i className={`fa-solid ${item.value ? 'fa-store' : 'fa-building'}`} /> {label}</span>}
        renderValue={(ids) => <span className="hr-scope-value">{choices.filter((b) => (ids as number[]).includes(b.value)).map((b) => b.label).join(', ')}</span>}
      />
    </div>
  );

  return (
    <FormSection title={t('hrScope')}>
      {!mine && !isHead && (
        <ChoiceTiles<string>
          className={`is-wide hr-scope-tiles${invalid && !value.mode ? ' is-invalid' : ''}`}
          label={t('hrScopeAsk')}
          value={value.mode ?? ''}
          onChange={(mode) => onChange({ ...value, mode: mode as 'all' | 'branch' })}
          options={[
            { value: 'all', label: t('hrScopeAll'), icon: 'fa-globe', hint: t('hrScopeAllHint') },
            { value: 'branch', label: t('hrScopeBranch'), icon: 'fa-code-branch', hint: t('hrScopeBranchHint') },
          ]}
        />
      )}
      {picks}
      {mine && <p className="is-wide hr-app-hint"><i className="fa-solid fa-shield-halved" /> {t('hrScopeMineNote')}</p>}
    </FormSection>
  );
};

export default BranchScopeSection;
