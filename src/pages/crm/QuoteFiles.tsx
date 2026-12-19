import { useEffect, useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { deleteApi, getApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canDelete } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import { OFFICE_FILE_ACCEPT } from '../hr/FileDrop';
import { docIcon, downloadWithAuth, fileSizeText, saveBlob } from '../hr/hrApi';
import { QUOTE_DRAFT, fileUrl, isStandardStage, stageName, type CrmStage, type Quote, type QuoteFile } from './crmApi';

/** 1 ແຖວ: ໄຟລ໌ທີ່ບັນທຶກແລ້ວ (saved) ຫຼື ທີ່ຈະສົ່ງໄປພ້ອມໃບໃໝ່ (local) */
type Item = { key: string; name: string; mime: string | null; size: number; saved?: QuoteFile; local?: File };
const localKey = (file: File) => `new-${file.name}-${file.size}`;
const itemsOf = (files: QuoteFile[], pending: File[]): Item[] => [
  ...pending.map((file) => ({ key: localKey(file), name: file.name, mime: file.type, size: file.size, local: file })),
  ...files.map((file) => ({ key: String(file._uuid), name: file.original_name, mime: file.mime_type, size: file.file_size, saved: file })),
];

/** ເບິ່ງໃນໜ້ານີ້ໄດ້: ຮູບ ແລະ PDF (Word / Excel / PowerPoint browser ເປີດບໍ່ໄດ້ = ດາວໂຫຼດ) */
const viewKind = (name: string) => (/\.pdf$/i.test(name) ? 'pdf' : /\.(jpe?g|png|webp)$/i.test(name) ? 'image' : null);

/** ຕົວຢ່າງຂອງໄຟລ໌ທີ່ເລືອກ — ໂຫຼດຜ່ານ token ເປັນ blob. ຜູ້ໃຊ້ໃສ່ key = ໄຟລ໌ (ປ່ຽນໄຟລ໌ = ເລີ່ມໃໝ່) */
const Preview = ({ item, onDownload }: { item: Item; onDownload: () => void }) => {
  const t = useT();
  const kind = viewKind(item.name);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const { local, saved } = item;
  const savedId = saved?._uuid;
  useEffect(() => {
    if (!kind) return undefined;
    let href: string | null = null;
    let alive = true;
    const blob: Promise<Blob> = local
      ? Promise.resolve(local)
      : getApi(fileUrl({ _uuid: savedId! }), { responseType: 'blob' }).then((res) => res.data as Blob);
    blob.then((data) => {
      if (!alive) return;
      href = URL.createObjectURL(kind === 'pdf' ? new Blob([data], { type: 'application/pdf' }) : data);
      setSrc(href);
    }).catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (href) URL.revokeObjectURL(href);
    };
  }, [kind, local, savedId]);

  return (
    <section className="crm-file-view" aria-label={item.name}>
      <header>
        <b title={item.name}>{item.name}</b>
        {src && <button type="button" className="crm-btn is-small is-icon" title={t('crmFileNewTab')} aria-label={t('crmFileNewTab')} onClick={() => window.open(src, '_blank')}><i className="fa-solid fa-arrow-up-right-from-square" /></button>}
        <button type="button" className="crm-btn is-small is-icon" title={t('hrDownload')} aria-label={t('hrDownload')} onClick={onDownload}><i className="fa-solid fa-download" /></button>
      </header>
      <div className={`crm-file-stage${src ? ` is-${kind}` : ''}`}>
        {src && kind === 'image' && <img src={src} alt={item.name} />}
        {/* ເຊື່ອງແຖບໜ້ານ້ອຍຂ້າງຊ້າຍ + ພໍດີຄວາມກວ້າງ (Chrome / Edge) */}
        {src && kind === 'pdf' && <iframe src={`${src}#navpanes=0&view=FitH`} title={item.name} />}
        {!src && (kind && !failed ? <Loader size="md" content={t('loadingDots')} vertical /> : (
          <div className="crm-blank">
            <i className={`fa-solid ${failed ? 'fa-file-circle-question' : docIcon({ mime_type: item.mime, original_name: item.name })}`} />
            <p>{t(failed ? 'crmFileMissing' : 'crmFileNoPreview')}</p>
            {!failed && <button type="button" className="crm-btn is-primary" onClick={onDownload}><i className="fa-solid fa-download" /> {t('hrDownload')}</button>}
          </div>
        ))}
      </div>
    </section>
  );
};

/**
 * ໄຟລ໌ທີ່ສົ່ງໃຫ້ລູກຄ້າ: ເອກະສານເຮັດຢູ່ນອກລະບົບ ແລ້ວອັບອັນທີ່ສົ່ງແທ້ມາໄວ້ (ລາກວາງບ່ອນໃດກໍ່ໄດ້ໃນຟອມ — QuoteForm).
 * ສົ່ງລາຄາໃໝ່ = ອັບຕື່ມ, ອັນເກົ່າຍັງຢູ່. ເລືອກໄຟລ໌ = ເບິ່ງຕົວຢ່າງ (ຮູບ / PDF). ຮ່າງທີ່ມີໄຟລ໌ແລ້ວ = ຊວນໃຫ້ຍ້າຍໄປຂັ້ນ "ກຳລັງຕິດຕາມ"
 */
