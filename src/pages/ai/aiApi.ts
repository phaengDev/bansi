import { CONFIG, getApi, getToken, postApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { dataKindOf, notifyDataChanged, type DataKind } from '../../utils/hook/useDataChanged';
import { goToLogin } from '../../utils/session';
import { refreshHrPending } from '../hr/hrPending';
import { refreshMyInbox } from '../me/meInbox';
import { dropAllFiles, fileBlob, sendableFiles, type AiFile } from './aiFiles';

/**
 * ຜູ້ຊ່ວຍ AI ຂອງໜ້າເວັບ — GET /ai/status (ເປີດໃຊ້ບໍ, ຖາມໄດ້ອີກຈັກເທື່ອ) ແລະ POST /ai/chat (ຄຳຕອບເປັນສາຍ NDJSON).
 * ບົດສົນທະນາເກັບໃນເຄື່ອງນີ້ເທົ່ານັ້ນ ແຍກຕາມ ບໍລິສັດ + ຜູ້ໃຊ້ (cid / sub ຂອງ token) — server ບໍ່ເກັບ
 */

export type AiRole = 'user' | 'assistant';

/** ບັດລາຍການທີ່ AI ກະກຽມ — ບັນທຶກແທ້ເມື່ອຜູ້ໃຊ້ກົດ "ບັນທຶກ" (ສົ່ງ payload ໄປ endpoint ດ້ວຍ token ຂອງຜູ້ໃຊ້) */
export type AiActionKind = 'income' | 'expense' | 'transfer' | 'journal' | 'work';
export type AiActionStatus = 'pending' | 'saving' | 'done' | 'cancelled' | 'error';
export type AiAction = {
  id: string;
  kind: AiActionKind;
  endpoint: string;
  /** ສະເພາະ work (ວຽກອື່ນໆ — ຊື່ ແລະ ໄອຄອນມາຈາກ server) */
  method?: 'POST' | 'PUT';
  title?: string;
  icon?: string;
  /** ປຸ່ມຂອງບັດ — ບໍ່ມີ = ບັນທຶກ */
  verb?: 'approve' | 'reject' | 'send';
  /** ໜ້າຕ່າງທີ່ເບິ່ງຜົນໄດ້ */
  view?: { window: string; rail: string; tab: string };
  changes?: DataKind[];
  /** key = ຊື່ຊ່ອງ (ແປໃນໜ້າເວັບ), label = ຊື່ທີ່ server ໃຫ້ມາ (ລາຍການ, ອາກອນ) */
  lines: { key: string; label?: string; value: string }[];
  /** ວ່າງ = ວຽກທີ່ບໍ່ແມ່ນເງິນ */
  total: string;
  /** ຍອດເປັນຕົວເລກ — ລວມຍອດຂອງຫຼາຍບັດ */
  amount?: number;
  currency?: string;
  /** ແຖວໜີ້ / ມີ ຂອງໃບບັນທຶກທົ່ວໄປ */
  entries?: { account: string; debit: string; credit: string; note?: string }[];
  /** ໄຟລ໌ຂອງບົດສົນທະນາທີ່ແນບໄປກັບລາຍການ */
  file?: { id: string; name: string };
  payload: Record<string, unknown>;
  status: AiActionStatus;
  /** ເລກທີເອກະສານຫຼັງບັນທຶກ */
  number?: string;
  /** ເຫດຜົນທີ່ບັນທຶກບໍ່ສຳເລັດ ຫຼື ຂໍ້ຄວາມຂອງ server ຫຼັງບັນທຶກ (ເຊັ່ນ ຂ້າມຄົນທີ່ມີແລ້ວ) */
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
  /** ໄຟລ໌ທີ່ຜູ້ໃຊ້ແນບ (ຕົວໄຟລ໌ຢູ່ aiFiles.ts) */
  files?: AiFile[];
  /** ຂັ້ນຕໍ່ໄປຂອງວຽກ ຫຼັງບັນທຶກທຸກບັດ; nextDone = ສັ່ງຕໍ່ໄປແລ້ວ */
  next?: string;
  nextDone?: boolean;
  /** ລົມກັນດ້ວຍສຽງ — AI ຈື່ຂໍ້ຄວາມໄວ້ ແຕ່ໜ້າຈໍບໍ່ສະແດງ; seconds = ລົມກັນດົນເທົ່າໃດ (0 = ຍັງລົມຢູ່) */
  talk?: { id: string; seconds: number };
  /** ຂໍ້ຄວາມສຽງ (ປຸ່ມໄມ) — content = ສິ່ງທີ່ເວົ້າ; seconds = ຍາວເທົ່າໃດ (0 = ຍັງບໍ່ຮູ້). ຕົວສຽງຢູ່ useVoiceNotes ຈົນປິດໜ້າເວັບ */
  voice?: { seconds: number };
};

/** endpoint ທີ່ບັດສົ່ງໄປໄດ້ ແລະ ຂໍ້ມູນທີ່ປ່ຽນ (ໜ້າທີ່ເປີດຢູ່ໂຫຼດຄືນ); work = ທາງຂອງ API ທີ່ server ກຳນົດໃຫ້ແຕ່ລະວຽກ */
const ACTION_ENDPOINTS: Record<Exclude<AiActionKind, 'work'>, { endpoint: string; changes: DataKind[] }> = {
  income: { endpoint: '/income/create', changes: ['income', 'treasury'] },
  expense: { endpoint: '/expense/create', changes: ['expense', 'treasury'] },
  transfer: { endpoint: '/transfer-money/create', changes: ['treasury'] },
  journal: { endpoint: '/journal-entry/create', changes: ['journal-entry'] },
};
/** ທາງພາຍໃນ API ເທົ່ານັ້ນ: ຂຶ້ນຕົ້ນດ້ວຍ / ໂຕດຽວ, ບໍ່ມີ // ຫຼື .. */
const WORK_PATH = /^(?:\/[A-Za-z0-9_-]+(?:%3D){0,2})+$/;

/** ຂໍ້ມູນອື່ນທີ່ປ່ຽນນຳກັນ (ຈ່າຍໃບບິນ = ຍອດຄ້າງຂອງໃບບິນປ່ຽນ) */
const ALSO_CHANGES: Record<string, DataKind[]> = {
  'partner-payment': ['partner-doc', 'partner'],
  'partner-doc': ['partner'],
  leave: ['attendance', 'approve'],
  correction: ['attendance', 'approve'],
  overtime: ['attendance', 'approve'],
  advance: ['approve'],
  movement: ['employee', 'approve'],
  holiday: ['attendance'],
};
/** ວຽກທີ່ມີຕົວເລກລໍຖ້າຢູ່ເມນູ / ໄອຄອນ */
const COUNTED = ['leave', 'correction', 'overtime', 'advance', 'movement', 'meeting', 'task'];

const KINDS: AiActionKind[] = ['income', 'expense', 'transfer', 'journal', 'work'];
const STATUSES: AiActionStatus[] = ['pending', 'saving', 'done', 'cancelled', 'error'];
const VERBS = ['approve', 'reject', 'send'];

const allowedEndpoint = (kind: AiActionKind, endpoint: unknown): endpoint is string =>
  typeof endpoint === 'string' && (kind === 'work' ? WORK_PATH.test(endpoint) : endpoint === ACTION_ENDPOINTS[kind].endpoint);

const isText = (value: unknown): value is string => typeof value === 'string';

/** event / ບົດທີ່ເກັບໄວ້ → ບັດທີ່ກວດແລ້ວ (ຮູບແບບຜິດ = null) */
export const actionOf = (raw: any): AiAction | null => {
  if (!raw || typeof raw !== 'object' || !KINDS.includes(raw.kind)) return null;
  const kind = raw.kind as AiActionKind;
  if (!allowedEndpoint(kind, raw.endpoint)) return null;
  if (kind === 'work' && !isText(raw.title)) return null;
  if (!raw.payload || typeof raw.payload !== 'object' || Array.isArray(raw.payload)) return null;
  const lines = Array.isArray(raw.lines)
    ? raw.lines
        .filter((line: any) => line && isText(line.key) && isText(line.value))
        .map((line: any) => ({ key: line.key, value: line.value, ...(isText(line.label) ? { label: line.label } : {}) }))
    : [];
  const entries = Array.isArray(raw.entries)
    ? raw.entries
        .filter((row: any) => row && isText(row.account))
        .map((row: any) => ({ account: row.account, debit: String(row.debit ?? ''), credit: String(row.credit ?? ''), ...(isText(row.note) ? { note: row.note } : {}) }))
    : [];
  // ກຳລັງບັນທຶກຕອນປິດໜ້າເວັບ = ບໍ່ຮູ້ຜົນ → ໃຫ້ກວດ ແລະ ກົດໃໝ່ (server ກວດຊ້ຳບໍ່ໄດ້ — ຜູ້ໃຊ້ເບິ່ງລາຍການກ່ອນ)
  const status: AiActionStatus = raw.status === 'saving' ? 'error' : STATUSES.includes(raw.status) ? raw.status : 'pending';
  return {
    id: String(raw.id ?? Math.random()),
    kind,
    endpoint: raw.endpoint,
    lines,
    total: String(raw.total ?? ''),
    payload: raw.payload,
    status,
    ...(raw.method === 'PUT' ? { method: 'PUT' as const } : {}),
    ...(isText(raw.title) ? { title: raw.title } : {}),
    ...(isText(raw.icon) && /^fa-[a-z0-9-]+$/.test(raw.icon) ? { icon: raw.icon } : {}),
    ...(VERBS.includes(raw.verb) ? { verb: raw.verb } : {}),
    ...(isText(raw.view?.window) ? { view: { window: raw.view.window, rail: isText(raw.view.rail) ? raw.view.rail : raw.view.window, tab: isText(raw.view.tab) ? raw.view.tab : '' } } : {}),
    ...(Array.isArray(raw.changes) ? { changes: raw.changes.filter(isText) } : {}),
    ...(Number.isFinite(raw.amount) && isText(raw.currency) ? { amount: raw.amount, currency: raw.currency } : {}),
    ...(entries.length ? { entries } : {}),
    ...(isText(raw.file?.id) && isText(raw.file?.name) ? { file: { id: raw.file.id, name: raw.file.name } } : {}),
    ...(isText(raw.number) ? { number: raw.number } : {}),
    ...(isText(raw.message) ? { message: raw.message } : raw.status === 'saving' ? { message: 'unknown' } : {}),
  };
};

const openedOf = (raw: any): AiOpened | null =>
  raw && typeof raw.window === 'string' && typeof raw.label === 'string'
    ? { window: raw.window, rail: typeof raw.rail === 'string' ? raw.rail : raw.window, tab: typeof raw.tab === 'string' ? raw.tab : '', label: raw.label }
    : null;

/** payload → multipart ພ້ອມໄຟລ໌ (ລາຍຮັບ / ລາຍຈ່າຍ ຮັບໄຟລ໌ໃນຊ່ອງ file_doct ຄືກັບຟອມ) */
const withFile = (payload: Record<string, unknown>, file: Blob, name: string) => {
  const body = new FormData();
  Object.entries(payload).forEach(([key, value]) => {
    if (value === null || value === undefined) return;
    body.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
  });
  body.append('file_doct', file, name);
  return body;
};

/**
 * ບັນທຶກບັດ — ຄືນເລກທີເອກະສານ ແລະ ຂໍ້ຄວາມຂອງ server (ຖ້າມີ); ຜິດພາດ = ໂຍນ AiError ພ້ອມຂໍ້ຄວາມຂອງ server
 */
export const saveAction = async (action: AiAction): Promise<{ number?: string; message?: string }> => {
  if (!allowedEndpoint(action.kind, action.endpoint)) throw new AiError('invalid');
  const blob = action.file && (action.kind === 'income' || action.kind === 'expense') ? fileBlob(action.file.id) : undefined;
  const body = blob ? withFile(action.payload, blob, action.file!.name) : action.payload;
  try {
    const res = action.method === 'PUT' ? await putApi(action.endpoint, body) : await postApi(action.endpoint, body);
    const area = dataKindOf(action.endpoint);
    notifyDataChanged(...(action.kind === 'work' ? [area, ...(ALSO_CHANGES[area] ?? []), ...(action.changes ?? [])] : ACTION_ENDPOINTS[action.kind].changes));
    if (COUNTED.includes(area)) {
      refreshHrPending();
      refreshMyInbox();
    }
    const number = res.data?.data?.number ?? res.data?.data?.entry_number ?? res.data?.data?.doc_number;
    const message = res.data?.message;
    return {
      ...(isText(number) ? { number } : {}),
      // ຂໍ້ຄວາມພາສາລາວຂອງວຽກ (ເຊັ່ນ "ບັນທຶກ 3 ຄົນ, ຂ້າມ 1") — ຂໍ້ຄວາມອັງກິດທົ່ວໄປບໍ່ສະແດງ
      ...(action.kind === 'work' && isText(message) && /[ກ-ໝ]/.test(message) ? { message } : {}),
    };
  } catch (error) {
    throw new AiError(getErrorMessage(error));
  }
};

export type AiStatus = {
  enabled: boolean;
  limit: number;
  left: number;
  /** ສຽງຂອງ server (Gemini) ໃຊ້ໄດ້ບໍ — browser ເຮັດບໍ່ໄດ້ຈຶ່ງໃຊ້ */
  voice: { listen: boolean; speak: boolean };
};

export const NO_STATUS: AiStatus = { enabled: false, limit: 0, left: 0, voice: { listen: false, speak: false } };

export const fetchAiStatus = async (): Promise<AiStatus> => {
  const res = await getApi('/ai/status');
  const data = res.data ?? {};
  return {
    enabled: data.enabled === true,
    limit: Number(data.limit) || 0,
    left: Number(data.left) || 0,
    voice: { listen: data.voice?.listen === true, speak: data.voice?.speak === true },
  };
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
            const files = Array.isArray(m.files) ? m.files.filter((f: any) => isText(f?.id) && isText(f?.name) && isText(f?.kind)) : [];
            return {
              id: String(m.id ?? Math.random()),
              role: m.role,
              content: m.content,
              error: m.error === true,
              ...(actions.length ? { actions } : {}),
              ...(opened.length ? { opened } : {}),
              ...(files.length ? { files } : {}),
              ...(isText(m.next) ? { next: m.next, nextDone: m.nextDone === true } : {}),
              ...(isText(m.talk?.id) ? { talk: { id: m.talk.id, seconds: Number(m.talk.seconds) || 0 } } : {}),
              ...(m.voice && typeof m.voice === 'object' ? { voice: { seconds: Number(m.voice.seconds) || 0 } } : {}),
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
    .filter((m) => !m.pending && (m.content || m.actions?.length || m.opened?.length || m.files?.length))
    .slice(-KEEP)
    .map(({ id, role, content, error, actions, opened, files, next, nextDone, talk, voice }) => ({
      id,
      role,
      content,
      ...(error ? { error } : {}),
      ...(actions?.length ? { actions } : {}),
      ...(opened?.length ? { opened } : {}),
      ...(files?.length ? { files } : {}),
      ...(next ? { next, nextDone } : {}),
      ...(talk ? { talk } : {}),
      ...(voice ? { voice } : {}),
    }));
  try {
    if (rows.length) localStorage.setItem(key, JSON.stringify(rows));
    else localStorage.removeItem(key);
  } catch {
    /* ບ່ອນເກັບເຕັມ — ບໍ່ເປັນຫຍັງ */
  }
};

const KIND_NAMES: Record<Exclude<AiActionKind, 'work'>, string> = { income: 'ລາຍຮັບ', expense: 'ລາຍຈ່າຍ', transfer: 'ໂອນເງິນ', journal: 'ໃບບັນທຶກບັນຊີ' };

/** ລາຍຮັບ / ລາຍຈ່າຍ: ຜູ້ຮັບ ແລະ ລາຍການ ບອກຄວາມຕ່າງຂອງແຕ່ລະໃບໄດ້ດີກວ່າບັນຊີເງິນ (ມັກເປັນອັນດຽວກັນໝົດ) — ວຽກອື່ນຕາມລຳດັບເດີມ */
const BRIEF_ORDER = ['date', 'title', 'payee', 'payer', 'category'];
const briefRank = (key: string) => (BRIEF_ORDER.includes(key) ? BRIEF_ORDER.indexOf(key) : BRIEF_ORDER.length);

/** ເນື້ອໃນຫຍໍ້ຂອງບັດ (ແຖວທຳອິດໆ) — ໃຫ້ AI ແລະ ຜູ້ໃຊ້ຮູ້ວ່າແມ່ນໃບໃດ ຕອນມີຫຼາຍບັດ */
export const actionBrief = (action: AiAction, count = 3) =>
  [...action.lines]
    .filter((line) => line.key !== 'item' && line.value)
    .sort((a, b) => briefRank(a.key) - briefRank(b.key))
    .slice(0, count)
    .map((line) => Array.from(line.value.replace(/\s+/g, ' ')).slice(0, 60).join(''))
    .join(' · ');

/** ຜົນຂອງບັດ ສຳລັບ AI (ພາສາລາວ ຄືກັບທີ່ຄຳສັ່ງຂອງ AI ອະທິບາຍໄວ້) */
const actionNote = (action: AiAction) => {
  const outcome =
    action.status === 'done' ? `ບັນທຶກແລ້ວ${action.number ? ` ເລກທີ ${action.number}` : ''}${action.message ? ` (${action.message})` : ''}`
    : action.status === 'cancelled' ? 'ຜູ້ໃຊ້ຍົກເລີກ'
    : action.status === 'error' ? `ບັນທຶກບໍ່ສຳເລັດ${action.message && action.message !== 'unknown' ? `: ${action.message}` : ''}`
    : 'ຍັງບໍ່ໄດ້ກົດບັນທຶກ';
  const name = action.kind === 'work' ? action.title : KIND_NAMES[action.kind];
  return `[ບັດ ${[name, action.total, actionBrief(action, 2)].filter(Boolean).join(' ')} — ${outcome}]`;
};

/** ຂໍ້ຄວາມຂອງ AI + ສິ່ງທີ່ເຮັດ (ເປີດໜ້າຕ່າງ / ບັດ ແລະ ຜົນ) — AI ຮູ້ວ່າບັດໃດບັນທຶກແລ້ວ */
const contentToSend = (m: AiMessage) =>
  [
    m.content.trim(),
    ...(m.opened ?? []).map((o) => `[ເປີດ ${o.label}]`),
    ...(m.actions ?? []).map(actionNote),
  ].filter(Boolean).join('\n');

export type AiTurn = { role: AiRole; content: string; files?: { id: string; name: string }[] };

/** ຂໍ້ຄວາມທີ່ສົ່ງໃຫ້ AI: ບໍ່ເອົາອັນຜິດພາດ, ສະເພາະ SEND ອັນຫຼ້າສຸດ; ໄຟລ໌ທີ່ບໍ່ຢູ່ແລ້ວ = ບອກ AI */
export const historyToSend = (messages: AiMessage[]): AiTurn[] => {
  const recent = messages
    .filter((m) => !m.error && !m.pending)
    .map((m) => ({ role: m.role, content: m.role === 'assistant' ? contentToSend(m) : m.content.trim(), files: m.files ?? [] }))
    .filter((m) => m.content || m.files.length)
    .slice(-SEND);
  const sendable = sendableFiles([...recent].reverse().flatMap((m) => m.files));
  return recent.map(({ role, content, files }) => {
    const here = files.filter((file) => sendable.has(file.id)).map(({ id, name }) => ({ id, name }));
    const gone = files.filter((file) => !sendable.has(file.id)).map((file) => file.name);
    const note = gone.length ? `[ໄຟລ໌ ${gone.join(', ')} ບໍ່ຢູ່ແລ້ວ]` : '';
    return { role, content: [note, content].filter(Boolean).join('\n'), ...(here.length ? { files: here } : {}) };
  });
};

/** ເລີ່ມບົດສົນທະນາໃໝ່ = ໄຟລ໌ເກົ່າອອກຈາກໜ່ວຍຄວາມຈຳ */
export const forgetFiles = dropAllFiles;

export type AiEvent =
  | { type: 'step'; label: string }
  | { type: 'open'; window: string; rail: string; tab: string; label: string }
  | { type: 'action'; action: unknown }
  | { type: 'text'; delta: string }
  | { type: 'reset' }
  | { type: 'next'; note: string }
  | { type: 'reply'; reply: string; left: number; written?: boolean }
  | { type: 'error'; message: string };

/** ຂໍ້ຄວາມຜິດພາດທີ່ສະແດງໃຫ້ຜູ້ໃຊ້ (ຈາກ server ຫຼື ເນັດ) */
export class AiError extends Error {}

/**
 * voice = ຖາມດ້ວຍສຽງ (ຕອບສັ້ນ ຟັງເຂົ້າໃຈ);
 * written = ສະແດງເປັນຂໍ້ຄວາມໄດ້ ຖ້າຜູ້ໃຊ້ຂໍໃນສຽງ → event reply ມີ written: true ແລະ ບໍ່ຕ້ອງອ່ານອອກສຽງ
 */
type AiQuestion = { messages: AiTurn[]; lang: string; voice?: boolean; written?: boolean };

/** ມີໄຟລ໌ = multipart (payload + files, ຊື່ໄຟລ໌ = id), ບໍ່ມີ = JSON */
const bodyOf = (payload: AiQuestion) => {
  const ids = payload.messages.flatMap((m) => m.files ?? []).map((file) => file.id);
  if (!ids.length) return JSON.stringify(payload);
  const form = new FormData();
  form.append('payload', JSON.stringify(payload));
  ids.forEach((id) => {
    const blob = fileBlob(id);
    if (blob) form.append('files', blob, id);
  });
  return form;
};

/**
 * ຖາມ AI — ອ່ານຄຳຕອບເປັນສາຍ (ແຕ່ລະແຖວ = event) ແລ້ວສົ່ງໃຫ້ onEvent; ຜິດພາດກ່ອນເລີ່ມ (4xx / 5xx) = ໂຍນ AiError
 */
export const askAi = async (
  payload: AiQuestion,
  onEvent: (event: AiEvent) => void,
  signal: AbortSignal,
) => {
  const body = bodyOf(payload);
  const res = await fetch(`${CONFIG.URLAPI}/ai/chat`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getToken() ?? ''}`,
      Accept: 'application/x-ndjson',
      // multipart: browser ໃສ່ boundary ເອງ
      ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}),
    },
    body,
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
