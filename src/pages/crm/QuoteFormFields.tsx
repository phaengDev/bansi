import { lazy, Suspense, useMemo, useRef, useState, type ReactNode } from 'react';
import { DatePicker, Input, NumberInput, SelectPicker, type PickerHandle } from 'rsuite';
import moment from 'moment';
import { CurrencyPicker } from '../../components/Elements/CurrencyPicker';
import { canCreate, canEdit } from '../../utils/localStorage';
import { useEmployees, type EmployeeOption, type OptionOf } from '../../utils/selectOption';
import { useT } from '../../context/LanguageContext';
import { amountFormatter } from '../account/gl/glKit';
import { AR, usePartners, type Partner } from '../account/arap/arapApi';
import PartnerPicker from '../account/arap/PartnerPicker';
import PartnerLogo from '../account/arap/PartnerLogo';
import { useMyEmployee } from '../account/accountMenus';
import { employeeLabel } from '../hr/hrKit';
import {
  PROJECT_CLOSED, QUOTE_FOLLOWING, docTypeName, firstStage, personName, stageName, useCrmDocTypes, useCrmTeams, type CrmProject, type DocType, type Quote, type QuoteTeam,
} from './crmApi';
import { DocLabel, Money, PersonChip, ProjectBadge, TeamBadge } from './crmKit';
import { validBeforeDate, type QuoteDraft } from './quoteDraft';

const DocTypesDialog = lazy(() => import('./DocTypesDialog'));

/** ໃຊ້ໄດ້ຈັກມື້ (ປຸ່ມດ່ວນ) */
const VALID_DAYS = [7, 15, 30, 60];
type ProjectOption = { value: number; label: string; project: CrmProject };
type DocOption = { value: number; label: string; doc: DocType };
type TeamOption = { value: number; label: string; team: Pick<QuoteTeam, 'name' | 'color' | 'status'> };

/** 1 ແຖວຂອງຟອມ: ຊື່ຊ່ອງ + ຄ່າ (ອ່ານຢ່າງດຽວ = read ແທນຊ່ອງປ້ອນ) */
const Row = ({ label, required, read, readOnly, children, hint }: {
  label: string;
  required?: boolean;
  readOnly: boolean;
  /** ຄ່າຕອນອ່ານຢ່າງດຽວ (ໃບທີ່ປິດແລ້ວ / ບໍ່ມີສິດແກ້) */
  read: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
}) => (
  <div className={`crm-row${readOnly ? ' is-read' : ''}`}>
    <label>{label}{required && !readOnly && <span className="text-danger"> *</span>}</label>
    <div>
      {readOnly ? <span className="crm-read">{read || '—'}</span> : children}
      {!readOnly && hint}
    </div>
  </div>
);

/**
 * ຂໍ້ມູນຂອງໃບ — ແກ້ໃນບ່ອນໄດ້ເລີຍ (ບໍ່ມີໂໝດ "ແກ້ໄຂ" ແຍກ): ຫົວຂໍ້ໃຫຍ່ + ມູນຄ່າ, ແລ້ວ 2 ຖັນ (ລູກຄ້າ / ຜູ້ຕິດຕໍ່ — ໂປຣເຈັກ / ຜູ້ຮັບຜິດຊອບ / ທີມ / ວັນທີ).
 * ໃບທີ່ປິດແລ້ວ ຫຼື ບໍ່ມີສິດ = ອ່ານຢ່າງດຽວ. ທີມທີ່ຍັງບໍ່ໄດ້ເລືອກ (ໃບໃໝ່) = ທີມທຳອິດຂອງຜູ້ຮັບຜິດຊອບ (ຄືກັບ api — defaultTeamOf)
 */
