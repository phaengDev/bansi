import { useMemo } from 'react';
import { useEmployees } from '../../utils/selectOption';
import { useGetData } from '../hr/attendance/attendanceApi';
import { taskPersonOf, type TaskPerson } from '../hr/task/taskApi';
import { personName, type CrmPerson } from './crmApi';

/** self = ຂ້ອຍ, team = ລູກທີມ, head = ຫົວໜ້າ 1 ຂັ້ນ (ສາຍງານ ຫຼື ທີມຂາຍ), other = ຄົນອື່ນໃນບໍລິສັດ (ສະເພາະຜູ້ອຳນວຍການຝ່າຍຂາຍ); null = ຜູ້ດູແລລະບົບທີ່ບໍ່ໄດ້ຜູກກັບພະນັກງານ ເລືອກໄດ້ທຸກຄົນ */
type NamedRole = 'self' | 'team' | 'head' | 'other';
export type CrmRole = NamedRole | null;
export type CrmPick = TaskPerson & { role: CrmRole };

const ROLE_ORDER = { self: 0, head: 1, team: 2, other: 3 };
const ROLE_LABELS = { self: 'crmPeopleSelf', head: 'crmPeopleHead', team: 'crmPeopleTeam', other: 'crmPeopleOther' };

/**
 * ຄົນທີ່ເລືອກໄດ້ໃນ CRM (GET /crm/people — ກົດຢູ່ api crmPeople.ts, ໃຊ້ກັບທຸກບັນຊີ ລວມຜູ້ດູແລລະບົບ):
 * - owners    ຜູ້ຮັບຜິດຊອບຂອງໃບ ແລະ ຫົວໜ້າທີມຂາຍ = ຂ້ອຍ + ລູກທີມ
 * - staff     ສະມາຊິກທີມຂາຍ = ລູກທີມ
 * - followers ຜູ້ຕິດຕາມຂອງໃບ = ຂ້ອຍ + ຫົວໜ້າ 1 ຂັ້ນ + ລູກທີມ
 * everyone = ຜູ້ອຳນວຍການຝ່າຍຂາຍ: ທຸກຊ່ອງເລືອກໄດ້ທຸກຄົນໃນບໍລິສັດ (ສະມາຊິກທີມ = ຍົກເວັ້ນຕົນເອງ)
 */
export const useCrmPeople = () => {
  const { data } = useGetData<{ all: boolean; everyone?: boolean; self: number | null; data: (TaskPerson & { role: NamedRole })[] }>('/crm/people');
  const employees = useEmployees();
  const people = useMemo<CrmPick[]>(() => {
    if (!data) return [];
    if (data.all) return employees.map((e) => ({ ...taskPersonOf(e), role: null }));
    return [...data.data].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
  }, [data, employees]);
  const everyone = !!data?.everyone;
  const owners = useMemo(() => people.filter((p) => everyone || p.role !== 'head'), [people, everyone]);
  const staff = useMemo(() => people.filter((p) => !p.role || (everyone ? p.role !== 'self' : p.role === 'team')), [people, everyone]);
  return { ready: !!data, all: !!data?.all, everyone, self: data?.self ?? null, owners, staff, followers: people };
};

/** + ຄົນເດີມຂອງໃບ / ທີມ ທີ່ບໍ່ຢູ່ໃນລາຍການແລ້ວ (ລາອອກ, ຄົນນອກທີມ) — ຍັງສະແດງ ແລະ ຮັກສາໄວ້ໄດ້ */
export const withCurrent = <P extends TaskPerson>(people: P[], current: (CrmPerson | null | undefined)[]): (P | TaskPerson)[] => {
  const extra = current.filter((p): p is CrmPerson => !!p && !people.some((x) => x.employee_id === p.employee_id));
  return [...people, ...extra.map((p) => ({ ...p, profile_url: p.profile_url ?? null }))];
};

/** ຕົວເລືອກຂອງ SelectPicker (employeeLabel ອ່ານ item.employee); group = ຂ້ອຍ / ຫົວໜ້າ / ລູກທີມ (ໃຊ້ກັບ groupBy ເມື່ອບໍ່ແມ່ນ all) */
export const personOptions = (people: (CrmPick | TaskPerson)[], t: (key: string) => string) => people.map((p) => {
  const role = 'role' in p ? p.role : undefined;
  return { value: p.employee_id, label: `${p.emp_code} ${personName(p)}`, employee: p, group: role === null ? '' : t(role ? ROLE_LABELS[role] : 'crmPeopleCurrent') };
});