const QuoteFiles = ({ quote, nextStage, pending, dragging, uploading, readOnly, selected, onSelect, onPick, onRemovePending, onChanged, onSent }: {
  quote: Quote | null;
  /** ຂັ້ນ "ກຳລັງຕິດຕາມ" ທຳອິດຂອງໂປຣເຈັກ — ຊວນໃຫ້ຍ້າຍໄປເມື່ອສົ່ງໄຟລ໌ແລ້ວ */
  nextStage: CrmStage | null;
  /** ໄຟລ໌ຂອງໃບໃໝ່ — ອັບພ້ອມຕອນບັນທຶກ */
  pending: File[];
  dragging: boolean;
  /** ສ່ວນຮ້ອຍທີ່ອັບແລ້ວ — null = ບໍ່ໄດ້ອັບ */
  uploading: number | null;
  readOnly: boolean;
  /** key ຂອງໄຟລ໌ທີ່ເບິ່ງຢູ່ — null = ອັນຫຼ້າສຸດ */
  selected: string | null;
  onSelect: (key: string) => void;
  onPick: (files: File[]) => void;
  onRemovePending: (file: File) => void;
  onChanged: () => void;
  /** ສົ່ງໃຫ້ລູກຄ້າແລ້ວ (ຮ່າງ → ກຳລັງຕິດຕາມ) */
  onSent: () => void;
}) => {
  const t = useT();
  const myUser = Number(localStorage.getItem('userid')) || 0;
  const items = itemsOf(quote?.files ?? [], pending);
  const current = items.find((item) => item.key === selected) ?? items[0];
  const latestAt = quote?.files?.[0]?.createdAt;

  const download = (item: Item) => {
    if (item.local) saveBlob(item.local, item.name);
    else if (item.saved) void downloadWithAuth(fileUrl(item.saved), item.name);
  };
  const remove = (file: QuoteFile) => Notific.confirm(`${t('attachRemove')} ${file.original_name}?`, async () => {
    try {
      await deleteApi(fileUrl(file));
      Notific.success('saveSuccessDone');
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });

  const picker = !readOnly && (
    <label className={`crm-file-drop${dragging ? ' is-over' : ''}${uploading !== null ? ' is-busy' : ''}${items.length ? '' : ' is-big'}`}>
      <i className={`fa-solid ${uploading !== null ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`} />
      <span>{uploading !== null ? `${t('crmUploading')} ${uploading}%` : <>{t('taskFileDrop')} <b>{t('taskFilePick')}</b></>}</span>
      <small>{t('crmFileNote')}</small>
      <input type="file" multiple hidden disabled={uploading !== null} accept={OFFICE_FILE_ACCEPT}
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          e.target.value = '';
          onPick(picked);
        }}
      />
    </label>
  );

  if (!items.length) {
    return (
      <div className="crm-files is-empty">
        {picker || <div className="crm-blank"><i className="fa-solid fa-paperclip" /><p>{t('crmNoFiles')}</p></div>}
      </div>
    );
  }
  return (
    <div className="crm-files">
      <div className="crm-files-list">
        {quote?.status === QUOTE_DRAFT && nextStage && !readOnly && !!quote.files?.length && (
          <p className="crm-files-sent">
            <span>{t('crmFileSentAsk').replace('{s}', stageName(nextStage, nextStage.status, t))}</span>
            <button type="button" className="crm-btn is-primary is-small" onClick={onSent}><i className="fa-solid fa-paper-plane" /> {isStandardStage(nextStage) ? t('crmActSend') : stageName(nextStage, nextStage.status, t)}</button>
          </p>
        )}
        <ul>
          {items.map((item) => {
            const { saved, local } = item;
            const mine = saved && (saved.user_id === myUser || canDelete);
            return (
              <li key={item.key} className={item === current ? 'is-active' : ''}>
                <button type="button" className="crm-file" aria-pressed={item === current} onClick={() => onSelect(item.key)}>
                  <i className={`fa-solid ${docIcon({ mime_type: item.mime, original_name: item.name })}`} />
                  <span>
                    <b title={item.name}>{item.name}</b>
                    <small>
                      {fileSizeText(item.size)}
                      {saved ? ` · ${moment(saved.createdAt).format('DD/MM/YYYY HH:mm')}${saved.user?.user_name ? ` · ${saved.user.user_name}` : ''}` : ` · ${t('taskFileNew')}`}
                    </small>
                    {saved && saved.createdAt === latestAt && (quote?.files?.length ?? 0) > 1 && <em>{t('crmFileLatest')}</em>}
                  </span>
                </button>
                <button type="button" className="crm-file-act" title={t('hrDownload')} aria-label={`${t('hrDownload')} ${item.name}`} onClick={() => download(item)}><i className="fa-solid fa-download" /></button>
                {!readOnly && (local || mine) && (
                  <button type="button" className="crm-file-act is-danger" title={t('delete')} aria-label={`${t('delete')} ${item.name}`} onClick={() => (local ? onRemovePending(local) : remove(saved!))}>
                    <i className={`fa-solid ${local ? 'fa-xmark' : 'fa-trash-can'}`} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {picker}
      </div>
      {current && <Preview key={current.key} item={current} onDownload={() => download(current)} />}
    </div>
  );
};

export default QuoteFiles;
