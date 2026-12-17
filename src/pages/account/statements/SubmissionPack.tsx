import { useEffect, useRef, useState, type ReactNode } from 'react';
import moment from 'moment';
import { Checkbox, DatePicker, Form, Input } from 'rsuite';
import { useT } from '../../../context/LanguageContext';
import { printElementByFrame } from '../../../utils/Print';
import { useCompany } from '../../hr/payroll/payrollApi';
import { useAccountSetting, featureOn } from '../accountSettings';
import { FormStep } from '../setting/settingKit';
import { companyPlaceOf, fillText, officialDate, withPrefix } from '../../../components/Elements/OfficialDoc';
import type { Range } from '../journal/reportData';
import type { StatementData } from './FinancialStatementsPage';
import { OfficialDocHead, PRINT_CSS } from './StatementDoc';
import BalanceSheet from './BalanceSheet';
import ProfitLoss from './ProfitLoss';
import CashFlow from './CashFlow';
import EquityChanges from './EquityChanges';
import Notes from './Notes';
import VatReport from './VatReport';

/** ບ່ອນຫວ່າງໃຫ້ຂຽນເອງ (ຍັງບໍ່ໄດ້ປ້ອນ) */
const BLANK = '........................................';

/** ຄ່າທີ່ຈື່ໄວ້ຕໍ່ບໍລິສັດ (localStorage) — ຜູ້ຮັບ, ເລກທີ, ອີງຕາມເພີ່ມ, ເອກະສານທີ່ເລືອກ */
type Saved = { recipient: string; letterNo: string; reference: string; docs: string[] };
const DEFAULT_DOCS = ['balanceSheet', 'profitLoss', 'cashFlow', 'equity', 'notes'];
const readSaved = (key: string): Saved => {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Saved>;
    return { recipient: raw.recipient ?? '', letterNo: raw.letterNo ?? '', reference: raw.reference ?? '', docs: Array.isArray(raw.docs) ? raw.docs : DEFAULT_DOCS };
  } catch {
    return { recipient: '', letterNo: '', reference: '', docs: DEFAULT_DOCS };
  }
};

/** ໝົດປີປະຕິທິນພໍດີ (1 ມັງກອນ – 31 ທັນວາ) — ປີບັນຊີຂອງວິສາຫະກິດ ປິດ 31 ທັນວາ (ກົດໝາຍບັນຊີ ມາດຕາ 22) */
const isFullYear = (range: Range) =>
  range.start.isSame(range.start.clone().startOf('year'), 'day') && range.end.isSame(range.start.clone().endOf('year'), 'day');

