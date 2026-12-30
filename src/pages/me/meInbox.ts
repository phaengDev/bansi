import { useEffect, useSyncExternalStore } from 'react';
import { CONFIG, getApi } from '../../utils/configApi';
import type { ApprovalKind, MyApprovals, MyNotification, MyNotificationData } from './meApi';
import { refreshAccountingPending } from '../account/accountingPending';
import { goToLogin } from '../../utils/session';
import { translateText } from '../../context/LanguageContext';
import { nameOf } from './chat/chatApi';
import { chatPreview, receiveChat, refreshChats, roomOf } from './chat/chatStore';

/**
 * ກ່ອງຂອງຂ້ອຍ — ຄຳຂໍທີ່ລໍຂ້ອຍອະນຸມັດ (GET /approve/me) ແລະ ແຈ້ງເຕືອນ (GET /notification/me).
 * ໂຫຼດບ່ອນດຽວແລ້ວໃຊ້ຮ່ວມກັນ: ຕົວເລກໃນໄອຄອນ desktop, ແຖບຊ້າຍຂອງໜ້າຕ່າງ ແລະ ໜ້າແຈ້ງເຕືອນ.
 * ໂຫຼດທຸກນາທີ ແລະ ຕອນກັບມາເບິ່ງແທັບ ຂະນະທີ່ມີບ່ອນໃຊ້ຢູ່; ອະນຸມັດ / ອ່ານແລ້ວ → refreshMyInbox().
 * ແຊັດ (chat/chatStore) ໃຊ້ສາຍ ແລະ ຮອບໂຫຼດດຽວກັນ. ແຈ້ງເຕືອນໃໝ່ມາທັນທີຜ່ານ /notification/me/stream — arrived = ອັນລ່າສຸດທີ່ຫາກໍ່ມາ (ປຸ່ມ "ຂອງຂ້ອຍ" ສະແດງຟອງ)
 */
export type MyInbox = {
  approvals: MyApprovals | null;
  notifications: MyNotificationData | null;
  /** ປະຊຸມທີ່ລໍຂ້ອຍ: ຕອບຮັບ, ຂຽນ / ອະນຸມັດບົດບັນທຶກ, ຮັບຊາບ (GET /meeting/me/pending) */
  meetings: number;
  loaded: boolean;
  arrived: MyNotification | null;
};

const KINDS: ApprovalKind[] = ['team', 'leave', 'correction', 'advance', 'budget', 'movement', 'overtime', 'swap'];
const POLL_MS = 60_000;
const NO_APPROVALS: MyApprovals = {
  rights: { team: false, leave: false, correction: false, advance: false, budget: false, movement: false, overtime: false, swap: false },
  pending: { team: 0, leave: 0, correction: 0, advance: 0, budget: 0, movement: 0, overtime: 0, swap: 0 },
};

let state: MyInbox = { approvals: null, notifications: null, meetings: 0, loaded: false, arrived: null };
/** API ຕອບ 4xx (ລຸ້ນເກົ່າ / ບໍລິສັດບໍ່ມີໂມດູນ HR) — ເຊົາຖາມ ຈົນກວ່າຈະໂຫຼດໜ້າໃໝ່ */
let meetingsOff = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

let running: Promise<void> | null = null;
/** ໂຫຼດໃໝ່ (ກຳລັງໂຫຼດຢູ່ = ລໍອັນເກົ່າ) — ອັນໃດລົ້ມ (ເນັດຂາດ / ບໍ່ໄດ້ຜູກ) ຄົງຄ່າເກົ່າໄວ້ */
export const refreshMyInbox = () => {
  running ??= (async () => {
    refreshChats();
    const [approvals, notifications, meetings] = await Promise.allSettled([
      getApi('/approve/me'), getApi('/notification/me'), meetingsOff ? Promise.resolve(null) : getApi('/meeting/me/pending'),
    ]);
    if (meetings.status === 'rejected' && (meetings.reason?.response?.status ?? 500) < 500) meetingsOff = true;
    // ຮັບສະເພາະຮູບແບບທີ່ຖືກ (API ເກົ່າ / ຜິດພາດ = ຄືບໍ່ມີສິດ / ບໍ່ມີແຈ້ງເຕືອນ — ບໍ່ໃຫ້ໜ້າພັງ)
    const a = approvals.status === 'fulfilled' ? approvals.value.data : undefined;
    const n = notifications.status === 'fulfilled' ? notifications.value.data : undefined;
    state = {
      ...state,
      approvals: a === undefined ? state.approvals : a?.rights && a?.pending ? a : NO_APPROVALS,
      notifications: n === undefined ? state.notifications : Array.isArray(n?.data) ? { data: n.data, unread: Number(n.unread) || 0 } : { data: [], unread: 0 },
      meetings: meetingsOff ? 0 : meetings.status === 'fulfilled' ? Number(meetings.value?.data?.total) || 0 : state.meetings,
      loaded: true,
    };
    if (a) localStorage.setItem(BUDGET_SHOWN, a.budget?.show ? '1' : '0');
    emit();
  })().finally(() => {
    running = null;
  });
  return running;
};

