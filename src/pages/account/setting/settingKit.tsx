import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, Form, Input, Loader, Modal, SelectPicker, Toggle } from 'rsuite';
import { useT } from '../../../context/LanguageContext';

/**
 * ຊິ້ນສ່ວນທີ່ໃຊ້ຮ່ວມກັນຂອງໜ້າຕັ້ງຄ່າບັນຊີ — ແຖບເຄື່ອງມື, ບັດລາຍການ, ຟອມ popup, ຕົວເລືອກແບບກ່ອງ.
 * ໜ້າຕາຂອງຟອມໃຊ້ style ດຽວກັບຟອມບັນຊີເງິນຄັງ (.acc-book-modal) ໃຫ້ທັງລະບົບບັນຊີເບິ່ງເປັນຊຸດດຽວ.
 */

export type ToolbarStat = { label: string; value: ReactNode; tone?: 'green' | 'violet' | 'gold' | 'red' };

/**
 * ຊ່ອງຄົ້ນຫາມາດຕະຖານຂອງທຸກໜ້າ — ສູງເທົ່າປຸ່ມ (38px), ໄອຄອນຄົ້ນຫາ, ປຸ່ມ × ລ້າງ (ເມື່ອມີຄຳຄົ້ນ).
 * ກວ້າງ 320px; grow = ຢືດຕາມພື້ນທີ່ເຫຼືອ (ສູງສຸດ 420px) ໃນແຖບເຄື່ອງມືທີ່ມີຕົວກັ່ນຫຼາຍ
 */
export const SearchBox = ({ value, onChange, placeholder, grow, className = '' }: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  grow?: boolean;
  className?: string;
}) => {
  const t = useT();
  return (
    <label className={`app-search${grow ? ' is-grow' : ''}${className ? ` ${className}` : ''}`}>
      <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
      <input type="search" value={value} placeholder={placeholder ?? t('search')} onChange={(e) => onChange(e.target.value)} />
      {value && (
        <button type="button" aria-label={t('searchClear')} title={t('searchClear')} onClick={() => onChange('')}>
          <i className="fa-solid fa-xmark" />
        </button>
      )}
    </label>
  );
};

/**
 * ຕົວກັ່ນແບບເລືອກທີ່ຢູ່ຄຽງ SearchBox — ສູງ 38px, ມົນ ແລະ ຂອບແບບດຽວກັບຊ່ອງຄົ້ນຫາ, ປຸ່ມເຕັມກ່ອງ (ລູກສອນຢູ່ຂອບຂວາ).
 * ຄົ້ນຫາໃນລາຍການເມື່ອມີຫຼາຍກວ່າ 8 ອັນ; width = ຄວາມກວ້າງ (px) ໃນແຖວກວ້າງ — ພື້ນທີ່ແຄບເຕັມແຖວເອງ
 */
export const FilterSelect = <T extends string | number>({ data, value, onChange, placeholder, width = 220, className = '' }: {
  data: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T | null) => void;
  placeholder: string;
  width?: number;
  className?: string;
}) => {
  const t = useT();
  return (
    <SelectPicker block className={`app-filter-picker${className ? ` ${className}` : ''}`} style={{ width }}
      data={data} value={value} onChange={(v) => onChange((v ?? null) as T | null)}
      placeholder={placeholder} searchable={data.length > 8} placement="bottomEnd"
      locale={{ searchPlaceholder: t('search') }}
    />
  );
};

/** ຕົວກັ່ນພະແນກ (FilterSelect) — ໃຊ້ໃນໜ້າພະນັກງານ, ການເຂົ້າວຽກ, ເລືອກຜູ້ຮັບຜິດຊອບ, ທີມງານ */
export const DepartmentFilter = ({ departments, value, onChange, width = 220, className = '' }: {
  departments: { _uuid: number; depart_name: string }[];
  value: number | null;
  onChange: (value: number | null) => void;
  width?: number;
  className?: string;
}) => {
  const t = useT();
  return (
    <FilterSelect data={departments.map((d) => ({ value: d._uuid, label: d.depart_name }))} value={value} onChange={onChange}
      placeholder={t('hrAllDepartments')} width={width} className={className}
    />
  );
};

