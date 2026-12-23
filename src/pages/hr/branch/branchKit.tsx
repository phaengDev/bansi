import { useMemo } from 'react';
import { useT } from '../../../context/LanguageContext';
import { useHrFeatures } from '../../account/accountSettings';
import { useMyBranches } from '../../account/accountMenus';
import { useBranches } from '../../../utils/selectOption';
import { FilterSelect } from '../../account/setting/settingKit';

/** ຄ່າຂອງຕົວກັ່ນສາຂາ — null = ທຸກແຫ່ງ, 0 = ສຳນັກງານໃຫຍ່, N = ສາຂາ N (ກົງກັບ branch_id ຂອງ /attendance/*, /shift/roster) */
export type BranchFilterValue = number | null;

/** ສາຂາທີ່ບັນຊີນີ້ເລືອກໄດ້ (0 = ສຳນັກງານໃຫຍ່) — ຫົວໜ້າສາຂາ: ສະເພາະສາຂາຂອງຕົນ; always = ດຶງເຖິງບໍລິສັດປິດສາຂາຢູ່ */
export const useBranchChoices = (always = false) => {
  const t = useT();
  const { branches: on } = useHrFeatures();
  const mine = useMyBranches();
  const branches = useBranches(on || always);
  return useMemo(
    () => [
      ...(!mine || mine.some((b) => b._uuid === 0) ? [{ value: 0, label: t('brHeadOffice') }] : []),
      ...branches.filter((b) => !mine || mine.some((m) => m._uuid === b._uuid)).map((b) => ({ value: b._uuid, label: b.name })),
    ],
    [branches, mine, t],
  );
};

/** ຕົວກັ່ນສາຂາ (FilterSelect) — ບໍ່ສະແດງຫຍັງເມື່ອບໍລິສັດບໍ່ໄດ້ເປີດໃຊ້ສາຂາ ຫຼື ຫົວໜ້າສາຂາຄຸມແຫ່ງດຽວ */
export const BranchFilter = ({ value, onChange, width = 220 }: { value: BranchFilterValue; onChange: (value: BranchFilterValue) => void; width?: number }) => {
  const t = useT();
  const { branches: on } = useHrFeatures();
  const limited = !!useMyBranches();
  const data = useBranchChoices();
  if (!on || (limited && data.length < 2)) return null;
  return <FilterSelect data={data} value={value} onChange={onChange} placeholder={t('brAllBranches')} width={width} />;
};

/** ຊື່ສາຂາຂອງພະນັກງານ (null = ສຳນັກງານໃຫຍ່) */
export const useBranchName = () => {
  const t = useT();
  const { branches: on } = useHrFeatures();
  const branches = useBranches(on);
  return (branchId: number | null | undefined) =>
    !on ? null : branchId ? branches.find((b) => b._uuid === Number(branchId))?.name ?? null : t('brHeadOffice');
};