/** ອ່ານແລ້ວ (ກ່ອນເຊີບເວີຕອບ) — ຕົວເລກຫຼຸດທັນທີ; id ບໍ່ໃສ່ = ທັງໝົດ */
export const markReadLocally = (id?: number) => {
  const current = state.notifications;
  if (!current) return;
  const data = current.data.map((n) => (id === undefined || n._uuid === id ? { ...n, is_new: false } : n));
  state = { ...state, notifications: { data, unread: id === undefined ? 0 : Math.max(0, current.unread - (current.data.some((n) => n._uuid === id && n.is_new) ? 1 : 0)) } };
  emit();
};

/** ແຈ້ງເຕືອນໃໝ່ຈາກ stream — ເພີ່ມເທິງສຸດ, ຕົວເລກ +1 ທັນທີ; ກ່ຽວກັບການອະນຸມັດ → ໂຫຼດຕົວເລກລໍອະນຸມັດໃໝ່ */
const receive = (raw: MyNotification) => {
  const current = state.notifications ?? { data: [], unread: 0 };
  if (!raw?._uuid || current.data.some((n) => n._uuid === raw._uuid)) return;
  const n: MyNotification = { _uuid: raw._uuid, type: raw.type, title: raw.title, body: raw.body, ref: raw.ref, is_new: true, createdAt: raw.createdAt };
  state = { ...state, notifications: { data: [n, ...current.data], unread: current.unread + 1 }, arrived: n };
  emit();
  if (n.type === 'approval' || n.type === 'meeting' || n.type === 'budget' || (n.ref ?? '').startsWith('approve')) refreshMyInbox();
  // HR ສົ່ງວຽກມາໃຫ້ບັນຊີ → ຕົວເລກເທິງໄອຄອນ ແລະ ໜ້າຈ່າຍເງິນ ອັບເດດທັນທີ
  if (n.type === 'accounting') refreshAccountingPending();
};

/** ແຊັດທີ່ຫາກໍ່ມາ (ຫ້ອງບໍ່ໄດ້ເປີດຢູ່) → ຟອງຄືກັບແຈ້ງເຕືອນ, ກົດ = ເປີດຫ້ອງນັ້ນ; ບໍ່ຢູ່ໃນລາຍການແຈ້ງເຕືອນ */
const receiveChatEvent = (raw: Parameters<typeof receiveChat>[0]) => {
  const m = receiveChat(raw);
  if (!m) return;
  const group = roomOf(m.chat_id)?.name;
  state = { ...state, arrived: { _uuid: -m._uuid, type: 'chat', title: [group, nameOf(m.sender)].filter(Boolean).join(' · '), body: chatPreview(m, translateText), ref: `chat:${m.chat_id}`, is_new: false, createdAt: m.createdAt } };
  emit();
};

/** ລືມອັນທີ່ຫາກໍ່ມາ (ຟອງປິດແລ້ວ) */
export const dismissArrived = () => {
  if (!state.arrived) return;
  state = { ...state, arrived: null };
  emit();
};

/**
 * ຟັງ GET /notification/me/stream (Server-Sent Events) ຜ່ານ fetch — EventSource ສົ່ງ token ໃນ header ບໍ່ໄດ້.
 * ຫຼຸດ (ເນັດ / server restart) → ຕໍ່ໃໝ່ 10 s, 20 s … ສູງສຸດ 60 s; 4xx (ບໍ່ໄດ້ຜູກພະນັກງານ / token ໝົດ) = ຢຸດ
 */
