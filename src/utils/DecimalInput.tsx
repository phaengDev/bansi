import { useState, type ComponentProps } from 'react';
import { NumberInput } from 'rsuite';

const parse = (value: unknown) => (value === '' || value === null || value === undefined ? null : Math.max(0, Number(String(value).replace(/,/g, '')) || 0));

/**
 * ຊ່ອງຕົວເລກທີ່ພິມທົດສະນິຍົມໄດ້ (≥ 0, ຫວ່າງ = null). ຜູ້ໃຊ້ເກັບຄ່າເປັນ number — ຖ້າສົ່ງ number ກັບເຂົ້າ NumberInput ໂດຍກົງ
 * "12." ກາຍເປັນ 12 ທັນທີ ແລ້ວພິມ 5 ຕໍ່ = 125; ຈຶ່ງຮັກສາຂໍ້ຄວາມທີ່ກຳລັງພິມໄວ້ ຕາບໃດທີ່ຍັງເທົ່າກັບຄ່າ
 */
const DecimalInput = ({ value, onChange, ...rest }: Omit<ComponentProps<typeof NumberInput>, 'value' | 'onChange'> & {
  value: number | null;
  onChange: (value: number | null) => void;
}) => {
  const [text, setText] = useState('');
  return (
    <NumberInput controls={false} min={0} {...rest} value={parse(text) === value ? text : value ?? ''}
      onChange={(v) => {
        const next = String(v ?? '').replace(/^0+(?=\d)/, '');
        setText(next);
        onChange(parse(next));
      }}
    />
  );
};

export default DecimalInput;