const Field = ({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) => (
  <div className={`rs-form-group${wide ? ' is-wide' : ''}`}>
    <label className="form-label">{label}</label>
    {children}
  </div>
);

/**
 * ຊຸດງົບສົ່ງລັດ — ໜັງສືນຳສົ່ງ (ແບບໜັງສືທາງການ: ຫົວປະເທດ, ບໍລິສັດ + ເລກທີ, ບ່ອນ + ວັນທີ, ເຖິງ, ເລື່ອງ, ອີງຕາມ,
 * ເນື້ອໃນ, ລາຍການຄັດຕິດ, ຜູ້ອຳນວຍການເຊັນ + ປະທັບກາ) ຕາມດ້ວຍງົບການເງິນທີ່ເລືອກ — ພິມເປັນຊຸດດຽວ ແຕ່ລະໃບຂຶ້ນໜ້າໃໝ່.
 * ໃຊ້ໄລຍະດຽວກັບແຖບເທິງ; ປຸ່ມປີ = ປ່ຽນໄລຍະເປັນ 1 ມັງກອນ – 31 ທັນວາ. ສົ່ງພາຍໃນ 3 ເດືອນຫຼັງປິດປີ (ມາດຕາ 48)
 */
const SubmissionPack = ({ data, onRange }: { data: StatementData; onRange: (range: Range) => void }) => {
  const t = useT();
  const company = useCompany();
  const setting = useAccountSetting();
  const packRef = useRef<HTMLDivElement>(null);
  const letterRef = useRef<HTMLElement>(null);
  const storeKey = `fs-submission:${company?._uuid ?? 0}`;
  const [saved, setSaved] = useState<Saved>(() => readSaved(storeKey));
  const [date, setDate] = useState<Date>(() => new Date());

  // ບໍລິສັດໂຫຼດມາທີຫຼັງ → ອ່ານຄ່າທີ່ຈື່ໄວ້ຂອງບໍລິສັດນັ້ນ
  useEffect(() => setSaved(readSaved(storeKey)), [storeKey]);

  const update = (patch: Partial<Saved>) => setSaved((prev) => {
    const next = { ...prev, ...patch };
    localStorage.setItem(storeKey, JSON.stringify(next));
    return next;
  });

  const fullYear = isFullYear(data.range);
  const year = data.range.end.year();
  const pickYear = (y: number) => onRange({ start: moment([y]).startOf('year'), end: moment([y]).endOf('year') });
  const periodText = `${data.range.start.format('DD/MM/YYYY')} – ${data.range.end.format('DD/MM/YYYY')}`;
  const place = companyPlaceOf(company);
  const district = withPrefix(t('ivpDistrict'), company?.district?.district_name);
  // ປີທີ່ເລືອກໄດ້: ປີກ່ອນໆ 2 ປີ + ປີນີ້ (ສ່ວນຫຼາຍສົ່ງງົບປີກາຍ ກ່ອນ 31 ມີນາ)
  const thisYear = moment().year();
  const years = [thisYear - 2, thisYear - 1, thisYear];
  const deadline = moment([year + 1, 2, 31]);

  const docs: { key: string; label: string; node: ReactNode }[] = [
    { key: 'balanceSheet', label: t('fsBalanceSheetOfficial'), node: <BalanceSheet data={data} /> },
    { key: 'profitLoss', label: t('fsProfitLoss'), node: <ProfitLoss data={data} /> },
    { key: 'cashFlow', label: t('fsCashFlow'), node: <CashFlow data={data} /> },
    { key: 'equity', label: t('fsEquityChanges'), node: <EquityChanges data={data} /> },
    { key: 'notes', label: t('fsNotes'), node: <Notes data={data} /> },
    ...(featureOn(setting, 'use_vat') ? [{ key: 'vat', label: t('fsVatReport'), node: <VatReport data={data} /> }] : []),
  ];
  const chosen = docs.filter((d) => saved.docs.includes(d.key));
  const toggleDoc = (key: string, on: boolean) => update({ docs: on ? [...saved.docs, key] : saved.docs.filter((k) => k !== key) });

  const recipients = [
    t('fsSubToTax'),
    ...(place ? [fillText(t('fsSubToFinance'), { place })] : []),
    ...(district ? [fillText(t('fsSubToTaxOffice'), { district })] : []),
  ];
  const subject = fullYear ? fillText(t('fsSubSubjectYear'), { year }) : fillText(t('fsSubSubjectPeriod'), { period: periodText });
  const when = fullYear
    ? fillText(t('fsSubYearEnded'), { date: officialDate(data.range.end, t) })
    : fillText(t('fsSubForPeriod'), { period: periodText });
  const print = (el: HTMLElement | null) => el && printElementByFrame(el, PRINT_CSS);

  return (
    <div className="acc-fs-pack">
      {/* ---- ຕັ້ງຄ່າໜັງສື (ບໍ່ພິມ) ---- */}
      <div className="hr-company acc-fs-pack-form no-print">
      <Form fluid className="acc-book-main">
        <FormStep no={1} done={fullYear} title={t('fsSubYear')} hint={fullYear ? fillText(t('fsSubDeadline'), { year, date: deadline.format('DD/MM/YYYY') }) : t('fsSubNotFullYear')}>
          <div className="is-wide acc-fs-pack-chips is-years">
            {years.map((y) => (
              <button key={y} type="button" className={fullYear && year === y ? 'is-active' : ''} onClick={() => pickYear(y)}>
                <i className="fa-regular fa-calendar" /> {y}
              </button>
            ))}
          </div>
        </FormStep>
        <FormStep no={2} done={!!saved.recipient} title={t('fsSubLetterTitle')} hint={t('fsSubHint')}>
          <Field label={t('fsSubRecipient')} wide>
            <Input value={saved.recipient} onChange={(v) => update({ recipient: v })} placeholder={t('fsSubRecipientPh')} />
            <div className="acc-fs-pack-chips">
              {recipients.map((r) => (
                <button key={r} type="button" className={saved.recipient === r ? 'is-active' : ''} onClick={() => update({ recipient: r })}>{r}</button>
              ))}
            </div>
          </Field>
          <Field label={t('fsSubNumber')}>
            <Input value={saved.letterNo} onChange={(v) => update({ letterNo: v })} placeholder={t('fsSubNumberPh')} />
          </Field>
          <Field label={t('fsSubDate')}>
            <DatePicker block format="dd/MM/yyyy" cleanable={false} oneTap value={date} onChange={(v) => v && setDate(v)} />
          </Field>
          <Field label={t('fsSubReference')} wide>
            <Input value={saved.reference} onChange={(v) => update({ reference: v })} placeholder={t('fsSubReferencePh')} />
          </Field>
        </FormStep>
        <FormStep no={3} done={chosen.length > 0} title={t('fsSubAttach')} hint={chosen.length ? undefined : t('fsSubEmpty')}>
          <div className="is-wide acc-fs-pack-docs">
            {docs.map((d) => (
              <Checkbox key={d.key} checked={saved.docs.includes(d.key)} onChange={(_, on) => toggleDoc(d.key, on)}>{d.label}</Checkbox>
            ))}
          </div>
          <div className="is-wide acc-fs-pack-actions">
            <button type="button" className="acc-rp-btn" onClick={() => print(letterRef.current)}>
              <i className="fa-solid fa-envelope-open-text" /> {t('fsSubPrintLetter')}
            </button>
            <button type="button" className="acc-rp-btn is-primary" disabled={!chosen.length} onClick={() => print(packRef.current)}>
              <i className="fa-solid fa-print" /> {t('fsSubPrintAll')} ({chosen.length + 1})
            </button>
          </div>
        </FormStep>
      </Form>
      </div>

      {/* ---- ຊຸດທີ່ພິມ: ໜັງສືນຳສົ່ງ + ງົບທີ່ເລືອກ ---- */}
      <div ref={packRef} className="acc-fs-pack-set">
        <article ref={letterRef} className="acc-fs-doc is-official acc-fs-letter">
          <OfficialDocHead
            title={t('fsSubLetterTitle')}
            actions={(
              <div className="acc-fs-letter-meta">
                <span>{t('ivpNumber')} {saved.letterNo || '........../........'}</span>
                <span>{place ? `${place}, ` : ''}{t('fsSignDate')} {officialDate(date, t)}</span>
              </div>
            )}
          />
          <dl className="acc-fs-letter-head">
            <dt>{t('fsSubTo')}</dt><dd>{saved.recipient || BLANK}</dd>
            <dt>{t('fsSubSubject')}</dt><dd>{subject}</dd>
          </dl>
          <ul className="acc-fs-letter-refs">
            <li>{t('fsSubLawRef')}</li>
            {saved.reference.trim() && <li>{saved.reference.trim()}</li>}
          </ul>
          <p className="acc-fs-letter-body">{fillText(t('fsSubBody'), { company: company?.name_la ?? '', when })}</p>
          <ol className="acc-fs-letter-list">
            {chosen.map((d) => (
              <li key={d.key}><span>{d.label}</span><em>{fillText(t('fsSubCopies'), { n: 1 })}</em></li>
            ))}
          </ol>
          <p className="acc-fs-letter-body">{t('fsSubClosing')}</p>
          <div className="acc-fs-letter-sign">
            <p>{t('fsSubRespect')}</p>
            <b>{t('fsSignDirector')}</b>
            <small>{t('fsSignSealHint')}</small>
            <i aria-hidden="true" />
            <em>{setting.director || BLANK}</em>
          </div>
        </article>
        {chosen.map((d) => <div key={d.key} className="acc-fs-pack-item">{d.node}</div>)}
      </div>
    </div>
  );
};

export default SubmissionPack;