const QuoteFormFields = ({ draft, onChange, quote, projects, checked, readOnly, onDocTypesSaved }: {
  draft: QuoteDraft;
  onChange: (patch: Partial<QuoteDraft>) => void;
  quote: Quote | null;
  projects: CrmProject[];
  checked: boolean;
  readOnly: boolean;
  /** ແກ້ລາຍການປະເພດເອກະສານແລ້ວ — ຊື່ໃນທໍ່ການຂາຍປ່ຽນຕາມ */
  onDocTypesSaved: () => void;
}) => {
  const t = useT();
  const { rows: partners, reload: reloadPartners } = usePartners();
  const employees = useEmployees();
  const me = useMyEmployee();
  const ownerId = draft.ownerId === undefined ? (me?._uuid ?? null) : draft.ownerId;
  const { data: teamData } = useCrmTeams();
  const teams = useMemo(() => teamData?.data ?? [], [teamData]);
  /** ທີມຂອງຜູ້ຮັບຜິດຊອບ (ຫົວໜ້າ ຫຼື ສະມາຊິກ) — id ນ້ອຍສຸດກ່ອນ ຄືກັບ api */
  const autoTeam = useMemo(() => (ownerId
    ? [...teams].sort((a, b) => a._uuid - b._uuid).find((tm) => tm.leader_id === ownerId || tm.members.some((m) => m.employee_id === ownerId))?._uuid ?? null
    : null), [teams, ownerId]);
  const teamId = draft.teamId === undefined ? autoTeam : draft.teamId;
  const teamOptions = useMemo(() => {
    const list: TeamOption[] = teams.map((tm) => ({ value: tm._uuid, label: tm.name, team: tm }));
    // ທີມທີ່ປິດແລ້ວຂອງໃບເດີມ — ຍັງສະແດງ / ຮັກສາໄວ້ໄດ້
    if (quote?.team && !list.some((o) => o.value === quote.team!._uuid)) list.push({ value: quote.team._uuid, label: quote.team.name, team: quote.team });
    return list;
  }, [teams, quote]);
  const ownerOptions = useMemo(() => {
    const list = employees.map((e) => ({ value: e._uuid, label: e.label, employee: e }));
    // ຜູ້ຮັບຜິດຊອບເດີມທີ່ລາອອກແລ້ວ ຍັງສະແດງ
    if (quote?.owner && !list.some((o) => o.value === quote.owner!.employee_id)) {
      const o = quote.owner;
      const label = `${o.emp_code} ${personName(o)}`;
      const employee: OptionOf<EmployeeOption> = { _uuid: o.employee_id, emp_code: o.emp_code, first_name: o.first_name, last_name: o.last_name, profile_url: o.profile_url, department: null, user_id: null, label, value: o.employee_id };
      list.push({ value: o.employee_id, label, employee });
    }
    return list;
  }, [employees, quote]);

  // ປ່ຽນລູກຄ້າ: ຊ່ອງຜູ້ຕິດຕໍ່ທີ່ວ່າງ ຫຼື ຍັງເປັນຂອງລູກຄ້າເກົ່າ → ເອົາຂອງລູກຄ້າໃໝ່ (ທີ່ພິມເອງບໍ່ແຕະ)
  const pickPartner = (id: number | null, picked: Partner | null) => {
    const before = partners.find((p) => p._uuid === draft.partnerId);
    const swap = (current: string, old: string | null | undefined, next: string | null | undefined) =>
      (!current.trim() || current === (old ?? '') ? next ?? '' : current);
    onChange({
      partnerId: id,
      contactName: swap(draft.contactName, before?.contact_person, picked?.contact_person),
      contactPhone: swap(draft.contactPhone, before?.phone, picked?.phone),
      contactEmail: swap(draft.contactEmail, before?.email, picked?.email),
    });
  };

  // ໂປຣເຈັກທີ່ປິດແລ້ວ ເລືອກໃຫ້ໃບອື່ນບໍ່ໄດ້ — ແຕ່ຂອງໃບເດີມຍັງສະແດງ
  const projectId = draft.projectId ?? projects.find((p) => p.is_default)?._uuid ?? null;
  const projectOptions: ProjectOption[] = projects.filter((p) => p.status !== PROJECT_CLOSED || p._uuid === quote?.project_id)
    .map((p) => ({ value: p._uuid, label: p.name, project: p }));
  /** ປ່ຽນໂປຣເຈັກຂອງໃບທີ່ບັນທຶກແລ້ວ: ຂັ້ນທີ່ໃບຈະໄປຢູ່ (ປະເພດດຽວກັນ — ຄືກັບ changeProject ຂອງ api) */
  const nextProject = quote && projectId !== quote.project_id ? projects.find((p) => p._uuid === projectId) : null;
  const movedTo = nextProject ? firstStage(nextProject, quote!.status) ?? firstStage(nextProject, QUOTE_FOLLOWING) : null;

  const validDays = draft.validUntil ? moment(draft.validUntil).startOf('day').diff(moment(draft.quoteDate).startOf('day'), 'days') : null;
  const validBad = validBeforeDate(draft);
  const phone = draft.contactPhone.trim();
  const email = draft.contactEmail.trim();

  // ປະເພດເອກະສານຂອງບໍລິສັດ; ອັນທີ່ລຶບແລ້ວຂອງໃບເດີມ ຍັງສະແດງ / ຮັກສາໄວ້ໄດ້
  const { data: docData, reload: reloadDocs } = useCrmDocTypes();
  const [editingDocs, setEditingDocs] = useState(false);
  const docPicker = useRef<PickerHandle>(null);
  const docOptions = useMemo(() => {
    const list: DocOption[] = (docData?.data ?? []).map((d) => ({ value: d._uuid, label: docTypeName(d, t), doc: d }));
    if (quote?.doc && !list.some((o) => o.value === quote.doc!._uuid)) list.push({ value: quote.doc._uuid, label: docTypeName(quote.doc, t), doc: quote.doc });
    return list;
  }, [docData, quote, t]);
  const docTypeId = draft.docTypeId ?? (quote ? quote.doc_type_id : docOptions[0]?.value) ?? null;
  const onDocsSaved = (types: DocType[], added: DocType | null) => {
    void reloadDocs();
    onDocTypesSaved();
    if (added) onChange({ docTypeId: added._uuid });
    // ອັນທີ່ເລືອກໄວ້ຖືກລຶບ = ກັບໄປອັນເດີມຂອງໃບ / ອັນທຳອິດ
    else if (draft.docTypeId && draft.docTypeId !== quote?.doc_type_id && !types.some((d) => d._uuid === draft.docTypeId)) onChange({ docTypeId: quote?.doc_type_id ?? null });
  };

  return (
    <div className="crm-fields">
      <div className="crm-fields-top">
        <span className="crm-doc-no">{quote?.quote_no ?? t('crmNewDoc')}</span>
        {readOnly ? <span className="crm-doc-type"><DocLabel doc={quote?.doc} /></span> : (
          <SelectPicker ref={docPicker} className="crm-doc-type" size="sm" cleanable={false} searchable={docOptions.length > 8} value={docTypeId} onChange={(v) => v && onChange({ docTypeId: Number(v) })}
            aria-label={t('crmDocType')} placeholder={t('crmDocType')} data={docOptions} popupClassName="acc-book-menu"
            renderOption={(_label: unknown, item: unknown) => <DocLabel doc={(item as DocOption).doc} />}
            renderValue={(_value, item) => <DocLabel doc={(item as DocOption | undefined)?.doc} />}
            renderExtraFooter={docData?.can_manage && canCreate && canEdit ? () => (
              <button type="button" className="acc-sub-create" onClick={() => { docPicker.current?.close?.(); setEditingDocs(true); }}><i className="fa-solid fa-pen" /> {t('crmDocTypesEdit')}</button>
            ) : undefined}
          />
        )}
        {editingDocs && <Suspense fallback={null}><DocTypesDialog onClose={() => setEditingDocs(false)} onSaved={onDocsSaved} /></Suspense>}
      </div>

      {readOnly ? <h1 className="crm-title">{draft.title}</h1> : (
        <Input className={`crm-title${checked && !draft.title.trim() ? ' has-error' : ''}`} value={draft.title} onChange={(v) => onChange({ title: v })} maxLength={255}
          placeholder={t('crmQuoteTitlePlaceholder')} aria-label={t('crmQuoteTitle')} autoFocus={!quote}
        />
      )}

      <div className="crm-amount">
        {readOnly ? <Money value={quote?.total} currency={quote?.currency?.name ?? 'LAK'} /> : (
          <>
            <NumberInput value={draft.total ?? ''} min={0} controls={false} formatter={amountFormatter} placeholder="0" aria-label={t('crmAmount')}
              onChange={(v) => onChange({ total: v === '' || v === null ? null : Number(v) })}
            />
            <CurrencyPicker value={draft.currencyId} placeholder="LAK" onChange={(v) => onChange({ currencyId: v })} />
          </>
        )}
        <small>{t('crmAmount')}</small>
      </div>

      <div className="crm-groups">
        <div>
          <Row label={t('crmCustomer')} required readOnly={readOnly}
            read={quote?.partner && <><PartnerLogo url={quote.partner.logo_url} name={quote.partner.name} size="xs" /> <b>{quote.partner.name}</b> <small className="crm-muted">{quote.partner.partner_code}</small></>}
          >
            <PartnerPicker kind={AR} partners={partners} reload={reloadPartners} value={draft.partnerId} onChange={pickPartner} keepCurrent
              invalid={checked && !draft.partnerId} placeholder={t('crmPickCustomer')}
            />
          </Row>
          <Row label={t('crmContact')} readOnly={readOnly} read={draft.contactName}>
            <Input value={draft.contactName} onChange={(v) => onChange({ contactName: v })} maxLength={150} placeholder={t('crmContactName')} />
          </Row>
          <Row label={t('crmPhone')} readOnly={readOnly} read={phone && <a href={`tel:${phone}`}><i className="fa-solid fa-phone" /> {phone}</a>}>
            <span className="crm-linked">
              <Input value={draft.contactPhone} onChange={(v) => onChange({ contactPhone: v })} maxLength={50} inputMode="tel" placeholder={t('crmContactPhone')} />
              {phone && <a href={`tel:${phone}`} title={t('crmKindCall')} aria-label={t('crmKindCall')}><i className="fa-solid fa-phone" /></a>}
            </span>
          </Row>
          <Row label={t('crmEmail')} readOnly={readOnly} read={email && <a href={`mailto:${email}`}><i className="fa-solid fa-envelope" /> {email}</a>}>
            <span className="crm-linked">
              <Input value={draft.contactEmail} onChange={(v) => onChange({ contactEmail: v })} maxLength={150} type="email" placeholder={t('crmContactEmail')} />
              {email && <a href={`mailto:${email}`} title={t('crmKindEmail')} aria-label={t('crmKindEmail')}><i className="fa-solid fa-envelope" /></a>}
            </span>
          </Row>
        </div>
        <div>
          <Row label={t('taskProject')} readOnly={readOnly} read={<ProjectBadge project={quote?.project} />}
            hint={movedTo && <small className="crm-row-hint">{t('crmProjectMoveHint').replace('{s}', stageName(movedTo, movedTo.status, t))}</small>}
          >
            <SelectPicker block cleanable={false} data={projectOptions} value={projectId} onChange={(v) => v && onChange({ projectId: Number(v), stageId: null })} placeholder={t('taskProject')}
              searchable={projectOptions.length > 8} popupClassName="acc-book-menu"
              renderOption={(_label: unknown, item: unknown) => <ProjectBadge project={(item as ProjectOption).project} />}
              renderValue={(_value, item) => <ProjectBadge project={(item as ProjectOption | undefined)?.project} />}
            />
          </Row>
          <Row label={t('crmOwner')} readOnly={readOnly} read={<PersonChip person={quote?.owner} empty={t('crmNoOwner')} />}>
            <SelectPicker block data={ownerOptions} value={ownerId} onChange={(v) => onChange({ ownerId: (v as number | null) ?? null })} placeholder={t('crmOwnerPlaceholder')}
              renderOption={employeeLabel} renderValue={employeeLabel} popupClassName="acc-book-menu"
            />
          </Row>
          <Row label={t('crmTeam')} readOnly={readOnly} read={<TeamBadge team={quote?.team} showNone />}
            hint={draft.teamId === undefined && autoTeam ? <small className="crm-row-hint">{t('crmTeamAutoHint')}</small> : null}
          >
            <SelectPicker block data={teamOptions} value={teamId} onChange={(v) => onChange({ teamId: (v as number | null) ?? null })}
              placeholder={t(teams.length ? 'crmNoTeam' : 'crmNoTeamsYet')} searchable={teamOptions.length > 8} popupClassName="acc-book-menu"
              renderOption={(_label: unknown, item: unknown) => <TeamBadge team={(item as TeamOption).team} />}
              renderValue={(_value, item) => <TeamBadge team={(item as TeamOption | undefined)?.team} />}
            />
          </Row>
          <Row label={t('crmQuoteDate')} required readOnly={readOnly} read={moment(draft.quoteDate).format('DD/MM/YYYY')}>
            <DatePicker value={draft.quoteDate} onChange={(d) => d && onChange({ quoteDate: d })} format="dd/MM/yyyy" cleanable={false} block oneTap />
          </Row>
          <Row label={t('crmValidUntil')} readOnly={readOnly} read={draft.validUntil && moment(draft.validUntil).format('DD/MM/YYYY')}
            hint={(
              <>
                <div className="crm-chips is-small" role="group" aria-label={t('crmValidUntil')}>
                  {VALID_DAYS.map((n) => (
                    <button key={n} type="button" className={validDays === n ? 'is-active' : ''} onClick={() => onChange({ validUntil: moment(draft.quoteDate).add(n, 'days').toDate() })}>
                      {n} {t('days')}
                    </button>
                  ))}
                </div>
                {validBad && <p className="crm-row-error"><i className="fa-solid fa-triangle-exclamation" /> {t('crmValidBeforeDate')}</p>}
              </>
            )}
          >
            <DatePicker value={draft.validUntil} onChange={(d) => onChange({ validUntil: d })} format="dd/MM/yyyy" block oneTap
              shouldDisableDate={(d) => moment(d).isBefore(moment(draft.quoteDate), 'day')} className={validBad ? 'has-error' : ''}
            />
          </Row>
        </div>
      </div>
    </div>
  );
};

export default QuoteFormFields;