/**
 * ໄຟລ໌ຄັດຕິດ 1 ໄຟລ໌ໃນຟອມ — ຍັງບໍ່ມີ = ກ່ອງເລືອກໄຟລ໌; ມີ = ບັດ (ຮູບຕົວຢ່າງ / ໄອຄອນ PDF, ຊື່, ຂະໜາດ ຫຼື ລິ້ງເປີດ) + ປຸ່ມລຶບ.
 * ໄຟລ໌ເດີມ (existingName) ເປີດຜ່ານ onOpenExisting (ດາວໂຫຼດທີ່ຕ້ອງ login). ກວດປະເພດ / ຂະໜາດ ຢູ່ຜູ້ເອີ້ນ (onPick)
 */
export const AttachmentPicker = ({ file, existingName, onOpenExisting, onPick, onClear, accept = 'image/*,application/pdf', hint, icon = 'fa-file-lines' }: {
  file: File | null;
  existingName?: string | null;
  onOpenExisting?: () => void;
  onPick: (file: File) => void;
  onClear: () => void;
  accept?: string;
  hint: string;
  icon?: string;
}) => {
  const t = useT();
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file || !/^image\//.test(file.type)) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const name = file?.name ?? existingName;
  if (!name) {
    return (
      <label className="acs-logo-pick">
        <span className="acs-logo-preview"><i className={`fa-solid ${icon}`} /></span>
        <span className="acs-logo-text">
          <b><i className="fa-solid fa-upload" /> {t('attachPick')}</b>
          <small>{hint}</small>
        </span>
        <input type="file" accept={accept} hidden onChange={(e) => {
          const next = e.target.files?.[0];
          e.target.value = '';
          if (next) onPick(next);
        }} />
      </label>
    );
  }
  return (
    <div className="acc-jr-file-card">
      <span className="acc-jr-file-thumb">
        {preview ? <img src={preview} alt="" /> : <i className={`fa-solid ${/\.pdf$/i.test(name) ? 'fa-file-pdf' : /\.(xlsx?|csv)$/i.test(name) ? 'fa-file-excel' : 'fa-file-image'}`} />}
      </span>
      <span className="acc-jr-file-name">
        <b>{name}</b>
        {file
          ? <small>{Math.max(1, Math.round(file.size / 1024)).toLocaleString('en-US')} KB</small>
          : onOpenExisting && <button type="button" className="acs-link-btn" onClick={onOpenExisting}>{t('attachOpen')}</button>}
      </span>
      <button type="button" className="acc-jr-file-remove" onClick={onClear} aria-label={t('attachRemove')} title={t('attachRemove')}>
        <i className="fa-solid fa-trash" />
      </button>
    </div>
  );
};

/** ເລືອກປີ ‹ 2026 › — ປ້າຍ "ປີນີ້" ເມື່ອເປັນປີປັດຈຸບັນ, ຖ້າບໍ່ແມ່ນ ກົດປ້າຍເພື່ອກັບມາປີນີ້; max = ປີສຸດທ້າຍທີ່ເລືອກໄດ້ */
export const YearStepper = ({ year, onChange, max }: { year: number; onChange: (year: number) => void; max?: number }) => {
  const t = useT();
  const current = new Date().getFullYear();
  return (
    <div className="year-stepper">
      <button type="button" aria-label={t('previous')} onClick={() => onChange(year - 1)}>
        <i className="fa-solid fa-chevron-left" />
      </button>
      <span className="year-stepper-value">
        <i className="fa-regular fa-calendar" />
        <b>{year}</b>
        {year === current ? (
          <em>{t('thisYear')}</em>
        ) : (
          <button type="button" className="year-stepper-back" onClick={() => onChange(current)}>
            <i className="fa-solid fa-rotate-left" /> {t('thisYear')}
          </button>
        )}
      </span>
      <button type="button" aria-label={t('next')} disabled={max !== undefined && year >= max} onClick={() => onChange(year + 1)}>
        <i className="fa-solid fa-chevron-right" />
      </button>
    </div>
  );
};

