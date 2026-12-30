/**
 * ແຖວລາຍການໃນຟອມ (ລາຍການ, ຈຳນວນ, ຫົວໜ່ວຍ, ລາຄາ/ຫົວໜ່ວຍ, ສ່ວນຫຼຸດ) — ໃຊ້ຮ່ວມກັບ <ItemLines>: ບັນທຶກລາຍຈ່າຍ, ສະເໜີງົບ
 */
export type ItemLine = {
  /** ໃຊ້ພາຍໃນຟອມເທົ່ານັ້ນ */
  key: number;
  name: string;
  qty: number | null;
  unit: string;
  price: number | null;
  discount: number | null;
};

let lineSeq = 0;
export const newLine = (values: Partial<Omit<ItemLine, 'key'>> = {}): ItemLine => ({ key: ++lineSeq, name: '', qty: 1, unit: '', price: null, discount: null, ...values });

export const num = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const grossOf = (line: ItemLine) => num(line.qty) * num(line.price);
/** ເປັນເງິນຂອງແຖວ = ຈຳນວນ × ລາຄາ − ສ່ວນຫຼຸດ; ຍອດບັນຊີເງິນຄັງເປັນຈຳນວນເຕັມ (decimals 0) ຄືກັບ backend */
export const lineTotalOf = (line: ItemLine, decimals = 0) => {
  const unit = 10 ** decimals;
  return Math.max(0, Math.round((grossOf(line) - num(line.discount)) * unit) / unit);
};
/** ແຖວຫວ່າງທັງແຖວ (ບໍ່ໄດ້ປ້ອນຫຍັງ) — ຂ້າມຕອນກວດ ແລະ ຕອນສົ່ງ */
const isBlank = (line: ItemLine) => !line.name.trim() && !line.price && !line.discount;
export const filledLines = (lines: ItemLine[]) => lines.filter((l) => !isBlank(l));
export const lineErrors = (line: ItemLine) => ({
  name: !line.name.trim(),
  qty: !(num(line.qty) > 0),
  price: line.price === null || num(line.price) < 0,
  discount: num(line.discount) < 0 || num(line.discount) > grossOf(line),
});
export const linesReady = (lines: ItemLine[]) => {
  const filled = filledLines(lines);
  return filled.length > 0 && filled.every((l) => !Object.values(lineErrors(l)).some(Boolean));
};
