import { CONFIG, getApi, getToken, postApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { notifyDataChanged, type DataKind } from '../../utils/hook/useDataChanged';
import { goToLogin } from '../../utils/session';

/**
 * ຜູ້ຊ່ວຍ AI ຂອງໜ້າເວັບ — GET /ai/status (ເປີດໃຊ້ບໍ, ຖາມໄດ້ອີກຈັກເທື່ອ) ແລະ POST /ai/chat (ຄຳຕອບເປັນສາຍ NDJSON).
 * ບົດສົນທະນາເກັບໃນເຄື່ອງນີ້ເທົ່ານັ້ນ ແຍກຕາມ ບໍລິສັດ + ຜູ້ໃຊ້ (cid / sub ຂອງ token) — server ບໍ່ເກັບ
 */

export type AiRole = 'user' | 'assistant';

/** ບັດລາຍການທີ່ AI ກະກຽມ — ບັນທຶກແທ້ເມື່ອຜູ້ໃຊ້ກົດ "ບັນທຶກ" (ສົ່ງ payload ໄປ endpoint ດ້ວຍ token ຂອງຜູ້ໃຊ້) */
export type AiActionKind = 'income' | 'expense' | 'transfer';
export type AiActionStatus = 'pending' | 'saving' | 'done' | 'cancelled' | 'error';
export type AiAction = {
  id: string;
  kind: AiActionKind;
  endpoint: string;
  /** key = ຊື່ຊ່ອງ (ແປໃນໜ້າເວັບ), label = ຊື່ທີ່ server ໃຫ້ມາ (ລາຍການ, ອາກອນ) */
  lines: { key: string; label?: string; value: string }[];
  total: string;
  payload: Record<string, unknown>;
  status: AiActionStatus;
  /** ເລກທີເອກະສານຫຼັງບັນທຶກ */
  number?: string;
  /** ເຫດຜົນທີ່ບັນທຶກບໍ່ສຳເລັດ */
  message?: string;
};

/** ໜ້າຕ່າງທີ່ AI ເປີດໃຫ້ */
export type AiOpened = { window: string; rail: string; tab: string; label: string };

export type AiMessage = {
  id: string;
  role: AiRole;
  content: string;
  /** ກຳລັງຕອບ */
  pending?: boolean;
  /** ຂໍ້ມູນທີ່ AI ກຳລັງອ່ານ / ອ່ານແລ້ວ (ຊື່ສັ້ນ) */
  steps?: string[];
  /** ຄຳຕອບຜິດພາດ — ບໍ່ສົ່ງກັບໄປໃຫ້ AI */
  error?: boolean;
  actions?: AiAction[];
  opened?: AiOpened[];
};

/** endpoint ທີ່ບັດສົ່ງໄປໄດ້ ແລະ ຂໍ້ມູນທີ່ປ່ຽນ (ໜ້າທີ່ເປີດຢູ່ໂຫຼດຄືນ) — ນອກນີ້ບໍ່ສົ່ງ */
const ACTION_ENDPOINTS: Record<AiActionKind, { endpoint: string; changes: DataKind[] }> = {
  income: { endpoint: '/income/create', changes: ['income', 'treasury'] },
  expense: { endpoint: '/expense/create', changes: ['expense', 'treasury'] },
  transfer: { endpoint: '/transfer-money/create', changes: ['treasury'] },
};

const KINDS = Object.keys(ACTION_ENDPOINTS) as AiActionKind[];
const STATUSES: AiActionStatus[] = ['pending', 'saving', 'done', 'cancelled', 'error'];

/** event / ບົດທີ່ເກັບໄວ້ → ບັດທີ່ກວດແລ້ວ (ຮູບແບບຜິດ = null) */
export const actionOf = (raw: any): AiAction | null => {
  if (!raw || typeof raw !== 'object' || !KINDS.includes(raw.kind)) return null;
  if (raw.endpoint !== ACTION_ENDPOINTS[raw.kind as AiActionKind].endpoint) return null;
  if (!raw.payload || typeof raw.payload !== 'object' || Array.isArray(raw.payload)) return null;
  const lines = Array.isArray(raw.lines)
    ? raw.lines
        .filter((line: any) => line && typeof line.key === 'string' && typeof line.value === 'string')
        .map((line: any) => ({ key: line.key, value: line.value, ...(typeof line.label === 'string' ? { label: line.label } : {}) }))
    : [];
  // ກຳລັງບັນທຶກຕອນປິດໜ້າເວັບ = ບໍ່ຮູ້ຜົນ → ໃຫ້ກວດ ແລະ ກົດໃໝ່ (server ກວດຊ້ຳບໍ່ໄດ້ — ຜູ້ໃຊ້ເບິ່ງລາຍການກ່ອນ)
  const status: AiActionStatus = raw.status === 'saving' ? 'error' : STATUSES.includes(raw.status) ? raw.status : 'pending';
  return {
    id: String(raw.id ?? Math.random()),
    kind: raw.kind,
    endpoint: raw.endpoint,
    lines,
    total: String(raw.total ?? ''),
    payload: raw.payload,
    status,
    ...(typeof raw.number === 'string' ? { number: raw.number } : {}),
    ...(typeof raw.message === 'string' ? { message: raw.message } : raw.status === 'saving' ? { message: 'unknown' } : {}),
  };
};

const openedOf = (raw: any): AiOpened | null =>
  raw && typeof raw.window === 'string' && typeof raw.label === 'string'
    ? { window: raw.window, rail: typeof raw.rail === 'string' ? raw.rail : raw.window, tab: typeof raw.tab === 'string' ? raw.tab : '', label: raw.label }
    : null;

/** ບັນທຶກບັດ — ຄືນເລກທີເອກະສານ (ຖ້າມີ); ຜິດພາດ = ໂຍນ AiError ພ້ອມຂໍ້ຄວາມຂອງ server */
export const saveAction = async (action: AiAction) => {
  const target = ACTION_ENDPOINTS[action.kind];
  if (!target || action.endpoint !== target.endpoint) throw new AiError('invalid');
  try {
    const res = await postApi(target.endpoint, action.payload);
    notifyDataChanged(...target.changes);
    const number = res.data?.data?.number;
    return typeof number === 'string' ? number : undefined;
  } catch (error) {
    throw new AiError(getErrorMessage(error));
  }
};

export type AiStatus = { enabled: boolean; limit: number; left: number };

export const fetchAiStatus = async (): Promise<AiStatus> => {
  const res = await getApi('/ai/status');
  const data = res.data ?? {};
  return { enabled: data.enabled === true, limit: Number(data.limit) || 0, left: Number(data.left) || 0 };
};

/** ບົດສົນທະນາທີ່ຈື່ໄວ້ / ສົ່ງໃຫ້ AI */
const KEEP = 30;
const SEND = 12;

/** cid:sub ຈາກ token (base64url) — ອ່ານບໍ່ໄດ້ = null (ບໍ່ເກັບ) */
const ownerKey = () => {
  const token = getToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload?.sub ? `ai-chat:${payload.cid ?? 0}:${payload.sub}` : null;
  } catch {
    return null;
  }
};

