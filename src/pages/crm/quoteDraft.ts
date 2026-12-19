import moment from 'moment';
import type { Quote } from './crmApi';

/** ຄ່າໃນແຜງຂໍ້ມູນຕິດຕາມ (ລູກຄ້າ, ເອກະສານ, ມູນຄ່າ, ທີມ) */
export type QuoteDraft = {
  partnerId: number | null;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  title: string;
  /** ປະເພດເອກະສານ — null = ອັນທຳອິດຂອງບໍລິສັດ (api ເລືອກໃຫ້) */
  docTypeId: number | null;
  quoteDate: Date;
  validUntil: Date | null;
  total: number | null;
  currencyId: number | null;
  /** undefined = ຍັງບໍ່ໄດ້ເລືອກ → ເອກະສານໃໝ່ເປັນຂອງຕົນເອງ (ຖ້າບັນຊີຜູກກັບພະນັກງານ) */
  ownerId: number | null | undefined;
  /** undefined = ຍັງບໍ່ໄດ້ເລືອກ → ທີມຂອງຜູ້ຮັບຜິດຊອບ (api ເລືອກໃຫ້ — ໜ້າຟອມສະແດງທີມນັ້ນໄວ້ກ່ອນ); null = ບໍ່ມີທີມ */
  teamId: number | null | undefined;
  followerIds: number[];
  note: string;
  /** ໂປຣເຈັກ — null = ໂປຣເຈັກທົ່ວໄປ (api ເລືອກໃຫ້) */
  projectId: number | null;
  /** ຂັ້ນຮ່າງຂອງໃບໃໝ່ (ໂປຣເຈັກມີຫຼາຍຂັ້ນຮ່າງໄດ້) — ບໍ່ບອກ = ຂັ້ນທຳອິດ */
  stageId?: number | null;
};

export const draftOf = (quote?: Quote | null): QuoteDraft => ({
  partnerId: quote?.partner_id ?? null,
  contactName: quote?.contact_name ?? '',
  contactPhone: quote?.contact_phone ?? '',
  contactEmail: quote?.contact_email ?? '',
  title: quote?.title ?? '',
  docTypeId: quote?.doc_type_id ?? null,
  quoteDate: quote ? moment(quote.quote_date).toDate() : new Date(),
  validUntil: quote ? (quote.valid_until ? moment(quote.valid_until).toDate() : null) : moment().add(30, 'days').toDate(),
  total: quote ? Number(quote.total) || null : null,
  currencyId: quote?.currency_id ?? null,
  ownerId: quote ? quote.owner_id : undefined,
  teamId: quote ? quote.team_id : undefined,
  followerIds: quote?.followers.map((f) => f.employee_id) ?? [],
  note: quote?.note ?? '',
  projectId: quote?.project_id ?? null,
});

const toDay = (d: Date) => moment(d).format('YYYY-MM-DD');
/** ວັນໝົດອາຍຸກ່ອນວັນທີຂອງເອກະສານ */
export const validBeforeDate = (d: QuoteDraft) => !!d.validUntil && toDay(d.validUntil) < toDay(d.quoteDate);

/** ຄ່າທີ່ສົ່ງໄປ api (field "data") — ownerId ທີ່ຍັງບໍ່ໄດ້ເລືອກ = ພະນັກງານຂອງຕົນເອງ */
export const payloadOf = (d: QuoteDraft, myEmployeeId: number | null) => {
  const ownerId = d.ownerId === undefined ? myEmployeeId : d.ownerId;
  return {
    partner_id: d.partnerId,
    contact_name: d.contactName.trim() || null,
    contact_phone: d.contactPhone.trim() || null,
    contact_email: d.contactEmail.trim() || null,
    title: d.title.trim(),
    ...(d.docTypeId ? { doc_type_id: d.docTypeId } : {}),
    quote_date: toDay(d.quoteDate),
    valid_until: d.validUntil ? toDay(d.validUntil) : null,
    total: Number(d.total) || 0,
    currency_id: d.currencyId,
    owner_id: ownerId,
    // ບໍ່ສົ່ງ team_id = api ເອົາທີມຂອງຜູ້ຮັບຜິດຊອບ
    ...(d.teamId === undefined ? {} : { team_id: d.teamId }),
    follower_ids: d.followerIds.filter((id) => id !== ownerId),
    note: d.note.trim() || null,
    ...(d.projectId ? { project_id: d.projectId } : {}),
    ...(d.stageId ? { stage_id: d.stageId } : {}),
  };
};
