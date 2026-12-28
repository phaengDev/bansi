import { getApi, postApi, uploadApi } from '../../../utils/configApi';

/**
 * ແຊັດ — ອັນດຽວກັບເມນູ "ແຊັດ" ໃນ app ພະນັກງານ (/chat/me…): ຫ້ອງ, ຂໍ້ຄວາມ ແລະ ອ່ານແລ້ວ/ຍັງ ໃຊ້ຮ່ວມກັນ, ຕອບທາງໃດກໍໄດ້.
 * ສ້າງກຸ່ມ ແລະ ຈັດການສະມາຊິກ ເຮັດໃນ app
 */
export type ChatPerson = { _uuid: number; first_name: string; last_name: string | null; profile_url: string | null };
export type ChatMember = ChatPerson & {
  position: string | null;
  department: string | null;
  working: boolean;
  /** ອ່ານ / ໄດ້ຮັບ ຮອດຂໍ້ຄວາມໃດ (✓✓) */
  read: number;
  delivered: number;
  online: boolean;
};
export type ChatKind = 'text' | 'image' | 'file' | 'voice' | 'system';
export type ChatFile = { name: string; mime: string | null; size: number; width: number | null; height: number | null; duration: number | null };
export type ChatReply = { _uuid: number; kind: ChatKind; body: string | null; file_name: string | null; deleted: boolean; sender: ChatPerson };
export type ChatMessage = {
  /** ຕິດລົບ = ຢູ່ເຄື່ອງນີ້ ຍັງບໍ່ທັນບັນທຶກ (ກຳລັງສົ່ງ / ສົ່ງບໍ່ສຳເລັດ) */
  _uuid: number;
  chat_id: number;
  kind: ChatKind;
  body: string | null;
  file: ChatFile | null;
  reply: ChatReply | null;
  client_id: string | null;
  deleted: boolean;
  sender: ChatPerson;
  createdAt: string;
  /** ສະເພາະຂໍ້ຄວາມທີ່ຍັງບໍ່ທັນບັນທຶກ */
  state?: 'sending' | 'failed';
  error?: string;
  upload?: File;
};
export type ChatRoom = {
  _uuid: number;
  kind: 'direct' | 'group';
  /** ຫ້ອງຂອງພະນັກງານກັບຜູ້ປະເມີນ ທີ່ແຈ້ງທັງສອງຝ່າຍແລ້ວ — AI ອ່ານປະກອບການປະເມີນຜົນງານ */
  ai?: boolean;
  /** ຊື່ກຸ່ມ (2 ຄົນ = null) */
  name: string | null;
  /** ຂ້ອຍເປັນຜູ້ດູແລກຸ່ມ */
  admin: boolean;
  members: ChatMember[];
  last: ChatMessage | null;
  unread: number;
  muted: boolean;
  pinned: boolean;
  /** false = ອີກຝ່າຍລາອອກແລ້ວ (ອ່ານໄດ້ ສົ່ງບໍ່ໄດ້) */
  can_send: boolean;
  at: string;
};

export const nameOf = (p: Pick<ChatPerson, 'first_name' | 'last_name'> | null | undefined) => [p?.first_name, p?.last_name].filter(Boolean).join(' ');
export const chatIdOf = (id: number) => btoa(String(id));

export const loadRooms = async (): Promise<ChatRoom[]> => {
  const res = await getApi('/chat/me');
  return Array.isArray(res.data?.data) ? res.data.data : [];
};
export const loadRoom = async (roomId: number): Promise<ChatRoom> => (await getApi(`/chat/me/${chatIdOf(roomId)}`)).data.data;
export const loadMessages = async (roomId: number, before = 0): Promise<{ data: ChatMessage[]; more: boolean }> =>
  (await getApi(`/chat/me/${chatIdOf(roomId)}/messages${before ? `?before=${before}` : ''}`)).data;