export const loadHistory = (): AiMessage[] => {
  const key = ownerKey();
  if (!key) return [];
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(rows)
      ? rows
          .filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
          .map((m) => {
            const actions = Array.isArray(m.actions) ? m.actions.map(actionOf).filter(Boolean) : [];
            const opened = Array.isArray(m.opened) ? m.opened.map(openedOf).filter(Boolean) : [];
            return {
              id: String(m.id ?? Math.random()),
              role: m.role,
              content: m.content,
              error: m.error === true,
              ...(actions.length ? { actions } : {}),
              ...(opened.length ? { opened } : {}),
            } as AiMessage;
          })
      : [];
  } catch {
    return [];
  }
};

export const saveHistory = (messages: AiMessage[]) => {
  const key = ownerKey();
  if (!key) return;
  const rows = messages
    .filter((m) => !m.pending && (m.content || m.actions?.length || m.opened?.length))
    .slice(-KEEP)
    .map(({ id, role, content, error, actions, opened }) => ({
      id,
      role,
      content,
      ...(error ? { error } : {}),
      ...(actions?.length ? { actions } : {}),
      ...(opened?.length ? { opened } : {}),
    }));
  try {
    if (rows.length) localStorage.setItem(key, JSON.stringify(rows));
    else localStorage.removeItem(key);
  } catch {
    /* ບ່ອນເກັບເຕັມ — ບໍ່ເປັນຫຍັງ */
  }
};