export const SettingToolbar = ({ stats, keyword, onKeyword, placeholder, addLabel, onAdd, canAdd = true, children }: {
  stats: ToolbarStat[];
  keyword?: string;
  onKeyword?: (value: string) => void;
  placeholder?: string;
  addLabel?: string;
  onAdd?: () => void;
  canAdd?: boolean;
  /** ຕົວກັ່ນຕອງເພີ່ມເຕີມ (segment, select) ລະຫວ່າງສະຖິຕິ ແລະ ຊ່ອງຄົ້ນຫາ */
  children?: ReactNode;
}) => (
  <div className="acs-toolbar">
    <div className="acs-stats">
      {stats.map((s) => (
        <span key={s.label} className={s.tone ? `is-${s.tone}` : ''}>
          <b>{s.value}</b> {s.label}
        </span>
      ))}
    </div>
    {children}
    {onKeyword && <SearchBox value={keyword ?? ''} onChange={onKeyword} placeholder={placeholder} />}
    {onAdd && (
      <button type="button" className="acc-class-add" disabled={!canAdd} onClick={onAdd}>
        <i className="fa-solid fa-plus" /> {addLabel}
      </button>
    )}
  </div>
);

/** ສະຖານະ ໂຫຼດ / ບໍ່ມີຂໍ້ມູນ ຂອງລາຍການ */
export const ListState = ({ loading, empty, icon, children }: {
  loading: boolean;
  empty: boolean;
  icon: string;
  children: ReactNode;
}) => {
  const t = useT();
  if (loading) return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;
  if (empty) {
    return (
      <div className="acc-class-empty">
        <i className={`fa-solid ${icon}`} />
        <p>{t('noData')}</p>
      </div>
    );
  }
  return <>{children}</>;
};

export const StatusPill = ({ active }: { active: boolean }) => {
  const t = useT();
  return (
    <span className={`acc-class-status${active ? ' is-active' : ''}`}>
      <i className="fa-solid fa-circle" /> {active ? t('active') : t('inactive')}
    </span>
  );
};

/**
 * ບັດຂອງແຕ່ລະລາຍການ — ກ່ອງສີຊ້າຍ (ລະຫັດ ຫຼື ໄອຄອນ) + ຫົວຂໍ້/ຄຳອະທິບາຍ + ແຖວ meta (chip) + ຄ່າເດັ່ນທາງຂວາ.
 * tone = class ສີຂອງ .acc-class-code (is-blue, is-emerald, …)
 */
export const SettingCard = ({ tone, badge, title, subtitle, meta, aside, active, pill, onEdit, canEdit = true, actions, onToggle, toggling }: {
  tone: string;
  badge: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  aside?: ReactNode;
  active: boolean;
  /** ແທນປ້າຍ ໃຊ້ງານ/ບໍ່ໃຊ້ງານ ເມື່ອລາຍການມີສະຖານະແບບອື່ນ (ເຊັ່ນ ປີການເງິນ: ປັດຈຸບັນ / ເປີດ / ປິດ) */
  pill?: ReactNode;
  onEdit?: () => void;
  canEdit?: boolean;
  /** ປຸ່ມຄຳສັ່ງເພີ່ມເຕີມ (CardAction ແບບມີຂໍ້ຄວາມ) — ຢູ່ແຖວລຸ່ມສຸດຂອງບັດ ບໍ່ຊ້ອນກັນເປັນຖັນ */
  actions?: ReactNode;
  /** ມີ = ປ້າຍສະຖານະກາຍເປັນສະວິດ ເປີດ/ປິດໃຊ້ງານ (ຟອມບໍ່ມີຊ່ອງສະຖານະ) — ໃຊ້ຄູ່ກັບ useStatusToggle */
  onToggle?: (on: boolean) => void;
  toggling?: boolean;
}) => {
  const t = useT();
  return (
    <article className={`acs-card${active ? '' : ' is-off'}`}>
      <div className="acs-card-main">
        <span className={`acc-class-code acs-card-badge ${tone}`}>{badge}</span>
        <div className="acs-card-body">
          <div className="acs-card-head">
            <h4>{title}</h4>
            {pill ?? (onToggle ? (
              <label className={`acs-card-switch${active ? ' is-on' : ''}`} title={t(active ? 'statusTurnOff' : 'statusTurnOn')}>
                <span>{active ? t('active') : t('inactive')}</span>
                <Toggle size="sm" checked={active} loading={toggling} disabled={!canEdit || toggling} onChange={onToggle} />
              </label>
            ) : <StatusPill active={active} />)}
          </div>
          {subtitle && <p className="acs-card-sub">{subtitle}</p>}
          {meta && <div className="acs-card-meta">{meta}</div>}
        </div>
        {aside && <div className="acs-card-aside">{aside}</div>}
        {onEdit && (
          <button type="button" className="acc-class-edit acs-card-edit" disabled={!canEdit}
            aria-label={t('edit')} title={t('edit')} onClick={onEdit}
          >
            <i className="fa-solid fa-pen" />
          </button>
        )}
      </div>
      {actions && <div className="acs-card-foot">{actions}</div>}
    </article>
  );
};

