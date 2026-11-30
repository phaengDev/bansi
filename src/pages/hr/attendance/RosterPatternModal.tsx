import { useMemo, useState } from 'react';
import { Checkbox, DateRangePicker, Form, Toggle } from 'rsuite';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { Notific } from '../../../utils/Notification';
import { FormStep, SettingModal } from '../../account/setting/settingKit';
import { fullName } from '../hrApi';
import { HrAvatar } from '../hrKit';
import { ShiftChip, shiftTimeText, type RosterBrush, type RosterData } from './shiftKit';

type Row = RosterData['data'][number];
/** ຮູບແບບຍາວສຸດ (ເຊັ່ນ ກະ 4 ຊຸດ × 7 ມື້) */
const MAX_PATTERN = 28;

/**
 * ຈັດໝູນກະ — ເລືອກຄົນ, ຊ່ວງວັນທີ ແລະ ຮູບແບບທີ່ຊ້ຳໄປເລື້ອຍໆ (ເຊັ່ນ ເຊົ້າ ເຊົ້າ ແລງ ແລງ ພັກ ພັກ).
 * "ເລື່ອນຮອບແຕ່ລະຄົນ" = ຄົນທີ 2 ເລີ່ມທີ່ຂັ້ນທີ 2 ຂອງຮູບແບບ… ໃຫ້ມີຄົນຢູ່ທຸກກະທຸກມື້.
 * ຜົນໃສ່ເປັນການປ່ຽນທີ່ຍັງບໍ່ບັນທຶກໃນຕາຕະລາງ (ກວດເບິ່ງກ່ອນ ແລ້ວກົດບັນທຶກ); ມື້ທີ່ລັອກ / ບໍ່ໄດ້ເປັນພະນັກງານ ຂ້າມໄປ
 */
