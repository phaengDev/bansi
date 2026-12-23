import { CheckPicker } from 'rsuite';
import { useT } from '../../../context/LanguageContext';
import { useHrFeatures } from '../../account/accountSettings';
import { useMyBranches } from '../../account/accountMenus';
import { requestRailKey } from '../../account/windowMemory';
import { ChoiceTiles, FormSection } from '../../account/setting/settingKit';
import { useBranchChoices } from './branchKit';

/** ຂອບເຂດສາຂາຂອງບັນຊີ: mode null = ຍັງບໍ່ໄດ້ເລືອກ (ຕ້ອງເລືອກກ່ອນບັນທຶກ), all = ທຸກສາຂາ, branch = ຫົວໜ້າ / ພະນັກງານຂອງສາຂາ ids */
export type BranchScopeValue = { mode: 'all' | 'branch' | null; ids: number[] };

/**
 * ສ່ວນ "ຂອບເຂດສາຂາ" ຂອງຟອມຜູ້ໃຊ້ — ທຸກສາຂາ ຫຼື ສະເພາະສາຂາທີ່ເລືອກໃນ dropdown (ຫຼາຍແຫ່ງໄດ້).
 * ບັນຊີຕົນເອງ = ທຸກສາຂາສະເໝີ; ຫົວໜ້າສາຂາສ້າງບັນຊີໄດ້ສະເພາະໃນສາຂາຂອງຕົນ (ບໍ່ມີຕົວເລືອກ ທຸກສາຂາ);
 * ບໍລິສັດຍັງບໍ່ເປີດໃຊ້ສາຂາ = ບອກວິທີເປີດ
 */
const BranchScopeSection = ({ value, onChange, isSelf, invalid, onClose }: {
  value: BranchScopeValue;
  onChange: (next: BranchScopeValue) => void;
  isSelf: boolean;
  /** ກົດບັນທຶກແລ້ວ ແຕ່ຍັງເລືອກບໍ່ຄົບ — ເນັ້ນບ່ອນທີ່ຂາດ */
  invalid: boolean;
  /** ປິດຟອມ ກ່ອນໄປໜ້າຕັ້ງຄ່າ */
  onClose: () => void;
}) => {
  const t = useT();
  const { branches: on } = useHrFeatures();
  const mine = useMyBranches();
  const choices = useBranchChoices(value.mode === 'branch');

  // ບໍລິສັດຍັງບໍ່ເປີດໃຊ້ສາຂາ (ບັນຊີທີ່ຈຳກັດໄວ້ກ່ອນແລ້ວ ຍັງແກ້ໄດ້)
  if (!on && value.mode !== 'branch') {
    return (
      <FormSection title={t('hrScope')}>
        <div className="is-wide hr-scope-off">
          <i className="fa-solid fa-code-branch" />
          <span>{t('hrScopeOff')}</span>
          <button type="button" className="acc-rp-btn" onClick={() => { requestRailKey('hr', 'company'); onClose(); }}>
            <i className="fa-solid fa-toggle-on" /> {t('hrScopeOffGo')}
          </button>
        </div>
      </FormSection>
    );
  }

  // ຫົວໜ້າສາຂາຄຸມແຫ່ງດຽວ = ບໍ່ມີຫຍັງໃຫ້ເລືອກ
  const fixed = !!mine && choices.length === 1;
  const picks = value.mode === 'branch' && (
    <div className="is-wide rs-form-group hr-scope-branches">
      <label className="form-label">{fixed ? t('hrBranch') : <>{t('hrScopePick')}<span className="text-danger">*</span></>}</label>
      <CheckPicker block data={choices} value={value.ids} onChange={(ids) => onChange({ mode: 'branch', ids })} disabled={fixed} cleanable={!fixed}
        className={invalid && !value.ids.length ? 'is-invalid' : ''} popupClassName="acc-book-menu" aria-label={t('hrScopePick')}
        placeholder={t('hrScopePickPlaceholder')} searchable={choices.length > 8} countable={false} placement="autoVerticalStart" locale={{ searchPlaceholder: t('search') }}
        renderOption={(label, item) => <span className="hr-scope-opt"><i className={`fa-solid ${item.value ? 'fa-store' : 'fa-building'}`} /> {label}</span>}
        renderValue={(ids) => <span className="hr-scope-value">{choices.filter((b) => (ids as number[]).includes(b.value)).map((b) => b.label).join(', ')}</span>}
      />
    </div>
  );

  return (
    <FormSection title={t('hrScope')} note={isSelf && <><i className="fa-solid fa-circle-info" /> {t('hrScopeSelf')}</>}>
      {!mine && (
        <ChoiceTiles<string>
          className={`is-wide hr-scope-tiles${invalid && !value.mode ? ' is-invalid' : ''}`}
          label={t('hrScopeAsk')}
          value={value.mode ?? ''}
          onChange={(mode) => onChange({ ...value, mode: mode as 'all' | 'branch' })}
          options={[
            { value: 'all', label: t('hrScopeAll'), icon: 'fa-globe', hint: t('hrScopeAllHint') },
            ...(isSelf ? [] : [{ value: 'branch', label: t('hrScopeBranch'), icon: 'fa-code-branch', hint: t('hrScopeBranchHint') }]),
          ]}
        />
      )}
      {picks}
      {value.mode === 'branch' && <p className="is-wide hr-app-hint"><i className="fa-solid fa-shield-halved" /> {t(mine ? 'hrScopeMineNote' : 'hrScopeBranchNote')}</p>}
    </FormSection>
  );
};

export default BranchScopeSection;
