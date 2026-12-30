import { getApi } from '../../utils/configApi';
import { Notific } from '../../utils/Notification';

/** ໄຟລ໌ແນບສ່ວນຕົວ (ຕ້ອງມີ token ຈຶ່ງເປີດໄດ້) ທີ່ໜ້າຈໍສະແດງ — ໃບລາ, ໃບສະເໜີລາຄາ, ໃບບິນ */
export type PrivateFile = { _uuid: number; original_name: string; mime_type: string | null; file_size: number };

/** path = route ຂອງໄຟລ໌ ບໍ່ລວມ id (ເຊັ່ນ /leave/file/download) */
export const fileBlob = async (path: string, file: PrivateFile) =>
  (await getApi(`${path}/${btoa(String(file._uuid))}`, { responseType: 'blob' })).data as Blob;

/**
 * ເປີດໄຟລ໌ໃນແຖບໃໝ່ (ຮູບ / PDF ເບິ່ງໃນ browser ເລີຍ) — ເປີດແຖບຕອນກົດກ່ອນ ບໍ່ໃຫ້ browser ບັອກ popup,
 * ໂຫຼດແລ້ວຈຶ່ງໃສ່ໄຟລ໌; ບັອກແທ້ ຫຼື ໄຟລ໌ທີ່ browser ເປີດບໍ່ໄດ້ (Word / Excel) = ດາວໂຫຼດແທນ
 */
export const openPrivateFile = async (path: string, file: PrivateFile) => {
  const viewable = /pdf|image/i.test(file.mime_type || '') || /\.(pdf|jpe?g|png|webp)$/i.test(file.original_name);
  const tab = viewable ? window.open('', '_blank') : null;
  try {
    const href = URL.createObjectURL(await fileBlob(path, file));
    if (tab) {
      tab.location.href = href;
    } else {
      const link = document.createElement('a');
      link.href = href;
      link.download = file.original_name;
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    // ໃຫ້ແຖບໃໝ່ບັນທຶກ / ພິມ PDF ໄດ້ກ່ອນ
    setTimeout(() => URL.revokeObjectURL(href), 5 * 60_000);
  } catch (error) {
    console.error(error);
    tab?.close();
    Notific.error('hrDownloadFailed');
  }
};
