/**
 * ໄອຄອນຜູ້ຊ່ວຍ AI (ຮູບຂອງບໍລິສັດ: public/assets/img/AI-esl.png) — ໃຊ້ສະບັບຫຍໍ້ AI-esl-icon.webp (192px, ~10 KB)
 * ໃຫ້ໂຫຼດໄວ. ໃຊ້ທີ່ປຸ່ມລອຍ ແລະ ຫົວກ່ອງ
 */
const AI_ICON = '/assets/img/AI-esl-icon.webp';

const AiIcon = ({ size = 24 }: { size?: number }) => (
  <img className="ai-icon" src={AI_ICON} width={size} height={size} alt="" aria-hidden="true" draggable={false} />
);

export default AiIcon;
