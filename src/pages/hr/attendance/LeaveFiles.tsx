import { useEffect, useState } from 'react';
import { useT } from '../../../context/LanguageContext';
import { docIcon, fileSizeText } from '../hrApi';
import { fileBlob, openPrivateFile, type PrivateFile } from '../openFile';

/**
 * ໄຟລ໌ແນບຂອງຄຳຂໍ — ໃບລາທີ່ພະນັກງານແນບ (ສະແກນ / ຖ່າຍຮູບ / PDF): HR ເປີດຜ່ານ GET /leave/file/download/:id (ສິດດຽວກັບໜ້າຄຳຂໍລາພັກ);
 * self = ເຈົ້າຂອງເປີດເອງ (ພື້ນທີ່ຂອງຂ້ອຍ): GET /leave/me/file/:id. ເອກະສານຂອງໂມດູນອື່ນ (ໃບສະເໜີງົບ) ສົ່ງ path ຂອງຕົນ
 */
export type LeaveFile = PrivateFile;

type FileProps = {
  files?: LeaveFile[];
  self?: boolean;
  /** route ຂອງໄຟລ໌ (ບໍ່ລວມ id) ແທນຂອງໃບລາ */
  path?: string;
};
const pathOf = ({ self, path }: Pick<FileProps, 'self' | 'path'>) => path ?? (self ? '/leave/me/file' : '/leave/file/download');

const isImage = (file: LeaveFile) => /image/i.test(file.mime_type || '') || /\.(jpe?g|png|webp)$/i.test(file.original_name);

/** ໃນຕາຕະລາງ: ປຸ່ມນ້ອຍຕໍ່ໄຟລ໌ (ໄອຄອນຮູບ / PDF) — ກົດ = ເປີດ */
export const LeaveFileChips = ({ files, ...source }: FileProps) => {
  const t = useT();
  if (!files?.length) return null;
  return (
    <span className="lv-file-chips">
      {files.map((file, i) => (
        <button
          key={file._uuid}
          type="button"
          className="lv-file-chip"
          title={`${t('lvFiles')}: ${file.original_name}`}
          aria-label={`${t('lvFiles')} ${i + 1}: ${file.original_name}`}
          onClick={() => openPrivateFile(pathOf(source), file)}
        >
          <i className={`fa-solid ${docIcon(file)}`} />
          {files.length > 1 && <span>{i + 1}</span>}
        </button>
      ))}
    </span>
  );
};

/** ຮູບຫຍໍ້ຂອງໃບລາ (ຮູບ) — ໂຫຼດຜ່ານ token ເປັນ blob, ອອກຈາກໜ້າ = ຄືນໜ່ວຍຄວາມຈຳ */
const Thumb = ({ file, path }: { file: LeaveFile; path: string }) => {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let href: string | null = null;
    let alive = true;
    fileBlob(path, file)
      .then((blob) => {
        href = URL.createObjectURL(blob);
        if (alive) setSrc(href);
        else URL.revokeObjectURL(href);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (href) URL.revokeObjectURL(href);
    };
  }, [file, path]);
  if (src) return <img src={src} alt={file.original_name} />;
  return <i className={`fa-solid ${failed ? 'fa-image' : 'fa-spinner fa-spin'}`} />;
};

/** ໃນ modal ອະນຸມັດ: ຮູບຫຍໍ້ / ໄອຄອນ PDF ພ້ອມຊື່ ແລະ ຂະໜາດ — ກົດ = ເປີດເບິ່ງໃນແຖບໃໝ່ */
export const LeaveFileGallery = ({ files, label = 'lvFiles', ...source }: FileProps & { label?: string }) => {
  const t = useT();
  if (!files?.length) return null;
  return (
    <div className="lv-review-files">
      <small><i className="fa-solid fa-paperclip" /> {t(label)} ({files.length})</small>
      <div className="lv-file-grid">
        {files.map((file) => (
          <button key={file._uuid} type="button" className="lv-file-card" title={t('lvFileOpen')} onClick={() => openPrivateFile(pathOf(source), file)}>
            <span className={`lv-file-face${isImage(file) ? '' : ' is-pdf'}`}>
              {isImage(file) ? <Thumb file={file} path={pathOf(source)} /> : <i className={`fa-solid ${docIcon(file)}`} />}
            </span>
            <b>{file.original_name}</b>
            <small>{fileSizeText(file.file_size)}</small>
          </button>
        ))}
      </div>
    </div>
  );
};
