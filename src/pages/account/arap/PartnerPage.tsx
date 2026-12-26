import { useState } from 'react';
import { canCreate, canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { ListState, MetaChip, SettingCard, SettingToolbar } from '../setting/settingKit';
import { useStatusToggle } from '../setting/settingApi';
import { money } from '../gl/glApi';
import { GlNotReady } from '../gl/glKit';
import { AR, KINDS, isPartnerOf, usePartners, type Kind, type Partner } from './arapApi';
import { PartnerForm } from './PartnerForm';
import PartnerLogo from './PartnerLogo';

/** ລາຍຊື່ລູກຄ້າ (AR) / ຜູ້ສະໜອງ (AP) ພ້ອມຍອດຄ້າງ ແລະ ເກີນກຳນົດ */
const PartnerPage = ({ kind, onStatement }: { kind: Kind; onStatement: (partner: Partner) => void }) => {
  const t = useT();
  const cfg = KINDS[kind];
  const { rows, loading, notReady, reload } = usePartners();
  const statusToggle = useStatusToggle('/partner', reload);
  const [keyword, setKeyword] = useState('');
  const [editing, setEditing] = useState<Partner | null | undefined>(undefined);

  if (notReady) return <GlNotReady />;

  const mine = rows.filter((p) => isPartnerOf(kind, p));
  const q = keyword.trim().toLowerCase();
  const shown = mine.filter((p) => !q || `${p.partner_code} ${p.name} ${p.phone ?? ''} ${p.contacts.map((c) => `${c.name} ${c.position ?? ''} ${c.phone ?? ''}`).join(' ')}`.toLowerCase().includes(q));
  const openOf = (p: Partner) => (kind === AR ? p.ar_open : p.ap_open);
  const overdueOf = (p: Partner) => (kind === AR ? p.ar_overdue : p.ap_overdue);
  const docsOf = (p: Partner) => (kind === AR ? p.ar_docs : p.ap_docs);

  return (
    <div className="acs-page acc-gl">
      <SettingToolbar
        stats={[
          { label: t(cfg.partners), value: mine.length },
          { label: t('arapWithBalance'), value: mine.filter((p) => openOf(p) > 0).length, tone: 'gold' },
        ]}
        keyword={keyword}
        onKeyword={setKeyword}
        addLabel={t('arapPartnerAdd')}
        onAdd={() => setEditing(null)}
        canAdd={canCreate}
      />
      <ListState loading={loading && !rows.length} empty={!shown.length} icon={cfg.partnerIcon}>
        <div className="acs-grid">
          {shown.map((p) => (
            <SettingCard
              key={p._uuid}
              tone={cfg.tone}
              badge={p.logo_url ? <PartnerLogo url={p.logo_url} name={p.name} size="md" /> : <i className={`fa-solid ${p.partner_type === 3 ? 'fa-handshake' : cfg.partnerIcon}`} />}
              title={<>{p.name} <small className="acc-gl-mono text-muted">{p.partner_code}</small></>}
              subtitle={[p.contacts[0]?.name, p.contacts[0]?.position, p.contacts[0]?.phone ?? p.phone].filter(Boolean).join(' · ') || undefined}
              meta={
                <>
                  {p.contacts.length > 1 && <MetaChip icon="fa-users">{t('arapContactsCount').replace('{n}', String(p.contacts.length))}</MetaChip>}
                  {p.credit_days > 0 && <MetaChip icon="fa-calendar-days">{p.credit_days} {t('days')}</MetaChip>}
                  {docsOf(p) > 0 && <MetaChip icon={cfg.docIcon}>{docsOf(p)} {t('arapOpenDocs')}</MetaChip>}
                  {overdueOf(p) > 0 && <MetaChip icon="fa-triangle-exclamation" tone="coral">{t('arapStatusOverdue')} {money(overdueOf(p))}</MetaChip>}
                </>
              }
              aside={openOf(p) > 0 ? <span className="acc-arap-aside"><small>{t(cfg.open)}</small><b>{money(openOf(p))}</b></span> : undefined}
              active={Number(p.status) === 1}
              onToggle={(on) => statusToggle.toggle(p._uuid, on)}
              toggling={statusToggle.busyId === p._uuid}
              canEdit={canEdit}
              onEdit={() => setEditing(p)}
              actions={
                <button type="button" className="acc-class-edit acs-action is-text" onClick={() => onStatement(p)}>
                  <i className="fa-solid fa-file-lines" /><span>{t('arapStatement')}</span>
                </button>
              }
            />
          ))}
        </div>
      </ListState>
      {editing !== undefined && (
        <PartnerForm kind={kind} data={editing} partners={rows} onClose={() => setEditing(undefined)} onSaved={() => reload()} />
      )}
    </div>
  );
};

export default PartnerPage;
