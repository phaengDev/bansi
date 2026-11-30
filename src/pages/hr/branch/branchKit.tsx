import { useMemo } from 'react';
import { useT } from '../../../context/LanguageContext';
import { useHrFeatures } from '../../account/accountSettings';
import { useBranches } from '../../../utils/selectOption';
import { FilterSelect } from '../../account/setting/settingKit';

/** ຄ່າຂອງຕົວກັ່ນສາຂາ — null = ທຸກແຫ່ງ, 0 = ສຳນັກງານໃຫຍ່, N = ສາຂາ N (ກົງກັບ branch_id ຂອງ /attendance/*, /shift/roster) */
export type BranchFilterValue = number | null;

/** ຕົວກັ່ນສາຂາ (FilterSelect) — ບໍ່ສະແດງຫຍັງເມື່ອບໍລິສັດບໍ່ໄດ້ເປີດໃຊ້ສາຂາ */
export const BranchFilter = ({ value, onChange, width = 220 }: { value: BranchFilterValue; onChange: (value: BranchFilterValue) => void; width?: number }) => {
  const t = useT();
  const { branches: on } = useHrFeatures();
  const branches = useBranches(on);
  const data = useMemo(
    () => [{ value: 0, label: t('brHeadOffice') }, ...branches.map((b) => ({ value: b._uuid, label: b.name }))],
    [branches, t],
  );
  if (!on) return null;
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