const RosterPatternModal = ({ data, rows, shifts, onClose, onApply }: {
  data: RosterData;
  rows: Row[];
  shifts: RosterData['shifts'];
  onClose: () => void;
  onApply: (items: Map<string, RosterBrush>) => void;
}) => {
  const t = useT();
  const today = moment().format('YYYY-MM-DD');
  const first = data.days.find((d) => !d.locked && d.date >= today)?.date ?? data.days.find((d) => !d.locked)?.date ?? data.start;
  const [range, setRange] = useState<[Date, Date]>([moment(first).toDate(), moment(data.end).toDate()]);
  const [pattern, setPattern] = useState<RosterBrush[]>([]);
  const [stagger, setStagger] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(() => new Set(rows.map((r) => r.employee._uuid)));
  const byId = useMemo(() => new Map(shifts.map((s) => [s._uuid, s])), [shifts]);

  const from = moment(range[0]).format('YYYY-MM-DD');
  const to = moment(range[1]).format('YYYY-MM-DD');
  const people = rows.filter((r) => picked.has(r.employee._uuid));

  /** ຕາລາງທີ່ຈະປ່ຽນ — "employee|date" → ຄ່າ */
  const items = useMemo(() => {
    const result = new Map<string, RosterBrush>();
    if (!pattern.length) return result;
    people.forEach((r, k) => {
      data.days.forEach((d, i) => {
        if (d.date < from || d.date > to || d.locked || !r.employed[i]) return;
        const step = moment(d.date).diff(moment(from), 'days') + (stagger ? k : 0);
        result.set(`${r.employee._uuid}|${d.date}`, pattern[step % pattern.length]);
      });
    });
    return result;
  }, [people, pattern, stagger, from, to, data.days]);

  const chipOf = (value: RosterBrush) => {
    if (value === 'off') return <span className="sh-step-off"><i className="fa-solid fa-mug-hot" /></span>;
    const s = typeof value === 'number' ? byId.get(value) : undefined;
    return s ? <ShiftChip shift={s} /> : null;
  };

  const add = (value: RosterBrush) => {
    if (pattern.length >= MAX_PATTERN) return;
    setPattern([...pattern, value]);
  };

  const toggle = (id: number) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  };

  const submit = () => {
    if (!pattern.length) return Notific.warning('shPatternEmpty');
    if (!people.length) return Notific.warning('shPatternNoPeople');
    onApply(items);
  };

  return (
    <SettingModal title={t('shPattern')} hint={t('shPatternHint')} icon="fa-repeat" onClose={onClose} onSubmit={submit}
      className="is-steps sh-pattern-modal" keyboard={false} wide submit={{ label: `${t('shPatternApply')} (${items.size})`, icon: 'fa-paintbrush', disabled: !items.size }}
    >
      <Form fluid>
      <FormStep no={1} done={pattern.length > 0} title={t('shPatternSteps')} hint={t('shPatternStepsHint')}
        note={pattern.length ? <>{pattern.length} {t('shDays')}</> : undefined}
      >
        <div className="is-wide sh-pattern-pick">
          {shifts.map((s) => (
            <button key={s._uuid} type="button" className="sh-brush" title={shiftTimeText(s)} onClick={() => add(s._uuid)}>
              <ShiftChip shift={s} /> <span>{s.name}</span>
            </button>
          ))}
          <button type="button" className="sh-brush" onClick={() => add('off')}>
            <i className="fa-solid fa-mug-hot" /> <span>{t('shBrushOff')}</span>
          </button>
        </div>
        <div className="is-wide sh-pattern-seq">
          {pattern.length ? pattern.map((value, i) => (
            // eslint-disable-next-line react/no-array-index-key
            <span key={i} className="sh-step">
              <small>{i + 1}</small>
              {chipOf(value)}
              <button type="button" aria-label={t('delete')} onClick={() => setPattern(pattern.filter((_, j) => j !== i))}>
                <i className="fa-solid fa-xmark" />
              </button>
            </span>
          )) : <span className="sh-pattern-empty">{t('shPatternEmpty')}</span>}
          {pattern.length > 0 && (
            <button type="button" className="acc-rp-btn" onClick={() => setPattern([])}><i className="fa-solid fa-eraser" /> {t('shPatternClear')}</button>
          )}
        </div>
      </FormStep>

      <FormStep no={2} done title={t('shPatternRange')} hint={t('shPatternRangeHint')}>
        <div className="rs-form-group">
          <label className="form-label">{t('dateRange')}</label>
          <DateRangePicker block cleanable={false} format="dd/MM/yyyy" value={range} character=" – "
            shouldDisableDate={(d) => {
              const day = moment(d).format('YYYY-MM-DD');
              return day < data.start || day > data.end || !!data.days.find((x) => x.date === day)?.locked;
            }}
            onChange={(v) => v && setRange(v as [Date, Date])}
          />
        </div>
        <div className="rs-form-group">
          <label className="form-label">{t('shStagger')}</label>
          <div className={`acs-toggle-field${stagger ? ' is-on' : ''}`}>
            <Toggle checked={stagger} onChange={setStagger} />
            <span>{t(stagger ? 'shStaggerOn' : 'shStaggerOff')}</span>
          </div>
        </div>
      </FormStep>

      <FormStep no={3} done={people.length > 0} title={t('shPatternPeople')} hint={t('shPatternPeopleHint')}
        note={<>{people.length}/{rows.length} {t('hrPeople')}</>}
      >
        <div className="is-wide sh-pattern-people">
          <Checkbox checked={picked.size === rows.length} indeterminate={picked.size > 0 && picked.size < rows.length}
            onChange={(_, checked) => setPicked(checked ? new Set(rows.map((r) => r.employee._uuid)) : new Set())}
          >
            {t('all')}
          </Checkbox>
          <div className="sh-pattern-people-list">
            {rows.map((r) => {
              const order = people.indexOf(r);
              return (
                // ບໍ່ໃຊ້ <label> ຫໍ່ Checkbox (label ຊ້ອນກັນ = ສະຫຼັບ 2 ເທື່ອ) — ກົດບ່ອນໃດໃນແຖວກໍ່ສະຫຼັບ
                <div key={r.employee._uuid} role="checkbox" aria-checked={picked.has(r.employee._uuid)} tabIndex={0}
                  className={`sh-person${picked.has(r.employee._uuid) ? ' is-on' : ''}`}
                  onClick={() => toggle(r.employee._uuid)}
                  onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), toggle(r.employee._uuid))}
                >
                  <span className="sh-person-check" onClick={(e) => e.stopPropagation()}>
                    <Checkbox checked={picked.has(r.employee._uuid)} onChange={() => toggle(r.employee._uuid)} />
                  </span>
                  <HrAvatar url={r.employee.profile_url} name={r.employee.first_name} size="sm" />
                  <span>
                    <b>{fullName(r.employee)}</b>
                    <small>{r.employee.emp_code}{r.employee.department ? ` · ${r.employee.department.depart_name}` : ''}</small>
                  </span>
                  {stagger && order >= 0 && pattern.length > 0 && (
                    <em title={t('shStartsWith')}>{chipOf(pattern[order % pattern.length])}</em>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </FormStep>
      </Form>
    </SettingModal>
  );
};

export default RosterPatternModal;
