import type { DistrictRef } from '../hrApi';

/**
 * ສາຂາ — api-bansi /branch/* (ໃຊ້ເມື່ອບໍລິສັດເປີດ use_branches). ສຳນັກງານໃຫຍ່ = ຂໍ້ມູນບໍລິສັດ (ບໍ່ຢູ່ໃນລາຍການ).
 * ເວລາເຮັດວຽກ / ວັນພັກ null = ຕາມບໍລິສັດ; ລະຫັດລັບ QR ບໍ່ອອກທາງລາຍການ (has_qr ບອກວ່າມີແລ້ວ)
 */
export type Branch = {
  _uuid: number;
  branch_code: string;
  name: string;
  phone: string | null;
  district_id: number | null;
  village: string | null;
  district?: DistrictRef | null;
  latitude: number | null;
  longitude: number | null;
  scan_radius: number;
  scan_require_qr: number;
  work_start: string | null;
  work_end: string | null;
  break_start: string | null;
  break_end: string | null;
  days_off: number[] | null;
  sort: number;
  status: number;
  has_qr: boolean;
  /** ພະນັກງານທີ່ເຮັດວຽກຢູ່ສາຂານີ້ */
  staff: number;
};

/** ສາຂາຕັ້ງເວລາເຂົ້າ-ອອກເອງ (ບໍ່ແມ່ນຕາມບໍລິສັດ) */
export const ownHours = (b: Pick<Branch, 'work_start' | 'work_end'>) => !!b.work_start && !!b.work_end;

/** ທີ່ຢູ່ "ບ້ານ, ເມືອງ, ແຂວງ" */
export const branchAddress = (b: Pick<Branch, 'village' | 'district'>) =>
  [b.village, b.district?.district_name, b.district?.province?.province_name].filter(Boolean).join(', ');