/** chip ນ້ອຍໃນແຖວ meta ຂອງບັດ */
export const MetaChip = ({ icon, children, tone }: { icon?: string; children: ReactNode; tone?: string }) => (
  <span className={`acs-chip${tone ? ` is-${tone}` : ''}`}>
    {icon && <i className={`fa-solid ${icon}`} />} {children}
  </span>
);

/**
 * ກອບຟອມ popup ມາດຕະຖານ — ຫົວ (ໄອຄອນ + ຫົວຂໍ້ + ຄຳແນະນຳ), ເນື້ອໃນ, ທ້າຍ (ຍົກເລີກ / ບັນທຶກ).
 * ເນື້ອໃນແບ່ງກຸ່ມດ້ວຍ <FormSection> ທີ່ເປັນຕາລາງ 2 ຖັນ
 */
export const SettingModal = ({ title, hint, icon, saving, onClose, onSubmit, children, wide, compact, className, submit, closeLabel, keyboard = true, resultOnly, noFields, onDelete, secondary }: {
  title: string;
  hint?: string;
  icon: string;
  saving?: boolean;
  onClose: () => void;
  onSubmit: () => void;
  children: ReactNode;
  wide?: boolean;
  /** ຟອມນ້ອຍ 1–2 ຊ່ອງ (ເຊັ່ນ ຍົກເລີກລະຫັດຜ່ານເມນູ) — ແຄບລົງ, ຖັນດຽວ, ບໍ່ມີໝາຍເຫດ * */
  compact?: boolean;
  /** class ເພີ່ມຂອງ modal — ເຊັ່ນ ກຳນົດຄວາມກວ້າງເອງ (--rs-modal-size) */
  className?: string;
  /** ປຸ່ມຢືນຢັນແທນ "ບັນທຶກ" — ເຊັ່ນ ອະນຸມັດ / ປະຕິເສດ (danger = ສີແດງ, disabled = ກົດບໍ່ໄດ້ ເມື່ອບໍ່ມີຫຍັງໃຫ້ເຮັດ) */
  submit?: { label: string; icon?: string; danger?: boolean; disabled?: boolean };
  /** ຄຳໃນປຸ່ມປິດ ແທນ "ຍົກເລີກ" — ເມື່ອການກະທຳເອງກໍ່ຊື່ວ່າ "ຍົກເລີກ…" (ກັນສັບສົນ) */
  closeLabel?: string;
  /** false = Esc ບໍ່ປິດກ່ອງ — ຟອມຍາວທີ່ມີ dropdown (Esc ປິດ dropdown ແລ້ວປິດກ່ອງນຳ ຂໍ້ມູນທີ່ປ້ອນຫາຍ) */
  keyboard?: boolean;
  /** ກ່ອງສະແດງຜົນ (ບັນທຶກແລ້ວ) — ມີແຕ່ປຸ່ມ submit (ເຊັ່ນ "ປິດ"), ບໍ່ມີ "ຍົກເລີກ" ແລະ ໝາຍເຫດ * */
  resultOnly?: boolean;
  /** ກ່ອງທີ່ບໍ່ມີຊ່ອງປ້ອນ (ເຊັ່ນ ສະແດງແຜນກ່ອນນຳເຂົ້າ) — ບໍ່ສະແດງໝາຍເຫດ * */
  noFields?: boolean;
  /** ປຸ່ມ "ລຶບ" ຢູ່ຊ້າຍສຸດຂອງແຖວລຸ່ມ (ຄືຟອມປະເພດບັນຊີ) — ບໍ່ສົ່ງ = ບໍ່ມີ */
  onDelete?: () => void;
  /** ປຸ່ມບັນທຶກທີສອງ ຂ້າງປຸ່ມຫຼັກ — ເຊັ່ນ "ເກັບຮ່າງ" ຄູ່ກັບ "ສົ່ງ" */
  secondary?: { label: string; icon: string; onClick: () => void };
}) => {
  const t = useT();
  return (
    <Modal open onClose={onClose} keyboard={keyboard} size="md" className={`acc-book-modal acs-modal${wide ? ' is-wide' : ''}${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`}>
      <Modal.Header>
        <div className="acc-book-modal-head">
          <span className="acc-book-modal-icon"><i className={`fa-solid ${icon}`} /></span>
          <span>
            <Modal.Title>{title}</Modal.Title>
            {hint && <small>{hint}</small>}
          </span>
        </div>
      </Modal.Header>
      <Modal.Body>
        <div className="acc-book-main">{children}</div>
      </Modal.Body>
      <Modal.Footer>
        {onDelete && (
          <Button appearance="default" className="acc-book-btn is-delete" disabled={saving} onClick={onDelete}>
            <i className="fa-solid fa-trash" /> {t('delete')}
          </Button>
        )}
        {resultOnly ? <span className="acc-book-footnote" /> : (
          <>
            <span className="acc-book-footnote">{!noFields && <><span className="text-danger">*</span> {t('requiredFieldsNote')}</>}</span>
            <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{closeLabel ?? t('cancel')}</Button>
          </>
        )}
        {secondary && (
          <Button appearance="default" className="acc-book-btn is-second" disabled={saving} onClick={secondary.onClick}>
            <i className={`fa-solid ${secondary.icon}`} /> {secondary.label}
          </Button>
        )}
        <Button appearance="primary" className={`acc-book-btn is-save${submit?.danger ? ' is-danger' : ''}`} loading={saving} disabled={submit?.disabled} onClick={onSubmit}>
          <i className={`fa-solid ${submit?.icon ?? 'fa-check'}`} /> {submit?.label ?? t('save')}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

/**
 * ຂໍເຫດຜົນກ່ອນເຮັດ (ສົ່ງຄືນ / ບໍ່ຢືນຢັນ / ປະຕິເສດ) — ກ່ອງນ້ອຍ: ສະຫຼຸບ (summary) + ຊ່ອງເຫດຜົນ (ຕ້ອງປ້ອນ).
 * onSubmit ຄືນ true = ສຳເລັດ (ປິດກ່ອງ)
 */
export const ReasonModal = ({ title, hint, icon = 'fa-rotate-left', label, submitLabel, closeLabel, danger = true, summary, presets, onClose, onSubmit }: {
  title: string;
  hint?: string;
  icon?: string;
  label: string;
  submitLabel: string;
  closeLabel?: string;
  danger?: boolean;
  summary?: ReactNode;
  /** ເຫດຜົນທີ່ພົບເລື້ອຍ (ຂໍ້ຄວາມທີ່ແປແລ້ວ) — ກົດ = ໃສ່ໃນຊ່ອງ, ແກ້ຕໍ່ໄດ້ */
  presets?: string[];
  onClose: () => void;
  onSubmit: (note: string) => Promise<boolean>;
}) => {
  const t = useT();
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (!note.trim()) return;
    setSaving(true);
    const ok = await onSubmit(note.trim()).finally(() => setSaving(false));
    if (ok) onClose();
  };
  return (
    <SettingModal title={title} hint={hint} icon={icon} saving={saving} onClose={onClose} onSubmit={submit} compact closeLabel={closeLabel}
      submit={{ label: submitLabel, icon, danger, disabled: !note.trim() }}
    >
      <Form fluid>
        <div className="acs-reason">
          {summary}
          <Form.Group>
            <Form.ControlLabel>{label}<span className="text-danger">*</span></Form.ControlLabel>
            {!!presets?.length && (
              <div className="acs-reason-presets">
                {presets.map((preset) => (
                  <button key={preset} type="button" className={`acs-reason-preset${note.trim() === preset ? ' is-on' : ''}`} onClick={() => setNote(preset)}>
                    {preset}
                  </button>
                ))}
              </div>
            )}
            <Input as="textarea" rows={3} value={note} onChange={setNote} maxLength={255} autoFocus placeholder={t('reasonPlaceholder')} />
          </Form.Group>
        </div>
      </Form>
    </SettingModal>
  );
};

/**
 * ແຖວທີ່ມີສະວິດ ເປີດ/ປິດ — ກົດບ່ອນໃດໃນແຖວກໍ່ສະຫຼັບ. ບໍ່ໃຊ້ <label> ຫໍ່ ເພາະ Toggle ຂອງ rsuite ເອງເປັນ label:
 * label ຊ້ອນກັນ = ກົດທີ່ສະວິດແລ້ວສະຫຼັບ 2 ເທື່ອ (ຄືບໍ່ໄດ້ກົດ). end = ສະວິດຢູ່ທ້າຍແຖວ
 */
export const SwitchRow = ({ checked, onChange, className, children, label, end, size }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
  children: ReactNode;
  label?: string;
  end?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) => {
  const toggle = <Toggle size={size} checked={checked} onChange={onChange} aria-label={label} />;
  return (
    <div role="group" className={className} onClick={(e) => !(e.target as HTMLElement).closest('.rs-toggle') && onChange(!checked)}>
      {!end && toggle}
      {children}
      {end && toggle}
    </div>
  );
};

/** ກຸ່ມຊ່ອງໃນຟອມ — ຫົວຂໍ້ນ້ອຍ + ຕາລາງ 2 ຖັນ (ລູກທີ່ມີ class "is-wide" ກວ້າງເຕັມແຖວ) */
export const FormSection = ({ title, note, children }: { title?: string; note?: ReactNode; children: ReactNode }) => (
  <section className="acc-book-group">
    {title && (
      <header>
        <span>{title}</span>
        {note && <em>{note}</em>}
      </header>
    )}
    <div className="acc-book-grid">{children}</div>
  </section>
);

/**
 * ຂັ້ນຕອນຂອງຟອມແບບບັດ (ໃຊ້ໃນ modal ".acc-book-modal.is-steps") — ເລກຂັ້ນ (ກາຍເປັນ ✓ ເມື່ອປ້ອນຄົບ)
 * + ຫົວຂໍ້ + ຄຳແນະນຳ, ແລ້ວຕາລາງ 2 ຖັນ ທີ່ທຸກຊ່ອງກວ້າງ ແລະ ສູງເທົ່າກັນ.
 * onToggle = ພັບໄດ້ (ຂໍ້ມູນບໍ່ບັງຄັບ): ກົດຫົວຂໍ້ເພື່ອເປີດ/ປິດ, ຕອນພັບສະແດງ summary ແທນຄຳແນະນຳ
 */
export const FormStep = ({ no, done, title, hint, note, children, collapsed, onToggle, summary }: {
  no: number;
  done?: boolean;
  title: string;
  hint?: string;
  note?: ReactNode;
  children: ReactNode;
  collapsed?: boolean;
  onToggle?: () => void;
  summary?: ReactNode;
}) => (
  <section className={`acc-book-step${done ? ' is-done' : ''}${onToggle ? ' is-collapsible' : ''}${collapsed ? ' is-collapsed' : ''}`}>
    <header
      {...(onToggle ? { role: 'button', tabIndex: 0, 'aria-expanded': !collapsed, onClick: onToggle, onKeyDown: (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onToggle()) } : {})}
    >
      <span className="acc-book-step-no">{done ? <i className="fa-solid fa-check" /> : no}</span>
      <span className="acc-book-step-title">
        <b>{title}</b>
        {collapsed && summary ? <small className="acc-book-step-summary">{summary}</small> : hint && <small>{hint}</small>}
      </span>
      {note && <em>{note}</em>}
      {onToggle && <i className={`fa-solid fa-chevron-${collapsed ? 'down' : 'up'} acc-book-step-chevron`} />}
    </header>
    {!collapsed && <div className="acc-book-grid">{children}</div>}
  </section>
);

/** Form.Control ກິນ prop `locale` ໄວ້ (rsuite useCustom) ຈຶ່ງຕ້ອງສົ່ງຜ່ານຊື່ອື່ນ ບໍ່ດັ່ງນັ້ນຄຳໃນ picker ຈະເປັນພາສາອັງກິດ */
const LocalizedPicker = ({ pickerLocale, ...rest }: Record<string, any>) => (
  <SelectPicker data={[]} {...rest} locale={pickerLocale} />
);

/**
 * ລະຫັດທີ່ລະບົບອອກໃຫ້ (ອ່ານຢ່າງດຽວ) — ຕອນເພີ່ມ: ລະຫັດທີ່ຈະໄດ້ (✨), ຕອນແກ້ໄຂ: ລັອກ (🔒).
 * ໃຊ້ຮ່ວມ: ປະເພດບັນຊີ (1011), ບັນຊີເງິນຄັງ (10211). compact = ຊ່ອງແຄບ (ຄູ່ກັບຊື່ໃນ .acs-code-name) — ຄຳອະທິບາຍເປັນ tooltip
 */
export const AutoCodeField = ({ label, code, locked, tone = '', autoText, lockedText, className = '', compact }: {
  label: string;
  code: string | null | undefined;
  locked: boolean;
  tone?: string;
  autoText: string;
  lockedText: string;
  className?: string;
  compact?: boolean;
}) => (
  <div className={`rs-form-group ${className}`}>
    <label className="form-label">{label}</label>
    <div className={`acc-book-code-field acc-tone ${tone}${code ? '' : ' is-empty'}`} title={compact ? (locked ? lockedText : autoText) : undefined}>
      <i className={`fa-solid ${locked ? 'fa-lock' : 'fa-wand-magic-sparkles'}`} />
      <b>{code || '—'}</b>
      {!compact && <small>{locked ? lockedText : autoText}</small>}
    </div>
  </div>
);

/** SelectPicker ໃນຟອມ — ຂຽນ Form.Group ເອງ ເພາະ InputField ບໍ່ສົ່ງ renderOption/renderValue ຕໍ່ */
export const PickerField = ({ name, label, data, required = true, className, locale, ...rest }: {
  name: string;
  label: string;
  data: Record<string, any>[];
  required?: boolean;
  className?: string;
} & Record<string, any>) => {
  const t = useT();
  return (
    <Form.Group controlId={`${name}-1`} className={className}>
      <Form.Label className="form-label">
        {label}
        {required && <span className="text-danger">*</span>}
      </Form.Label>
      <Form.Control name={name} accepter={LocalizedPicker} data={data as any[]} block popupClassName="acc-book-menu"
        pickerLocale={{ searchPlaceholder: t('search'), ...locale }} {...rest} />
    </Form.Group>
  );
};

/** ໝວດ / ປະເພດບັນຊີ ໃນ PickerField — ກ່ອງລະຫັດ (ສີຕາມໝວດ) + ຊື່ + ປ້າຍທ້າຍ; item ຕ້ອງມີ code, name, tone, cur? */
export const codeLabel = (_: unknown, item: any) => item && (
  <span className={`acc-book-opt acc-tone ${item.tone}`}>
    <b>{item.code}</b>
    <span>{item.name}</span>
    {item.cur && <em>{item.cur}</em>}
  </span>
);

/** ຊ່ອງສະຖານະໃນຟອມ — ສູງເທົ່າ input ເພື່ອໃຫ້ຮຽງກັບຊ່ອງອື່ນໃນແຖວດຽວກັນ */
export const ToggleField = ({ label, checked, onChange, onText, offText }: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  onText: string;
  offText: string;
}) => (
  <div className="rs-form-group">
    <label className="form-label">{label}</label>
    <div className={`acs-toggle-field${checked ? ' is-on' : ''}`}>
      <Toggle checked={checked} onChange={onChange} />
      <span>{checked ? onText : offText}</span>
    </div>
  </div>
);