/** ຫ້ອງກັບຄົນນີ້ (ມີແລ້ວ = ອັນເກົ່າ) */
export const openDirect = async (employeeId: number): Promise<ChatRoom> => (await postApi('/chat/me/direct', { employee_id: employeeId })).data.data;

/** ຂະໜາດຮູບ (app ຈອງບ່ອນໄວ້ກ່ອນໂຫຼດ) — ອ່ານບໍ່ໄດ້ = ບໍ່ສົ່ງ */
const sizeOf = async (file: File) => {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
};

export const sendMessage = async (m: ChatMessage): Promise<ChatMessage> => {
  const url = `/chat/me/${chatIdOf(m.chat_id)}/messages`;
  if (!m.upload) return (await postApi(url, { body: m.body, client_id: m.client_id, reply_to_id: m.reply?._uuid })).data.data;
  const form = new FormData();
  form.append('kind', m.kind);
  form.append('client_id', m.client_id ?? '');
  if (m.body) form.append('body', m.body);
  if (m.reply) form.append('reply_to_id', String(m.reply._uuid));
  const size = m.kind === 'image' ? await sizeOf(m.upload) : null;
  if (size) {
    form.append('width', String(size.width));
    form.append('height', String(size.height));
  }
  // ໄຟລ໌ຢູ່ທ້າຍສຸດ — ຂໍ້ມູນອື່ນຮອດເຊີບເວີກ່ອນ
  form.append('file', m.upload, m.upload.name);
  return (await uploadApi(url, form)).data.data;
};

// ---- ໄຟລ໌: ໂຫຼດຜ່ານ token → blob URL (ຮູບດຽວກັນໂຫຼດເທື່ອດຽວຈົນກວ່າຈະໂຫຼດໜ້າໃໝ່)
const blobs = new Map<number, Promise<string>>();
export const fileUrl = (m: ChatMessage): Promise<string> => {
  const held = blobs.get(m._uuid);
  if (held) return held;
  const url = (m.upload ? Promise.resolve(m.upload as Blob) : getApi(`/chat/me/file/${chatIdOf(m._uuid)}`, { responseType: 'blob' }).then((res) => res.data as Blob))
    .then((blob) => URL.createObjectURL(blob));
  blobs.set(m._uuid, url);
  // ໂຫຼດບໍ່ໄດ້ = ລອງໃໝ່ໄດ້ຄັ້ງຕໍ່ໄປ
  url.catch(() => blobs.delete(m._uuid));
  return url;
};
/** ສົ່ງສຳເລັດ — ຮູບທີ່ເລືອກໃຊ້ຕໍ່ໄດ້ ບໍ່ຕ້ອງໂຫຼດຄືນ */
export const keepFile = (from: number, to: number) => {
  const held = blobs.get(from);
  if (!held) return;
  blobs.delete(from);
  blobs.set(to, held);
};
export const forgetFile = (id: number) => {
  blobs.get(id)?.then((url) => URL.revokeObjectURL(url)).catch(() => undefined);
  blobs.delete(id);
};

/** ໄຟລ໌ທີ່ສົ່ງໄດ້ — ຄືກັບ CHAT_FILE ຂອງ backend (hrHelpers) */
export const CHAT_ACCEPT = '.jpg,.jpeg,.png,.webp,.gif,.heic,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip,.m4a,.aac,.mp3,.wav,.ogg,.mp4,.mov';
export const isChatFile = (name: string) => CHAT_ACCEPT.split(',').some((ext) => name.toLowerCase().endsWith(ext));
export const isChatImage = (name: string) => /\.(jpe?g|png|webp|gif)$/i.test(name);
export const MAX_FILE = 20 * 1024 * 1024;
export const MAX_TEXT = 4000;

export const sizeText = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
export const clock = (seconds: number | null | undefined) => `${Math.floor((seconds ?? 0) / 60)}:${String((seconds ?? 0) % 60).padStart(2, '0')}`;
