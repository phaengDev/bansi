import { useCallback, useMemo, useState } from 'react';
import { useT } from '../../../context/LanguageContext';
import { useHrFeatures } from '../../account/accountSettings';
import { useMyBranches } from '../../account/accountMenus';
import { useBranches } from '../../../utils/selectOption';
import { FilterSelect } from '../../account/setting/settingKit';

/** ຄ່າຂອງຕົວກັ່ນສາຂາ — null = ທຸກແຫ່ງ, 0 = ສຳນັກງານໃຫຍ່, N = ສາຂາ N (ກົງກັບ branch_id ຂອງ /attendance/*, /shift/roster) */
export type BranchFilterValue = number | null;

/** ສາຂາທີ່ບັນຊີນີ້ເລືອກໄດ້ (0 = ສຳນັກງານໃຫຍ່) — ຫົວໜ້າສາຂາ: ສະເພາະສາຂາຂອງຕົນ */
export const useBranchChoices = () => {
  const t = useT();
  const { branches: on } = useHrFeatures();
  const mine = useMyBranches();
  const branches = useBranches(on);
  return useMemo(
    () => [
      ...(!mine || mine.some((b) => b._uuid === 0) ? [{ value: 0, label: t('brHeadOffice') }] : []),
      ...branches.filter((b) => !mine || mine.some((m) => m._uuid === b._uuid)).map((b) => ({ value: b._uuid, label: b.name })),
    ],
    [branches, mine, t],
  );
};

/** ຕົວກັ່ນສາຂາ (FilterSelect) — ບໍ່ສະແດງຫຍັງເມື່ອບໍລິສັດບໍ່ໄດ້ເປີດໃຊ້ສາຂາ ຫຼື ມີແຫ່ງດຽວໃຫ້ເລືອກ */
export const BranchFilter = ({ value, onChange, width = 220 }: { value: BranchFilterValue; onChange: (value: BranchFilterValue) => void; width?: number }) => {
  const t = useT();
  const { branches: on } = useHrFeatures();
  const data = useBranchChoices();
  if (!on || data.length < 2) return null;
  return <FilterSelect data={data} value={value} onChange={onChange} placeholder={t('brAllBranches')} width={width} />;
};

/** ຊື່ສາຂາຂອງພະນັກງານ (null = ສຳນັກງານໃຫຍ່) */
export const useBranchName = () => {
  const t = useT();
  const { branches: on } = useHrFeatures();
  const branches = useBranches(on);
  return useCallback(
    (branchId: number | null | undefined) => (!on ? null : branchId ? branches.find((b) => b._uuid === Number(branchId))?.name ?? null : t('brHeadOffice')),
    [on, branches, t],
  );
};

/** ຄົນໃນແຖວຂອງລາຍການ — department ເປັນແຖວ ຫຼື ຊື່ ຕາມແຕ່ລະ API */
type RowPerson = { emp_code?: string | null; department?: { depart_name: string } | string | null; branch_id?: number | null };

/**
 * ສາຂາໃນລາຍການຂອງ HR (ໃຊ້ຮ່ວມທຸກໜ້າ) — ບໍລິສັດບໍ່ໃຊ້ສາຂາ = ບໍ່ມີຫຍັງປ່ຽນ:
 * - filter: ຕົວກັ່ນ ວາງຂ້າງຊ່ອງຄົ້ນຫາ; keep(branch_id): ແຖວນີ້ຢູ່ໃນສາຂາທີ່ເລືອກບໍ; body: ໜ້າທີ່ API ກັ່ນ ແລະ ນັບໃຫ້ (inChosenBranch)
 * - lineOf(ຄົນ): "ລະຫັດ · ພະແນກ · ສາຂາ" ໃຕ້ຊື່; nameIn(branch_id): ຊື່ສາຂາ — ບໍ່ຊ້ຳເມື່ອກັ່ນແຫ່ງດຽວຢູ່ແລ້ວ
 * - column(branch_id): ຖັນ "ສາຂາ" ໃນ Excel; chosen: ຊື່ສາຂາທີ່ກຳລັງກັ່ນ (null = ທຸກແຫ່ງ)
 * - onPick: ຖາມກ່ອນປ່ຽນສາຂາ (ໜ້າທີ່ມີການແກ້ຍັງບໍ່ບັນທຶກ)
 */
export const useBranchView = (onPick: (go: () => void) => void = (go) => go()) => {
  const t = useT();
  const { branches: on } = useHrFeatures();
  const several = useBranchChoices().length > 1;
  const nameOf = useBranchName();
  const [branch, setBranch] = useState<BranchFilterValue>(null);
  const nameIn = (branchId: number | null | undefined) => (several && branch === null ? nameOf(branchId) : null);
  return {
    branch,
    chosen: branch === null ? null : nameOf(branch),
    filter: <BranchFilter value={branch} onChange={(value) => onPick(() => setBranch(value))} width={180} />,
    body: (branch === null ? {} : { branch_id: branch }) as { branch_id?: number },
    keep: (branchId: number | null | undefined) => branch === null || (Number(branchId) || 0) === branch,
    nameIn,
    lineOf: (person: RowPerson | null | undefined) => {
      const department = person?.department;
      return [person?.emp_code, typeof department === 'string' ? department : department?.depart_name, person && nameIn(person.branch_id)].filter(Boolean).join(' · ');
    },
    column: (branchId: number | null | undefined): Record<string, string> => (on ? { [t('hrBranch')]: nameOf(branchId) ?? '' } : {}),
  };
};
export type BranchView = ReturnType<typeof useBranchView>;

/** ສາຂາຂອງຄົນ ທີ່ API ໃຫ້ຊື່ມານຳ — null = ບໍລິສັດບໍ່ໃຊ້ສາຂາ */
export type PersonBranch = { _uuid: number; name: string } | null;

/**
 * ສາຂາໃນລາຍຊື່ຄົນ (ກ່ອງເລືອກຄົນ, ທີມງານ) — ໃຊ້ສາຂາທີ່ມາກັບແຕ່ລະຄົນ ຈຶ່ງໃຊ້ໄດ້ທັງໜ້າ HR ແລະ ຂອງຂ້ອຍ.
 * ທຸກຄົນຢູ່ແຫ່ງດຽວ ຫຼື ບໍ່ໃຊ້ສາຂາ = ບໍ່ມີຕົວກັ່ນ ແລະ ບໍ່ມີຊື່
 */
export const usePeopleBranches = (people: { branch?: PersonBranch }[], onPick?: () => void) => {
  const t = useT();
  const [branch, setBranch] = useState<BranchFilterValue>(null);
  const list = [...new Map(people.flatMap((p) => (p.branch ? [[p.branch._uuid, p.branch] as const] : []))).values()].sort((a, b) => a._uuid - b._uuid);
  const several = list.length > 1;
  const pick = (value: BranchFilterValue) => {
    setBranch(value);
    onPick?.();
  };
  return {
    branch,
    clear: () => pick(null),
    filter: several ? <FilterSelect data={list.map((b) => ({ value: b._uuid, label: b.name }))} value={branch} onChange={pick} placeholder={t('brAllBranches')} width={180} /> : null,
    keep: (person: { branch?: PersonBranch }) => branch === null || person.branch?._uuid === branch,
    nameOf: (person: { branch?: PersonBranch } | null | undefined) => (several && branch === null ? person?.branch?.name ?? null : null),
  };
};