let stream: AbortController | null = null;
let retry: number | undefined;
let backoff = 10_000;
let reconnecting = false;
const connect = async () => {
  const token = localStorage.getItem('token');
  if (!token || typeof ReadableStream === 'undefined') return;
  const controller = new AbortController();
  stream = controller;
  try {
    const res = await fetch(`${CONFIG.URLAPI}/notification/me/stream`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
      signal: controller.signal,
    });
    if (res.status === 401) return goToLogin();
    if (res.status >= 400 && res.status < 500) return;
    if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
    // ຕໍ່ຄືນຫຼັງຫຼຸດສາຍ — ຂໍ້ຄວາມທີ່ມາລະຫວ່າງນັ້ນ
    if (reconnecting) refreshChats();
    reconnecting = false;
    backoff = 10_000;
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value.replace(/\r\n/g, '\n');
      let cut = buffer.indexOf('\n\n');
      while (cut >= 0) {
        const block = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        const event = /^event: ?(.*)$/m.exec(block)?.[1];
        const data = block.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n');
        if (data && (event === 'notification' || event === 'chat')) {
          try {
            if (event === 'chat') receiveChatEvent(JSON.parse(data));
            else receive(JSON.parse(data) as MyNotification);
          } catch {
            /* ແຖວເສຍ — ຂ້າມ */
          }
        }
        cut = buffer.indexOf('\n\n');
      }
    }
  } catch {
    if (controller.signal.aborted) return;
  }
  if (stream !== controller) return;
  stream = null;
  reconnecting = true;
  retry = window.setTimeout(connect, backoff);
  backoff = Math.min(backoff * 2, 60_000);
};

let users = 0;
let timer: number | undefined;
const onVisible = () => {
  if (document.visibilityState === 'visible') refreshMyInbox();
};
const start = () => {
  refreshMyInbox();
  timer = window.setInterval(refreshMyInbox, POLL_MS);
  document.addEventListener('visibilitychange', onVisible);
  connect();
};
const stop = () => {
  window.clearInterval(timer);
  document.removeEventListener('visibilitychange', onVisible);
  window.clearTimeout(retry);
  stream?.abort();
  stream = null;
  backoff = 10_000;
};

/** enabled = false (ບັນຊີບໍ່ໄດ້ຜູກກັບພະນັກງານ) — ບໍ່ໂຫຼດ */
export const useMyInbox = (enabled = true) => {
  useEffect(() => {
    if (!enabled) return undefined;
    users += 1;
    if (users === 1) start();
    return () => {
      users -= 1;
      if (!users) stop();
    };
  }, [enabled]);
  return useSyncExternalStore(subscribe, () => state);
};

/** ສິດອະນຸມັດປະເພດໃດໜຶ່ງ (ລວມເປັນຫົວໜ້າທີມ) — null = ຍັງບໍ່ຮູ້ */
export const canApprove = (inbox: MyInbox) => (inbox.approvals ? KINDS.some((k) => inbox.approvals!.rights[k]) : null);

/** ຈຳນວນທີ່ລໍຂ້ອຍອະນຸມັດ (ທຸກປະເພດທີ່ມີສິດ) */
export const pendingApprovals = (inbox: MyInbox) =>
  inbox.approvals ? KINDS.reduce((sum, k) => sum + (inbox.approvals!.rights[k] ? Number(inbox.approvals!.pending[k]) || 0 : 0), 0) : 0;

/** ປະຊຸມທີ່ລໍຂ້ອຍເຮັດ */
export const pendingMeetings = (inbox: MyInbox) => inbox.meetings;

const BUDGET_SHOWN = 'myBudgetShown';
/** ສະແດງເມນູ ສະເໜີງົບຂອງຂ້ອຍ ບໍ — ກ່ອນໂຫຼດແລ້ວ ໃຊ້ຄຳຕອບຂອງເທື່ອກ່ອນ (ເປີດໜ້າຕ່າງຄືນຫຼັງໂຫຼດເວັບໃໝ່ໄດ້) */
export const useShowsMyBudget = () => useSyncExternalStore(subscribe, () => state.approvals?.budget?.show ?? (!state.approvals && localStorage.getItem(BUDGET_SHOWN) === '1'));

/** ໃບສະເໜີງົບຂອງຂ້ອຍທີ່ຕ້ອງເຮັດຕໍ່: ສະຫຼຸບ ຫຼື ແກ້ */
export const budgetTodo = (inbox: MyInbox) => (inbox.approvals?.budget ? inbox.approvals.budget.to_settle + inbox.approvals.budget.returned : 0);

export const unreadNotifications = (inbox: MyInbox) => inbox.notifications?.unread ?? 0;

export const APPROVAL_KINDS = KINDS;