const KIND_NAMES: Record<AiActionKind, string> = { income: 'ລາຍຮັບ', expense: 'ລາຍຈ່າຍ', transfer: 'ໂອນເງິນ' };

/** ຜົນຂອງບັດ ສຳລັບ AI (ພາສາລາວ ຄືກັບທີ່ຄຳສັ່ງຂອງ AI ອະທິບາຍໄວ້) */
const actionNote = (action: AiAction) => {
  const outcome =
    action.status === 'done' ? `ບັນທຶກແລ້ວ${action.number ? ` ເລກທີ ${action.number}` : ''}`
    : action.status === 'cancelled' ? 'ຜູ້ໃຊ້ຍົກເລີກ'
    : action.status === 'error' ? `ບັນທຶກບໍ່ສຳເລັດ${action.message && action.message !== 'unknown' ? `: ${action.message}` : ''}`
    : 'ຍັງບໍ່ໄດ້ກົດບັນທຶກ';
  return `[ບັດ ${KIND_NAMES[action.kind]} ${action.total} — ${outcome}]`;
};

/** ຂໍ້ຄວາມຂອງ AI + ສິ່ງທີ່ເຮັດ (ເປີດໜ້າຕ່າງ / ບັດ ແລະ ຜົນ) — AI ຮູ້ວ່າບັດໃດບັນທຶກແລ້ວ */
const contentToSend = (m: AiMessage) =>
  [
    m.content.trim(),
    ...(m.opened ?? []).map((o) => `[ເປີດ ${o.label}]`),
    ...(m.actions ?? []).map(actionNote),
  ].filter(Boolean).join('\n');

/** ຂໍ້ຄວາມທີ່ສົ່ງໃຫ້ AI: ບໍ່ເອົາອັນຜິດພາດ, ສະເພາະ SEND ອັນຫຼ້າສຸດ */
export const historyToSend = (messages: AiMessage[]) =>
  messages
    .filter((m) => !m.error && !m.pending)
    .map((m) => ({ role: m.role, content: m.role === 'assistant' ? contentToSend(m) : m.content.trim() }))
    .filter((m) => m.content)
    .slice(-SEND);

export type AiEvent =
  | { type: 'step'; label: string }
  | { type: 'open'; window: string; rail: string; tab: string; label: string }
  | { type: 'action'; action: unknown }
  | { type: 'text'; delta: string }
  | { type: 'reset' }
  | { type: 'reply'; reply: string; left: number }
  | { type: 'error'; message: string };

/** ຂໍ້ຄວາມຜິດພາດທີ່ສະແດງໃຫ້ຜູ້ໃຊ້ (ຈາກ server ຫຼື ເນັດ) */
export class AiError extends Error {}

/**
 * ຖາມ AI — ອ່ານຄຳຕອບເປັນສາຍ (ແຕ່ລະແຖວ = event) ແລ້ວສົ່ງໃຫ້ onEvent; ຜິດພາດກ່ອນເລີ່ມ (4xx / 5xx) = ໂຍນ AiError
 */
export const askAi = async (
  messages: { role: AiRole; content: string }[],
  lang: string,
  onEvent: (event: AiEvent) => void,
  signal: AbortSignal,
) => {
  const res = await fetch(`${CONFIG.URLAPI}/ai/chat`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${getToken() ?? ''}`, 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
    body: JSON.stringify({ messages, lang }),
    signal,
  });
  if (res.status === 401) {
    goToLogin();
    throw new AiError('');
  }
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null);
    throw new AiError(String(data?.message ?? `HTTP ${res.status}`));
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  const flush = (line: string) => {
    if (!line.trim()) return;
    try {
      onEvent(JSON.parse(line) as AiEvent);
    } catch {
      /* ແຖວເສຍ — ຂ້າມ */
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let cut = buffer.indexOf('\n');
    while (cut >= 0) {
      flush(buffer.slice(0, cut));
      buffer = buffer.slice(cut + 1);
      cut = buffer.indexOf('\n');
    }
  }
  flush(buffer);
};
