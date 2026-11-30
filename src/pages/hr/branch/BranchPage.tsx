import { useEffect, useState } from 'react';
import { Modal } from 'rsuite';
import { deleteApi, getApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { CardAction, ListState, MetaChip, SettingCard, SettingToolbar } from '../../account/setting/settingKit';
import { useStatusToggle } from '../../account/setting/settingApi';
import { requestRailKey } from '../../account/windowMemory';
import { useHrList, workTimeText, type Company } from '../hrApi';
import { daysOffText } from '../workTimeKit';
import { ScanQrCard } from '../CompanyScanQr';
import { branchAddress, ownHours, type Branch } from './branchApi';
import BranchForm from './BranchForm';

/** QR ຂອງສາຂາ — ໂປສເຕີ (ໂລໂກ້ບໍລິສັດ + ຊື່ສາຂາ) ພິມ/ດາວໂຫຼດໄປຕິດໄວ້ສາຂານັ້ນ */
const BranchQrModal = ({ branch, company, onClose }: { branch: Branch; company: Company | null; onClose: () => void }) => {
  const t = useT();
  const hours = ownHours(branch) ? branch : company;
  return (
    <Modal open onClose={onClose} size="lg" className="acc-book-modal acs-modal hr-branch-qr-modal">
      <Modal.Header>
        <div className="acc-book-modal-head">
          <span className="acc-book-modal-icon"><i className="fa-solid fa-qrcode" /></span>
          <span>
            <Modal.Title>{t('hrQrTitle')} · {branch.name}</Modal.Title>
            <small>{t('brQrHint')}</small>
          </span>
        </div>
      </Modal.Header>
      <Modal.Body>
        <div className="acc-book-main">
        <ScanQrCard
          bare
          endpoint={`/branch/scan-qr/${btoa(String(branch._uuid))}`}
          fileTag={branch.branch_code}
          poster={{
            logo: company?.logo_url ?? null,
            name: company?.name_la ?? branch.name,
            subName: company?.name_en ?? null,
            place: branch.name,
            workText: hours?.work_start && hours.work_end
              ? workTimeText(hours.work_start, hours.work_end, hours.break_start, hours.break_end, t('hrLunchBreak'))
              : '',
          }}
        />
        </div>
      </Modal.Body>
    </Modal>
  );
};

/**
 * ສາຂາ (ບໍລິສັດທີ່ເປີດໃຊ້ສາຂາ) — ສຳນັກງານໃຫຍ່ (ຂໍ້ມູນບໍລິສັດ) ຢູ່ທຳອິດ, ຕາມດ້ວຍແຕ່ລະສາຂາ: ຈຸດສະແກນ, QR, ເວລາເຮັດວຽກ
 * ແລະ ຈຳນວນພະນັກງານ. ປິດສາຂາ = ພະນັກງານສາຂານັ້ນສະແກນບໍ່ໄດ້ຈົນກວ່າຈະຍ້າຍ; ລຶບໄດ້ສະເພາະສາຂາທີ່ບໍ່ມີພະນັກງານ
 */
const BranchPage = () => {
  const t = useT();
  const { rows, extra, loading, reload } = useHrList<Branch>('/branch/fetch');
  const statusToggle = useStatusToggle('/branch', reload);
  const [company, setCompany] = useState<Company | null>(null);
  const [keyword, setKeyword] = useState('');
  const [editing, setEditing] = useState<Branch | null | undefined>(undefined);
  const [qrOf, setQrOf] = useState<Branch | null>(null);
  const headStaff = Number((extra.head_office as { staff?: number } | undefined)?.staff) || 0;

  useEffect(() => {
    getApi('/company').then((res) => setCompany(res.data?.data ?? null)).catch((error) => console.error(error));
  }, []);

  const q = keyword.trim().toLowerCase();
  const shown = rows.filter((r) => !q || `${r.branch_code} ${r.name} ${branchAddress(r)}`.toLowerCase().includes(q));
  const companyHours = company ? workTimeText(company.work_start, company.work_end, company.break_start, company.break_end, t('hrLunchBreak')) : '';

  const remove = (row: Branch) =>
    Notific.confirm(`${t('brDeleteConfirm')} ${row.name}`, async () => {
      try {
        await deleteApi(`/branch/${btoa(String(row._uuid))}`);
        Notific.success('acsDeleted');
        reload();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });

  return (
    <div className="acs-page">
      <SettingToolbar
        stats={[
          { label: t('hrBranches'), value: rows.filter((r) => Number(r.status) === 1).length },
          { label: t('hrEmployees'), value: headStaff + rows.reduce((n, r) => n + (r.staff ?? 0), 0), tone: 'green' },
        ]}
        keyword={keyword}
        onKeyword={setKeyword}
        addLabel={t('brAdd')}
        onAdd={() => setEditing(null)}
        canAdd={canCreate}
      />

      <ListState loading={loading} empty={false} icon="fa-code-branch">
        <div className="acs-grid">
          {/* ສຳນັກງານໃຫຍ່ = ຂໍ້ມູນບໍລິສັດ — ແກ້ທີ່ໜ້າຂໍ້ມູນບໍລິສັດ */}
          {company && !q && (
            <SettingCard
              tone="is-emerald"
              badge={<i className="fa-solid fa-building" />}
              title={t('brHeadOffice')}
              subtitle={company.name_la}
              meta={
                <>
                  <MetaChip icon="fa-users" tone="green">{headStaff} {t('hrPeople')}</MetaChip>
                  <span title={companyHours}><MetaChip icon="fa-clock">{company.work_start}–{company.work_end}</MetaChip></span>
                  {company.latitude === null && <MetaChip icon="fa-triangle-exclamation" tone="red">{t('brNoLocation')}</MetaChip>}
                </>
              }
              active
              pill={<span className="acs-pill is-green"><i className="fa-solid fa-star" /> {t('brMain')}</span>}
              actions={<CardAction text icon="fa-pen" label={t('brEditCompany')} onClick={() => requestRailKey('hr', 'company')} />}
            />
          )}
          {shown.map((r) => {
            const pinned = r.latitude !== null && r.longitude !== null;
            return (
              <SettingCard
                key={r._uuid}
                tone="is-blue"
                badge={r.branch_code}
                title={r.name}
                subtitle={branchAddress(r) || r.phone || undefined}
                meta={
                  <>
                    <MetaChip icon="fa-users" tone="green">{r.staff ?? 0} {t('hrPeople')}</MetaChip>
                    <span title={ownHours(r) ? workTimeText(r.work_start!, r.work_end!, r.break_start, r.break_end, t('hrLunchBreak')) : companyHours}>
                      <MetaChip icon="fa-clock" tone={ownHours(r) ? 'violet' : undefined}>
                        {ownHours(r) ? `${r.work_start}–${r.work_end}` : t('brSameAsCompany')}
                      </MetaChip>
                    </span>
                    {r.days_off !== null && <MetaChip icon="fa-mug-hot" tone="violet">{daysOffText(r.days_off, t) || t('brNoDayOff')}</MetaChip>}
                    {pinned
                      ? <MetaChip icon="fa-location-dot">{r.scan_radius} {t('hrMeters')}</MetaChip>
                      : <MetaChip icon="fa-triangle-exclamation" tone="red">{t('brNoLocation')}</MetaChip>}
                    {Number(r.scan_require_qr) === 1 && <MetaChip icon="fa-qrcode" tone="gold">{t('brQrRequired')}</MetaChip>}
                  </>
                }
                active={Number(r.status) === 1}
                onToggle={(on) => statusToggle.toggle(r._uuid, on)}
                toggling={statusToggle.busyId === r._uuid}
                canEdit={canEdit}
                onEdit={() => setEditing(r)}
                actions={
                  <>
                    <CardAction text icon="fa-qrcode" label={t('brQr')} disabled={!canEdit} onClick={() => setQrOf(r)} />
                    {!r.staff && <CardAction text icon="fa-trash" label={t('delete')} tone="danger" disabled={!canDelete} onClick={() => remove(r)} />}
                  </>
                }
              />
            );
          })}
        </div>
        {!rows.length && (
          <p className="acc-arap-empty hr-branch-empty">
            <i className="fa-solid fa-code-branch" /> {t('brEmpty')}
          </p>
        )}
      </ListState>

      {editing !== undefined && (
        <BranchForm data={editing} codes={rows.map((r) => r.branch_code)} company={company}
          onClose={() => setEditing(undefined)} onSaved={reload}
        />
      )}
      {qrOf && <BranchQrModal branch={qrOf} company={company} onClose={() => setQrOf(null)} />}
    </div>
  );
};

export default BranchPage;
