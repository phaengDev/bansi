import { Notific } from './Notification';

/** ສຳເນົາຂໍ້ຄວາມ + ແຈ້ງຜົນ — browser ບໍ່ໃຫ້ສຳເນົາ = ສະແດງຂໍ້ຄວາມໃຫ້ຈົດເອົາເອງ */
export const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    Notific.success('myCopied');
  } catch {
    Notific.warning(text);
  }
};
