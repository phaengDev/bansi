/**
 * ໄອຄອນຜູ້ຊ່ວຍ AI (ຫຸ່ນແມວ, ພື້ນໂປ່ງໃສ) — ໃຊ້ສະບັບຫຍໍ້
 * AI-adorable-icon.webp (192px, 14 KB) ທີ່ລ້າງຈຸດເສດອ້ອມຂອບແລ້ວ. _ai.scss (.ai-bubble-shine) ໃຊ້ຮູບດຽວກັນ
 */
const AI_ICON = '/assets/img/AI-adorable-icon.webp';

const AiIcon = ({ size = 24 }: { size?: number }) => (
  <img className="ai-icon" src={AI_ICON} width={size} height={size} alt="" aria-hidden="true" draggable={false} />
);

export default AiIcon;
