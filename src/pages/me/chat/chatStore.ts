import { useSyncExternalStore } from 'react';
import { getErrorMessage } from '../../../utils/useCRUD';
import { deleteApi, postApi, putApi } from '../../../utils/configApi';
import { myEmployeeId } from '../../account/accountMenus';
import {
  chatIdOf, fileUrl, forgetFile, isChatImage, keepFile, loadMessages, loadRoom, loadRooms, nameOf, openDirect, sendMessage,
  type ChatFile, type ChatMember, type ChatMessage, type ChatReply, type ChatRoom,
} from './chatApi';

/**
 * ແຊັດຂອງຂ້ອຍ — ຫ້ອງ, ຂໍ້ຄວາມຂອງຫ້ອງທີ່ເປີດແລ້ວ, ຮ່າງທີ່ກຳລັງພິມ. ໃຊ້ຮ່ວມ: ໜ້າຕ່າງແຊັດ ແລະ ຕົວເລກໃນ "ຂອງຂ້ອຍ" (taskbar).
 * meInbox ເປັນຜູ້ສັ່ງ: refreshChats() ພ້ອມການໂຫຼດປົກກະຕິ (ທຸກນາທີ / ຕໍ່ສາຍໃໝ່) ແລະ receiveChat() ທຸກ `event: chat` ຂອງ stream
 */
export type Thread = { messages: ChatMessage[]; more: boolean; loading: boolean; error: string | null };
type State = {
  rooms: ChatRoom[] | null;
  threads: Record<number, Thread>;
  /** ໃຜກຳລັງພິມຢູ່ໃນຫ້ອງ (ID ພະນັກງານ, 0 = ບໍ່ມີ) */
  typing: Record<number, number>;
  drafts: Record<number, string>;
  /** ຫ້ອງທີ່ເລືອກຢູ່ໃນໜ້າຕ່າງ — ພັບໜ້າຕ່າງແລ້ວເປີດຄືນ ຍັງຢູ່ຫ້ອງເກົ່າ */
  selected: number;
};

const TYPING_MS = 4_000;
/** ບອກອີກຝ່າຍວ່າກຳລັງພິມ ບໍ່ຖີ່ກວ່ານີ້ */
const TELL_TYPING_MS = 2_500;

