/**
 * ໄອຄອນຜູ້ຊ່ວຍ AI — ຟອງຂໍ້ຄວາມ + ດາວປະກາຍ (ສີຕາມ currentColor). ໃຊ້ທີ່ປຸ່ມລອຍ ແລະ ຫົວກ່ອງ
 */
const AiIcon = ({ size = 24 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
    <path
      d="M5.6 3.8h12.8a2.6 2.6 0 0 1 2.6 2.6v8.4a2.6 2.6 0 0 1-2.6 2.6h-6.1l-4.4 3.3a.65.65 0 0 1-1.04-.52V17.4H5.6A2.6 2.6 0 0 1 3 14.8V6.4a2.6 2.6 0 0 1 2.6-2.6Z"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M10.6 6.5Q11.5 9.7 14.7 10.6Q11.5 11.5 10.6 14.7Q9.7 11.5 6.5 10.6Q9.7 9.7 10.6 6.5Z" fill="currentColor" />
    <path d="M16.4 5.9Q16.75 7.25 18.1 7.6Q16.75 7.95 16.4 9.3Q16.05 7.95 14.7 7.6Q16.05 7.25 16.4 5.9Z" fill="currentColor" />
  </svg>
);

export default AiIcon;
