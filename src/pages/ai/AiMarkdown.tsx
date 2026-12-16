import React from 'react';

/**
 * Markdown ແບບສັ້ນສຳລັບຄຳຕອບຂອງຜູ້ຊ່ວຍ AI — ຫົວຂໍ້ (#, ##, ###), ລາຍການ (-, *, •, 1.), ຕາຕະລາງ (| … |),
 * **ໂຕໜາ**, `code`. ສ້າງເປັນ React element (ບໍ່ໃຊ້ innerHTML) — ຂໍ້ຄວາມໃດໆກໍ່ບໍ່ກາຍເປັນ HTML
 */

const inline = (text: string, key: string): React.ReactNode[] => {
  const out: React.ReactNode[] = [];
  const pattern = /\*\*(.+?)\*\*|`([^`]+)`/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) out.push(text.slice(last, match.index));
    out.push(match[1] !== undefined ? <strong key={`${key}-b${i}`}>{match[1]}</strong> : <code key={`${key}-c${i}`}>{match[2]}</code>);
    last = match.index + match[0].length;
    i += 1;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
};

const BULLET = /^\s*(?:[-*•])\s+(.*)$/;
const NUMBERED = /^\s*(\d+)[.)]\s+(.*)$/;
const HEADING = /^(#{1,4})\s+(.*)$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

const cellsOf = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
/** ຕົວເລກ / ເງິນ → ຊິດຂວາ */
const isNumeric = (cell: string) => /^[-+(]?[₭$฿¥€]?\s?[\d,.]+%?\)?(\s?[A-Z]{3})?$/.test(cell.replace(/\*\*/g, ''));

const AiMarkdown: React.FC<{ text: string }> = ({ text }) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const key = `b${k++}`;

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push(<h4 key={key} className={`is-h${heading[1].length}`}>{inline(heading[2], key)}</h4>);
      i += 1;
      continue;
    }

    if (TABLE_ROW.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && (TABLE_ROW.test(lines[i]) || TABLE_RULE.test(lines[i]))) {
        if (!TABLE_RULE.test(lines[i])) rows.push(cellsOf(lines[i]));
        i += 1;
      }
      if (!rows.length) continue;
      const [head, ...body] = rows;
      blocks.push(
        <div key={key} className="ai-md-table">
          <table>
            <thead>
              <tr>{head.map((cell, c) => <th key={c}>{inline(cell, `${key}h${c}`)}</th>)}</tr>
            </thead>
            <tbody>
              {body.map((row, r) => (
                <tr key={r}>
                  {head.map((_, c) => (
                    <td key={c} className={isNumeric(row[c] ?? '') ? 'is-num' : undefined}>{inline(row[c] ?? '', `${key}r${r}c${c}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (BULLET.test(line) || NUMBERED.test(line)) {
      const ordered = NUMBERED.test(line);
      const items: string[] = [];
      while (i < lines.length && (ordered ? NUMBERED : BULLET).test(lines[i])) {
        const m = (ordered ? NUMBERED : BULLET).exec(lines[i])!;
        items.push(ordered ? m[2] : m[1]);
        i += 1;
        // ແຖວຕໍ່ (ຫຍໍ້ໜ້າ) ຂອງລາຍການດຽວກັນ
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !BULLET.test(lines[i]) && !NUMBERED.test(lines[i])) {
          items[items.length - 1] += ` ${lines[i].trim()}`;
          i += 1;
        }
      }
      const List = ordered ? 'ol' : 'ul';
      blocks.push(<List key={key}>{items.map((item, n) => <li key={n}>{inline(item, `${key}i${n}`)}</li>)}</List>);
      continue;
    }

    const paragraph: string[] = [];
    while (i < lines.length && lines[i].trim() && !HEADING.test(lines[i]) && !TABLE_ROW.test(lines[i]) && !BULLET.test(lines[i]) && !NUMBERED.test(lines[i])) {
      paragraph.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={key}>
        {paragraph.map((row, n) => (
          <React.Fragment key={n}>
            {n > 0 && <br />}
            {inline(row, `${key}p${n}`)}
          </React.Fragment>
        ))}
      </p>,
    );
  }
  return <div className="ai-md">{blocks}</div>;
};

export default AiMarkdown;