let state: State = { rooms: null, threads: {}, typing: {}, drafts: {}, selected: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const useChats = () => useSyncExternalStore(subscribe, () => state);

export const roomOf = (id: number) => state.rooms?.find((room) => room._uuid === id);
const byTime = (a: ChatRoom, b: ChatRoom) => Number(b.pinned) - Number(a.pinned) || new Date(b.at).getTime() - new Date(a.at).getTime();
const putRoom = (room: ChatRoom) => set({ rooms: [room, ...(state.rooms ?? []).filter((r) => r._uuid !== room._uuid)].sort(byTime) });
const patchRoom = (id: number, change: (room: ChatRoom) => ChatRoom) => {
  const room = roomOf(id);
  if (room) putRoom(change(room));
};
const patchMember = (room: ChatRoom, employeeId: number, change: (m: ChatMember) => ChatMember): ChatRoom =>
  ({ ...room, members: room.members.map((m) => (m._uuid === employeeId ? change(m) : m)) });
const patchThread = (id: number, change: (thread: Thread) => Thread) => {
  const thread = state.threads[id];
  if (thread) set({ threads: { ...state.threads, [id]: change(thread) } });
};

/** ອີກຝ່າຍຂອງຫ້ອງ 2 ຄົນ (ກຸ່ມ = ບໍ່ມີ) */
export const peerOf = (room: ChatRoom | undefined) => (room?.kind === 'group' ? undefined : room?.members.find((m) => m._uuid !== myEmployeeId()));
export const titleOf = (room: ChatRoom | undefined) => (room?.kind === 'group' ? room.name ?? '' : nameOf(peerOf(room)));
/** ທຸກຄົນໄດ້ຮັບ / ອ່ານແລ້ວ ຈຶ່ງນັບ (ຄືກັບ app) — ຄົນລາອອກບໍ່ນັບ */
export const tickOf = (id: number, room: ChatRoom): 'sent' | 'delivered' | 'read' => {
  const others = room.members.filter((m) => m.working && m._uuid !== myEmployeeId());
  if (!others.length) return 'sent';
  if (others.every((m) => m.read >= id)) return 'read';
  return others.every((m) => m.delivered >= id) ? 'delivered' : 'sent';
};
export const isMine = (m: ChatMessage) => m.sender._uuid === myEmployeeId();
export const unreadChats = (rooms: ChatRoom[] | null) => (rooms ?? []).reduce((sum, room) => sum + (room.muted ? 0 : room.unread), 0);

/** ຂໍ້ຄວາມຈາກເຊີບເວີ + ທີ່ມີຢູ່ (ທີ່ກຳລັງສົ່ງຢູ່ທ້າຍ) — client_id ດຽວກັນ = ສົ່ງສຳເລັດແລ້ວ */
const merge = (current: ChatMessage[], incoming: ChatMessage[]) => {
  const saved = new Map([...current.filter((m) => m._uuid > 0), ...incoming].map((m) => [m._uuid, m]));
  const sent = new Set(incoming.map((m) => m.client_id).filter(Boolean));
  return [...[...saved.values()].sort((a, b) => a._uuid - b._uuid), ...current.filter((m) => m._uuid < 0 && !sent.has(m.client_id))];
};

// ---- ຫ້ອງທີ່ກຳລັງເບິ່ງຢູ່ — ຂໍ້ຄວາມໃໝ່ = ອ່ານແລ້ວທັນທີ, ບໍ່ມີຟອງແຈ້ງ
let watching = 0;
const looking = () => document.visibilityState === 'visible' && document.hasFocus();
/** ອ່ານຮອດຂໍ້ຄວາມຫຼ້າສຸດຂອງຫ້ອງ (ກຳລັງເບິ່ງຢູ່ແທ້) */
export const readRoom = (id: number) => {
  const room = roomOf(id);
  if (!room?.unread || !room.last || watching !== id || !looking()) return;
  const last = room.last._uuid;
  patchRoom(id, (r) => ({ ...r, unread: 0 }));
  putApi(`/chat/me/${chatIdOf(id)}/read`, { message_id: last }).catch(() => patchRoom(id, (r) => ({ ...r, unread: Math.max(r.unread, room.unread) })));
};
export const watchRoom = (id: number) => {
  watching = id;
  const read = () => readRoom(id);
  read();
  window.addEventListener('focus', read);
  document.addEventListener('visibilitychange', read);
  return () => {
    window.removeEventListener('focus', read);
    document.removeEventListener('visibilitychange', read);
    if (watching === id) watching = 0;
  };
};

// ---- ໂຫຼດ
const loadThread = async (id: number, before = 0) => {
  const current = state.threads[id] ?? { messages: [], more: false, loading: false, error: null };
  if (current.loading) return;
  set({ threads: { ...state.threads, [id]: { ...current, loading: true, error: null } } });
  try {
    const { data, more } = await loadMessages(id, before);
    patchThread(id, (thread) => {
      // ໜ້າໃໝ່ສຸດບໍ່ຕໍ່ກັບທີ່ມີຢູ່ (ຫຼຸດສາຍດົນ) = ເລີ່ມໃໝ່ຈາກໜ້ານີ້, ເລື່ອນຂຶ້ນແລ້ວໂຫຼດສ່ວນເກົ່າຕໍ່
      const newest = thread.messages.filter((m) => m._uuid > 0).at(-1)?._uuid ?? 0;
      const gap = !before && more && data.length > 0 && data[0]._uuid > newest;
      const kept = gap ? thread.messages.filter((m) => m._uuid < 0) : thread.messages;
      return { messages: merge(kept, data), more: before || gap || !newest ? more : thread.more, loading: false, error: null };
    });
  } catch (error) {
    patchThread(id, (thread) => ({ ...thread, loading: false, error: getErrorMessage(error) }));
  }
};
export const openThread = (id: number) => loadThread(id);
export const loadOlder = (id: number) => {
  const first = state.threads[id]?.messages.find((m) => m._uuid > 0)?._uuid;
  return first ? loadThread(id, first) : Promise.resolve();
};

let off = false;
let running: Promise<void> | null = null;
/** ໂຫຼດຫ້ອງໃໝ່; ຫ້ອງທີ່ເປີດໄວ້ແລ້ວມີຂໍ້ຄວາມທີ່ຍັງບໍ່ເຫັນ (ຫຼຸດສາຍ) = ໂຫຼດຂໍ້ຄວາມນຳ. API ບໍ່ມີ / ບໍ່ໃຫ້ (4xx) = ເຊົາຖາມ */
export const refreshChats = () => {
  if (off) return Promise.resolve();
  running ??= loadRooms()
    .then((rooms) => {
      // ຫ້ອງທີ່ຫາກໍ່ເປີດ ຍັງບໍ່ມີຂໍ້ຄວາມ — ເຊີບເວີບໍ່ສົ່ງມາ ແຕ່ຍັງເປີດຢູ່
      const empty = (state.rooms ?? []).filter((room) => !room.last && !rooms.some((r) => r._uuid === room._uuid));
      set({ rooms: [...rooms, ...empty].sort(byTime) });
      for (const room of rooms) {
        const thread = state.threads[room._uuid];
        if (thread && (room.last?._uuid ?? 0) > (thread.messages.filter((m) => m._uuid > 0).at(-1)?._uuid ?? 0)) loadThread(room._uuid);
      }
      if (watching) readRoom(watching);
    })
    .catch((error: { response?: { status?: number } }) => {
      if ((error.response?.status ?? 500) < 500) off = true;
    })
    .finally(() => {
      running = null;
    });
  return running;
};

export const selectRoom = (id: number) => set({ selected: id });
/** ເປີດແຊັດກັບພະນັກງານຄົນນີ້ (ມີແລ້ວ = ຫ້ອງເກົ່າ) */
export const startRoom = async (employeeId: number) => {
  const room = await openDirect(employeeId);
  putRoom(room);
  selectRoom(room._uuid);
};

// ---- ສົ່ງ
let temporary = 0;
const newClientId = () => `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export const replyTo = (m: ChatMessage): ChatReply => ({ _uuid: m._uuid, kind: m.kind, body: m.body, file_name: m.file?.name ?? null, deleted: false, sender: m.sender });

const push = async (m: ChatMessage) => {
  try {
    const saved = await sendMessage(m);
    if (m.upload) keepFile(m._uuid, saved._uuid);
    patchThread(m.chat_id, (thread) => ({ ...thread, messages: merge(thread.messages, [saved]) }));
    patchRoom(m.chat_id, (room) => (saved._uuid > (room.last?._uuid ?? 0) ? { ...room, last: saved, at: saved.createdAt } : room));
  } catch (error) {
    const reason = getErrorMessage(error);
    patchThread(m.chat_id, (thread) => ({
      ...thread, messages: thread.messages.map((x) => (x._uuid === m._uuid ? { ...x, state: 'failed', error: reason } : x)),
    }));
  }
};
/** ຂໍ້ຄວາມຕາມລຳດັບທີ່ກົດສົ່ງ; ໄຟລ໌ໄປຂອງມັນເອງ (ບໍ່ໃຫ້ຂໍ້ຄວາມລໍ) */
let queue: Promise<void> = Promise.resolve();
const start = (m: ChatMessage) => {
  if (m.upload) push(m);
  else queue = queue.then(() => push(m));
};

export const send = (room: ChatRoom, content: { body?: string; file?: File; reply?: ChatReply | null }) => {
  const me = room.members.find((m) => m._uuid === myEmployeeId());
  if (!me) return;
  temporary -= 1;
  const file: ChatFile | null = content.file
    ? { name: content.file.name, mime: content.file.type || null, size: content.file.size, width: null, height: null, duration: null }
    : null;
  const m: ChatMessage = {
    _uuid: temporary,
    chat_id: room._uuid,
    kind: content.file ? (isChatImage(content.file.name) ? 'image' : 'file') : 'text',
    body: content.body?.trim() || null,
    file,
    reply: content.reply ?? null,
    client_id: newClientId(),
    deleted: false,
    sender: me,
    createdAt: new Date().toISOString(),
    state: 'sending',
    upload: content.file,
  };
  if (m.kind === 'image') fileUrl(m).catch(() => undefined);
  patchThread(room._uuid, (thread) => ({ ...thread, messages: [...thread.messages, m] }));
  start(m);
};
export const retry = (m: ChatMessage) => {
  const again: ChatMessage = { ...m, state: 'sending', error: undefined };
  patchThread(m.chat_id, (thread) => ({ ...thread, messages: thread.messages.map((x) => (x._uuid === m._uuid ? again : x)) }));
  start(again);
};
export const discard = (m: ChatMessage) => {
  forgetFile(m._uuid);
  patchThread(m.chat_id, (thread) => ({ ...thread, messages: thread.messages.filter((x) => x._uuid !== m._uuid) }));
};

const markDeleted = (chatId: number, id: number) => {
  forgetFile(id);
  const gone = (m: ChatMessage): ChatMessage => (m._uuid === id ? { ...m, deleted: true, body: null, file: null, reply: null } : m);
  patchThread(chatId, (thread) => ({ ...thread, messages: thread.messages.map(gone) }));
  patchRoom(chatId, (room) => (room.last?._uuid === id ? { ...room, last: gone(room.last) } : room));
};
/** ລຶບໃຫ້ທຸກຄົນໃນຫ້ອງ (ຂອງຕົນເອງ ຫຼື ຜູ້ດູແລກຸ່ມ) */
export const removeMessage = async (m: ChatMessage) => {
  await deleteApi(`/chat/me/message/${chatIdOf(m._uuid)}`);
  markDeleted(m.chat_id, m._uuid);
};

let toldTyping = 0;
export const setDraft = (roomId: number, text: string) => {
  set({ drafts: { ...state.drafts, [roomId]: text } });
  if (!text.trim() || Date.now() - toldTyping < TELL_TYPING_MS) return;
  toldTyping = Date.now();
  postApi(`/chat/me/${chatIdOf(roomId)}/typing`, {}).catch(() => undefined);
};

// ---- ສາຍສົດ
const typingTimers = new Map<number, number>();
const setTyping = (roomId: number, employeeId: number) => {
  window.clearTimeout(typingTimers.get(roomId));
  if (employeeId) typingTimers.set(roomId, window.setTimeout(() => setTyping(roomId, 0), TYPING_MS));
  if ((state.typing[roomId] ?? 0) !== employeeId) set({ typing: { ...state.typing, [roomId]: employeeId } });
};
/** "ກຳລັງພິມ…" — ໃນກຸ່ມບອກຊື່ນຳ; ບໍ່ມີໃຜພິມ = null */
export const typingText = (room: ChatRoom, typing: State['typing'], t: (key: string) => string) => {
  const who = typing[room._uuid] ? room.members.find((m) => m._uuid === typing[room._uuid]) : undefined;
  if (!who) return null;
  return room.kind === 'group' ? `${who.first_name} ${t('chatTyping')}` : t('chatTyping');
};

type ChatEvent = {
  type: 'message' | 'receipt' | 'typing' | 'deleted' | 'presence' | 'chat' | 'removed';
  chat_id?: number;
  message?: ChatMessage;
  employee_id?: number;
  message_id?: number;
  delivered?: number;
  read?: number;
  online?: boolean;
};

/** ຂໍ້ຄວາມໃໝ່ທີ່ຕ້ອງບອກ (ຫ້ອງບໍ່ໄດ້ເປີດຢູ່, ບໍ່ໄດ້ປິດສຽງ) → ຄືນຂໍ້ຄວາມ ໃຫ້ "ຂອງຂ້ອຍ" ຂຶ້ນຟອງ; ອື່ນໆ = null */
export const receiveChat = (event: ChatEvent): ChatMessage | null => {
  const id = Number(event.chat_id) || 0;
  switch (event.type) {
    case 'message': {
      const m = event.message;
      if (!m) return null;
      const mine = isMine(m);
      patchThread(id, (thread) => ({ ...thread, messages: merge(thread.messages, [m]) }));
      if (!mine) setTyping(id, 0);
      const room = roomOf(id);
      if (!room) refreshChats();
      else if (m._uuid > (room.last?._uuid ?? 0)) patchRoom(id, (r) => ({ ...r, last: m, at: m.createdAt, unread: mine ? 0 : m.kind === 'system' ? r.unread : r.unread + 1 }));
      const seen = watching === id && looking();
      if (seen) readRoom(id);
      return mine || seen || room?.muted || m.kind === 'system' ? null : m;
    }
    case 'receipt': {
      const who = Number(event.employee_id);
      const read = Number(event.read) || 0;
      const delivered = Math.max(Number(event.delivered) || 0, read);
      patchRoom(id, (r) => ({
        ...patchMember(r, who, (m) => ({ ...m, read: Math.max(m.read, read), delivered: Math.max(m.delivered, delivered) })),
        // ອ່ານແລ້ວຈາກ app / ເຄື່ອງອື່ນຂອງຂ້ອຍ
        unread: who === myEmployeeId() && read >= (r.last?._uuid ?? 0) ? 0 : r.unread,
      }));
      return null;
    }
    case 'typing':
      if (Number(event.employee_id) !== myEmployeeId()) setTyping(id, Number(event.employee_id));
      return null;
    case 'deleted':
      markDeleted(id, Number(event.message_id));
      return null;
    case 'presence':
      set({ rooms: state.rooms?.map((r) => patchMember(r, Number(event.employee_id), (m) => ({ ...m, online: !!event.online }))) ?? null });
      return null;
    // ຊື່ / ສະມາຊິກກຸ່ມປ່ຽນ, AI ເລີ່ມອ່ານຫ້ອງນີ້
    case 'chat':
      loadRoom(id).then(putRoom).catch(() => undefined);
      return null;
    // ອອກຈາກກຸ່ມແລ້ວ / ຖືກເອົາອອກ
    case 'removed': {
      const { [id]: _gone, ...threads } = state.threads;
      set({ rooms: state.rooms?.filter((r) => r._uuid !== id) ?? null, threads, selected: state.selected === id ? 0 : state.selected });
      return null;
    }
    default:
      return null;
  }
};

/** ເຫດການໃນກຸ່ມ — ຄຳດຽວກັບ app (ChatMessage.eventText) */
const EVENT_TEXT: Record<string, string> = { created: 'chatEvCreated', added: 'chatEvAdded', removed: 'chatEvRemoved', left: 'chatEvLeft', renamed: 'chatEvRenamed', admin: 'chatEvAdmin' };
export const eventText = (m: Pick<ChatMessage, 'body' | 'sender'>, t: (key: string) => string) => {
  let event: { e?: string; name?: string; who?: { _uuid: number; first_name: string; last_name: string | null }[] };
  try {
    event = JSON.parse(m.body ?? '{}');
  } catch {
    return '';
  }
  const personOf = (p: { _uuid: number; first_name: string; last_name: string | null }) => (p._uuid === myEmployeeId() ? t('chatYou') : nameOf(p));
  const key = EVENT_TEXT[event.e ?? ''];
  return !key ? '' : t(key).replace('{by}', () => personOf(m.sender)).replace('{who}', () => (event.who ?? []).map(personOf).join(', ')).replace('{name}', () => event.name ?? '');
};

export const chatPreview = (m: Pick<ChatMessage, 'kind' | 'body' | 'deleted' | 'sender'> & { file?: ChatFile | null; file_name?: string | null }, t: (key: string) => string) => {
  if (m.deleted) return t('chatDeleted');
  if (m.kind === 'system') return eventText(m, t);
  const name = m.file?.name ?? m.file_name;
  if (m.kind === 'image') return `📷 ${m.body ?? t('chatPicture')}`;
  if (m.kind === 'voice') return `🎤 ${t('chatVoice')}`;
  if (m.kind === 'file') return `📎 ${name ?? t('chatFile')}`;
  return (m.body ?? '').replace(/\s+/g, ' ');
};
