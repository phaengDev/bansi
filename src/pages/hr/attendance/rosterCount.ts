import moment from 'moment';
import type { RosterBrush, RosterData } from './shiftKit';

/**
 * ຕົວນັບຂອງຕາຕະລາງກະ — ນັບລວມການປ່ຽນທີ່ຍັງບໍ່ບັນທຶກ:
 * - ມື້ພັກຂອງແຕ່ລະຄົນຕໍ່ອາທິດ (ຈັນ–ອາທິດ) ທຽບກັບເປົ້າໝາຍຂອງກະພັກໝູນ (weekly_off ຂອງກະປະຈຳ)
 * - ຈຳນວນຄົນທີ່ເຮັດວຽກແຕ່ລະກະ ແລະ ຄົນພັກ ຂອງແຕ່ລະມື້
 * ວັນພັກລັດຖະການ ບໍ່ນັບເປັນມື້ພັກໝູນ (ເປັນວັນພັກຂອງທຸກຄົນຢູ່ແລ້ວ)
 */

type Row = RosterData['data'][number];

/** ແຜນຂອງຕາລາງ 1 ອັນ — none = ບໍ່ໄດ້ເປັນພະນັກງານມື້ນັ້ນ; work.shiftId null = ເວລາປົກກະຕິ */
export type CellPlan = { kind: 'work'; shiftId: number | null } | { kind: 'off' } | { kind: 'holiday' } | { kind: 'none' };

export const cellPlan = (day: RosterData['days'][number], row: Row, i: number, change: RosterBrush | undefined): CellPlan => {
  if (!row.employed[i]) return { kind: 'none' };
  if (day.holiday) return { kind: 'holiday' };
  if (change === 'off') return { kind: 'off' };
  if (typeof change === 'number') return { kind: 'work', shiftId: change };
  if (change === 'default') {
    const works = row.base_workdays?.[i] ?? row.workdays[i];
    return works ? { kind: 'work', shiftId: row.employee.shift_id } : { kind: 'off' };
  }
  return row.workdays[i] ? { kind: 'work', shiftId: row.shift_ids[i] } : { kind: 'off' };
};

/** ok ຄົບ, short ຍັງຂາດ, over ເກີນ, partial ບໍ່ຄົບອາທິດ (ເຂົ້າ/ອອກວຽກກາງອາທິດ), plain ບໍ່ມີເປົ້າໝາຍ */
export type WeekStatus = 'ok' | 'short' | 'over' | 'partial' | 'plain';
export type WeekCount = { off: number; holidays: number; target: number | null; status: WeekStatus };

const statusOf = (off: number, target: number | null, full: boolean): WeekStatus => {
  if (target === null) return 'plain';
  if (!full) return 'partial';
  if (off === target) return 'ok';
  return off < target ? 'short' : 'over';
};

/** ນັບມື້ພັກ 1 ອາທິດຂອງຄົນ — indexes = ດັດຊະນີຂອງ 7 ມື້ໃນ data.days */
export const countWeek = (
  data: RosterData, row: Row, indexes: number[], target: number | null, changeOf: (date: string) => RosterBrush | undefined,
): WeekCount => {
  let off = 0;
  let holidays = 0;
  let employed = 0;
  for (const i of indexes) {
    const day = data.days[i];
    const plan = cellPlan(day, row, i, changeOf(day.date));
    if (plan.kind !== 'none') employed++;
    if (plan.kind === 'off') off++;
    if (plan.kind === 'holiday') holidays++;
  }
  return { off, holidays, target, status: statusOf(off, target, employed === 7) };
};

/** ຊ່ວງທີ່ຂໍຈາກ API: ທັງອາທິດທີ່ຄາບເດືອນ (ຈັນກ່ອນວັນທີ 1 → ອາທິດຫຼັງທ້າຍເດືອນ) ເພື່ອນັບອາທິດທີ່ຂ້າມເດືອນໄດ້ຄົບ */
export const rosterRange = (period: string) => {
  const first = moment(`${period}-01`);
  return {
    start: first.clone().startOf('isoWeek').format('YYYY-MM-DD'),
    end: first.clone().endOf('month').endOf('isoWeek').format('YYYY-MM-DD'),
  };
};

/**
 * ຕາຕະລາງສະເພາະເດືອນທີ່ເບິ່ງ (ຕັດມື້ຂອງເດືອນກ່ອນ/ຖັດໄປອອກ) — ຕາລາງ, ການທາສີ ແລະ ຈັດໝູນ ໃຊ້ອັນນີ້;
 * offset = ດັດຊະນີຂອງວັນທີ 1 ໃນຂໍ້ມູນເຕັມ
 */

export const monthView = (full: RosterData, period: string): { data: RosterData; offset: number } => {
  const offset = Math.max(0, full.days.findIndex((d) => d.date.startsWith(period)));
  const count = full.days.filter((d) => d.date.startsWith(period)).length;
  const cut = <T,>(list: T[] | undefined) => list?.slice(offset, offset + count);
  const days = full.days.slice(offset, offset + count);
  return {
    offset,
    data: {
      ...full,
      start: days[0]?.date ?? full.start,
      end: days[days.length - 1]?.date ?? full.end,
      days,
      data: full.data
        .map((r) => ({
          ...r,
          employed: cut(r.employed)!,
          shift_ids: cut(r.shift_ids)!,
          workdays: cut(r.workdays)!,
          rostered: cut(r.rostered)!,
          base_workdays: cut(r.base_workdays),
          extra_ids: cut(r.extra_ids),
        }))
        .filter((r) => r.employed.some(Boolean)),
    },
  };
};


/** ອາທິດ (ຈັນ–ອາທິດ) ຂອງຂໍ້ມູນເຕັມ: ດັດຊະນີ 7 ມື້ + ວັນທີສຸດທ້າຍຂອງອາທິດທີ່ຢູ່ໃນເດືອນ (ຖັນສະຫຼຸບອາທິດຕໍ່ທ້າຍມື້ນັ້ນ) */
export const weeksOf = (full: RosterData, period: string) => {
  const weeks: { indexes: number[]; first: string; last: string; lastInMonth: string }[] = [];
  for (let i = 0; i + 7 <= full.days.length; i += 7) {
    const indexes = Array.from({ length: 7 }, (_, k) => i + k);
    const inMonth = indexes.map((k) => full.days[k].date).filter((d) => d.startsWith(period));
    if (!inMonth.length) continue;
    weeks.push({ indexes, first: full.days[i].date, last: full.days[i + 6].date, lastInMonth: inMonth[inMonth.length - 1] });
  }
  return weeks;
};