export type Choice<T extends string | number> = { value: T; label: string; icon?: string; hint?: string };

/**
 * ຕົວເລືອກແບບກ່ອງ (ແທນ dropdown ເມື່ອມີ 2–6 ທາງເລືອກ) — ຢູ່ແຖວດຽວສະເໝີ ບໍ່ພໍກໍ່ເລື່ອນຂ້າງ (.acs-tiles).
 * ລໍ້ເມົາຂຶ້ນ-ລົງ ເລື່ອນແຖວໄປຂ້າງໃຫ້ ຈົນສຸດທາງຈຶ່ງປ່ອຍໃຫ້ຟອມເລື່ອນຕໍ່; ອັນທີ່ເລືອກຢູ່ຖືກເລື່ອນມາໃຫ້ເຫັນສະເໝີ
 */
export const ChoiceTiles = <T extends string | number>({ label, value, options, onChange, disabled, className = '' }: {
  label: string;
  value: T;
  options: Choice<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) => {
  const rowRef = useRef<HTMLDivElement>(null);

  // React ລົງທະບຽນ onWheel ແບບ passive (preventDefault ບໍ່ໄດ້) — ຈຶ່ງຜູກ listener ເອງ
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const onWheel = (event: WheelEvent) => {
      // trackpad ເລື່ອນຂ້າງຢູ່ແລ້ວ — ປ່ອຍໃຫ້ browser ເຮັດເອງ
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const max = row.scrollWidth - row.clientWidth;
      if (max <= 0) return;
      const atEdge = event.deltaY < 0 ? row.scrollLeft <= 0 : row.scrollLeft >= max - 1;
      if (atEdge) return;
      event.preventDefault();
      row.scrollLeft = Math.max(0, Math.min(max, row.scrollLeft + event.deltaY));
    };
    // ມີຕົວເລືອກເຊື່ອງຢູ່ຊ້າຍ/ຂວາ → data-more ໃຫ້ CSS ຈາງຂອບດ້ານນັ້ນ (macOS ເຊື່ອງ scrollbar ໄວ້)
    const markMore = () => {
      const max = row.scrollWidth - row.clientWidth;
      row.dataset.more = [row.scrollLeft > 1 && 'start', row.scrollLeft < max - 1 && 'end'].filter(Boolean).join(' ');
    };
    const resize = new ResizeObserver(markMore);
    resize.observe(row);
    row.addEventListener('scroll', markMore, { passive: true });
    row.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      resize.disconnect();
      row.removeEventListener('scroll', markMore);
      row.removeEventListener('wheel', onWheel);
    };
  }, []);

  // ເປີດຟອມແກ້ໄຂ / ປ່ຽນຄ່າ — ເລື່ອນອັນທີ່ເລືອກມາໃຫ້ເຫັນ (ຂອບຊ້າຍ-ຂວາເທົ່ານັ້ນ ບໍ່ເລື່ອນຟອມ)
  useEffect(() => {
    const row = rowRef.current;
    const active = row?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!row || !active) return;
    const box = row.getBoundingClientRect();
    const tile = active.getBoundingClientRect();
    if (tile.left < box.left) row.scrollLeft -= box.left - tile.left + 8;
    else if (tile.right > box.right) row.scrollLeft += tile.right - box.right + 8;
  }, [value]);

  return (
    <div className={`rs-form-group ${className}`}>
      <label className="form-label">{label}</label>
      <div ref={rowRef} className="acs-tiles" role="radiogroup">
        {options.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value}
            className={value === o.value ? 'is-active' : ''} disabled={disabled} onClick={() => onChange(o.value)}
          >
            {o.icon && <i className={`fa-solid ${o.icon}`} />}
            <span>
              <b>{o.label}</b>
              {o.hint && <small>{o.hint}</small>}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};

/**
 * ປຸ່ມຄຳສັ່ງ — ຄ່າເລີ່ມຕົ້ນເປັນໄອຄອນຢ່າງດຽວ (ຕາຕະລາງ, ບັດສະກຸນເງິນ);
 * text = ສະແດງຂໍ້ຄວາມນຳ ສຳລັບແຖວລຸ່ມຂອງ SettingCard
 */
export const CardAction = ({ icon, label, onClick, disabled, tone, text }: {
  icon: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'danger' | 'accent';
  text?: boolean;
}) => (
  <button type="button" className={`acc-class-edit acs-action${tone ? ` is-${tone}` : ''}${text ? ' is-text' : ''}`}
    disabled={disabled} aria-label={label} title={label} onClick={onClick}
  >
    <i className={`fa-solid ${icon}`} />
    {text && <span>{label}</span>}
  </button>
);
