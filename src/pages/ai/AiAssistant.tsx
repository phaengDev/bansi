import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage, useT } from '../../context/LanguageContext';
import { openWindowPage } from '../account/windowMemory';
import { useStackLayer } from '../../components/Elements/windowStack';
import { useIsTouch } from '../../utils/hook/useMediaQuery';
import { Notific } from '../../utils/Notification';
import AiActionList from './AiActionList';
import AiComposer from './AiComposer';
import AiFileChip from './AiFileChip';
import AiIcon from './AiIcon';
import AiMarkdown from './AiMarkdown';
import AiMenu, { type AiMenuSpot } from './AiMenu';
import AiTalk from './AiTalk';
import AiVoiceNote from './AiVoiceNote';
import { canHear } from './ears';
import { talkTime, useTalk } from './useTalk';
import { useVoiceCall, voiceCallSupported } from './useVoiceCall';
import { useVoiceNotes, type VoiceNote } from './useVoiceNotes';
import { FileProblemError, MAX_ATTACH, dropFile, readFile, type AiFile } from './aiFiles';
import {
  AiError, NO_STATUS, actionOf, askAi, fetchAiStatus, forgetFiles, historyToSend, loadHistory, saveAction, saveHistory,
  type AiAction, type AiMessage, type AiStatus,
} from './aiApi';

/**
 * ຜູ້ຊ່ວຍ AI ຂອງ desktop — ປຸ່ມມົນລອຍ (ລາກໄປວາງບ່ອນໃດກໍ່ໄດ້, ຈື່ຕຳແໜ່ງ) + ກ່ອງຖາມ-ຕອບ ທີ່ເປີດຂ້າງປຸ່ມ (ຂະຫຍາຍໄດ້).
 * ຖາມວິທີໃຊ້ລະບົບ ແລະ ຂໍ້ມູນຂອງບໍລິສັດ (ສະເພາະເມນູທີ່ມີສິດ — ກວດຢູ່ api-bansi /ai/chat), ສັ່ງເປີດໜ້າຕ່າງ,
 * ແລະ ໃຫ້ເຮັດວຽກແທນ (ລົງບັນຊີ, ໃບລາ, ມອບໝາຍວຽກ, ໃບບິນ …) ເປັນບັດ — ບັນທຶກແທ້ເມື່ອຜູ້ໃຊ້ກົດ "ບັນທຶກ" ໃນບັດ.
 * ສັ່ງໄດ້ດ້ວຍການພິມ, ໄຟລ໌ (ຮູບ / PDF / Excel), ສົ່ງສຽງ (useVoiceNotes: ຕອບເປັນສຽງ, ຂໍເປັນຂໍ້ຄວາມກໍ່ໄດ້) ແລະ ລົມກັນດ້ວຍສຽງ ໂດຍບໍ່ຂຶ້ນຕົວໜັງສື (useTalk).
 * ຄລິກຂວາ (ຈໍສຳຜັດ = ກົດຄ້າງ) = ເມນູ: ປິດລົງແຖບລຸ່ມ (ກົດຢູ່ນັ້ນ = ກັບຂຶ້ນບ່ອນເກົ່າ) ແລະ ເອີ້ນດ້ວຍສຽງ (useVoiceCall).
 * ບໍ່ສະແດງເມື່ອ server ບໍ່ໄດ້ເປີດໃຊ້ (GET /ai/status). ໃສ່ເທື່ອດຽວໃນ Shell
 */

const SIZE = 56;
const EDGE = 8;
const GAP = 12;
const POS_KEY = 'ai-bubble-pos';
/** ຂ້າງເທິງ taskbar (56px) ມຸມຂວາລຸ່ມ */
const DEFAULT_POS = { r: 22, b: 74 };
const PANEL_W = 520;
const PANEL_H = 720;
/** ຂະຫຍາຍ: ກວ້າງສຸດ ແລະ ສູງເຕັມຈໍເໜືອ taskbar */
const LARGE_W = 1040;
const TASKBAR_H = 56;
const LARGE_KEY = 'ai-panel-large';
/** ເຄີຍເປີດຜູ້ຊ່ວຍ AI ແລ້ວ — ກ່ອນນັ້ນປ້າຍ "ຖາມຜູ້ຊ່ວຍ AI" ຂຶ້ນຂ້າງປຸ່ມຕະຫຼອດ, ຫຼັງຈາກນັ້ນຂຶ້ນສະເພາະຕອນເອົາເມົາຊີ້ */
const USED_KEY = 'ai-used';
/** ປິດລົງແຖບລຸ່ມໄວ້ */
const DOCK_KEY = 'ai-docked';
/** ເອີ້ນດ້ວຍສຽງ — ແຍກຕາມຜູ້ໃຊ້: ຄົນອື່ນທີ່ໃຊ້ເຄື່ອງນີ້ຕໍ່ ໄມບໍ່ຟັງເອງ */
const voiceKey = () => `ai-voice:${localStorage.getItem('userid') ?? ''}`;
/** ຈໍສຳຜັດບໍ່ມີຄລິກຂວາ — ກົດຄ້າງເທົ່ານີ້ = ເປີດເມນູ */
const HOLD_MS = 500;
/** ລາກເກີນນີ້ (px) = ຍ້າຍ, ບໍ່ແມ່ນກົດ */
const DRAG_THRESHOLD = 4;

type Pos = { r: number; b: number };

const clamp = (pos: Pos): Pos => ({
  r: Math.min(Math.max(pos.r, EDGE), Math.max(EDGE, window.innerWidth - SIZE - EDGE)),
  b: Math.min(Math.max(pos.b, EDGE), Math.max(EDGE, window.innerHeight - SIZE - EDGE)),
});

const readPos = (): Pos => {
  try {
    const raw = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
    if (Number.isFinite(raw?.r) && Number.isFinite(raw?.b)) return clamp(raw);
  } catch {
    /* ຄ່າເສຍ */
  }
  return clamp(DEFAULT_POS);
};

/** ກ່ອງເປີດທາງທີ່ມີບ່ອນຫວ່າງ: ປຸ່ມຢູ່ເຄິ່ງຂວາ = ຊິດຂວາຂອງປຸ່ມ, ເຄິ່ງລຸ່ມ = ຢູ່ເທິງປຸ່ມ */
const panelBox = (pos: Pos, large: boolean) => {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const width = Math.min(large ? LARGE_W : PANEL_W, W - EDGE * 2);
  // ກ່ອງຢູ່ໃນຊັ້ນດຽວກັບໜ້າຕ່າງ (ລຸ່ມ taskbar) — ບໍ່ໃຫ້ລົງໄປທັບ taskbar
  const bottom = H - TASKBAR_H - EDGE;
  const height = Math.max(320, large ? bottom - EDGE : Math.min(PANEL_H, bottom - EDGE));
  const left = W - pos.r - SIZE;
  const top = H - pos.b - SIZE;
  const x = left + SIZE / 2 > W / 2 ? left + SIZE - width : left;
  const y = top + SIZE / 2 > H / 2 ? top - GAP - height : top + SIZE + GAP;
  return {
    width,
    height,
    left: Math.min(Math.max(x, EDGE), W - width - EDGE),
    top: Math.max(EDGE, Math.min(y, bottom - height)),
  };
};

const readFlag = (key: string) => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};

const writeFlag = (key: string, on: boolean) => {
  try {
    localStorage.setItem(key, on ? '1' : '0');
  } catch {
    /* ບໍ່ເປັນຫຍັງ */
  }
};

/** ເປີດເບິ່ງລາຍການທີ່ບັນທຶກແລ້ວ */
const VIEW_PAGE: Record<Exclude<AiAction['kind'], 'work'>, [string, string]> = {
  income: ['journal', 'income'],
  expense: ['journal', 'expense'],
  transfer: ['cashBank', ''],
  journal: ['journal', 'generalEntry'],
};

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** ລາກດ້ວຍ pointer — ສົ່ງ onTap ເມື່ອບໍ່ໄດ້ລາກ, onHold ເມື່ອນິ້ວກົດຄ້າງຢູ່ກັບທີ່ */
const useDrag = (pos: Pos, setPos: (pos: Pos) => void, onTap?: () => void, onHold?: (spot: AiMenuSpot) => void) => {
  const start = useRef<{ x: number; y: number; pos: Pos; moved: boolean } | null>(null);
  const holdTimer = useRef(0);
  const dropHold = () => window.clearTimeout(holdTimer.current);
  useEffect(() => dropHold, []);
  const onPointerDown = (event: React.PointerEvent) => {
    // Ctrl + ຄລິກ ຂອງ Mac = ຄລິກຂວາ
    if (event.button !== 0 || event.ctrlKey) return;
    // ປຸ່ມໃນຫົວກ່ອງ (ໃໝ່ / ປິດ) ບໍ່ແມ່ນບ່ອນລາກ
    if ((event.target as HTMLElement).closest('[data-no-drag]')) return;
    start.current = { x: event.clientX, y: event.clientY, pos, moved: false };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    if (!onHold || event.pointerType === 'mouse') return;
    const spot = { x: event.clientX, y: event.clientY };
    dropHold();
    holdTimer.current = window.setTimeout(() => {
      start.current = null;
      onHold(spot);
    }, HOLD_MS);
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = event.clientX - s.x;
    const dy = event.clientY - s.y;
    if (!s.moved && Math.abs(dx) + Math.abs(dy) < DRAG_THRESHOLD) return;
    s.moved = true;
    dropHold();
    setPos(clamp({ r: s.pos.r - dx, b: s.pos.b - dy }));
  };
  const onPointerUp = (event: React.PointerEvent) => {
    dropHold();
    const s = start.current;
    start.current = null;
    if (!s) return;
    (event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId);
    if (s.moved) {
      try {
        localStorage.setItem(POS_KEY, JSON.stringify(clamp({ r: s.pos.r - (event.clientX - s.x), b: s.pos.b - (event.clientY - s.y) })));
      } catch {
        /* ບໍ່ເປັນຫຍັງ */
      }
    } else onTap?.();
  };
  const onPointerCancel = () => {
    dropHold();
    start.current = null;
  };
  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
};

type Props = {
  /** ບ່ອນຂອງປຸ່ມໃນແຖບລຸ່ມ (Shell) ຕອນປິດລົງໄວ້ */
  traySlot: HTMLElement | null;
};

const AiAssistant: React.FC<Props> = ({ traySlot }) => {
  const t = useT();
  const { lang } = useLanguage();
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [open, setOpen] = useState(false);
  // ກ່ອງຢູ່ໃນລຳດັບຊັ້ນດຽວກັບໜ້າຕ່າງ desktop: ກົດອັນໃດ ອັນນັ້ນຂຶ້ນທັບເທິງ
  const { zIndex: panelZ, bringToFront: raisePanel, isFrontNow, front } = useStackLayer(open, true);
  // ເປີດກ່ອງ = ຂຶ້ນທັບທຸກໜ້າຕ່າງ (ກ່ອນແຕ້ມ — ບໍ່ໃຫ້ເຫັນມັນຢູ່ລຸ່ມໜ້າຕ່າງແວບໜຶ່ງ)
  useLayoutEffect(() => {
    if (open) raisePanel();
  }, [open, raisePanel]);
  const [large, setLarge] = useState(() => readFlag(LARGE_KEY));
  const [used, setUsed] = useState(() => readFlag(USED_KEY));
  const [hover, setHover] = useState(false);
  const [pos, setPos] = useState<Pos>(readPos);
  const [docked, setDocked] = useState(() => readFlag(DOCK_KEY));
  const [menu, setMenu] = useState<AiMenuSpot | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const [voice, setVoice] = useState(() => readFlag(voiceKey()));
  // ໂທລະສັບ / ແທັບເລັດ: Android ມີສຽງຕິກທຸກເທື່ອທີ່ໄມເລີ່ມຟັງໃໝ່ — ໃຫ້ໃຊ້ສະເພາະຄອມພິວເຕີ
  const voiceReady = !useIsTouch() && voiceCallSupported();
  const [messages, setMessages] = useState<AiMessage[]>(loadHistory);
  /** ບົດສົນທະນາລ່າສຸດ — ວຽກທີ່ແລ່ນຍາວ (ບັນທຶກຫຼາຍບັດ, ລົມກັນ) ອ່ານຄ່າປັດຈຸບັນ ບໍ່ແມ່ນຄ່າຕອນເລີ່ມ */
  const latest = useRef(messages);
  const [input, setInput] = useState('');
  const [files, setFiles] = useState<AiFile[]>([]);
  const [reading, setReading] = useState(false);
  /** ລາກໄຟລ໌ມາຢູ່ເທິງກ່ອງ */
  const [dropping, setDropping] = useState(false);
  /** ບົດສົນທະນາທີເທົ່າໃດ — ໄຟລ໌ທີ່ອ່ານບໍ່ທັນແລ້ວຂອງບົດເກົ່າ ບໍ່ເຂົ້າບົດໃໝ່ */
  const chatNo = useRef(0);
  const [copied, setCopied] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  /** ການລົມດ້ວຍສຽງປັດຈຸບັນ */
  const [talkId, setTalkId] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const busy = messages.some((m) => m.pending);

  const refreshStatus = useCallback(() => {
    fetchAiStatus().then(setStatus).catch(() => setStatus((s) => s ?? NO_STATUS));
  }, []);

  useEffect(refreshStatus, [refreshStatus]);

  // ໜ້າຈໍປ່ຽນຂະໜາດ = ດຶງປຸ່ມກັບເຂົ້າໃນຈໍ
  useEffect(() => {
    const onResize = () => setPos((p) => clamp(p));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!busy) saveHistory(messages);
  }, [messages, busy]);

  // ປິດ desktop / ອອກຈາກລະບົບ ຂະນະກຳລັງຕອບ = ຢຸດ
  useEffect(() => () => abort.current?.abort(), []);

  // ເລື່ອນລົງລຸ່ມສຸດເມື່ອມີຂໍ້ຄວາມໃໝ່ (ຖ້າຜູ້ໃຊ້ບໍ່ໄດ້ເລື່ອນຂຶ້ນໄປອ່ານເບື້ອງເທິງ)
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && stick.current) list.scrollTop = list.scrollHeight;
  }, [messages, open]);

  const put = (list: AiMessage[]) => {
    latest.current = list;
    setMessages(list);
  };
  const update = (id: string, change: (m: AiMessage) => AiMessage) => put(latest.current.map((m) => (m.id === id ? change(m) : m)));

  /**
   * ຖາມ AI — ຄືນຄຳຕອບ (null = ບໍ່ໄດ້ຖາມ / ຜິດພາດ / ຖືກຢຸດ).
   * base = ບົດສົນທະນາກ່ອນຄຳຖາມນີ້ (ຖາມໃໝ່ = ບໍ່ມີຄຳຖາມ / ຄຳຕອບທີ່ຜິດພາດ), talkId = ລົມກັນດ້ວຍສຽງ (ຜິດພາດ = ແຈ້ງເຕືອນ ເພາະບໍ່ສະແດງຂໍ້ຄວາມ),
   * note = ຂໍ້ຄວາມສຽງ (ຕອບເປັນສຽງ — ນອກຈາກຜູ້ໃຊ້ຂໍເປັນຂໍ້ຄວາມໃນສຽງນັ້ນ)
   */
  const send = async (
    text: string,
    { attached = [], base = latest.current, talkId: spoken, note }: { attached?: AiFile[]; base?: AiMessage[]; talkId?: string; note?: VoiceNote } = {},
  ): Promise<string | null> => {
    const question = text.trim();
    if ((!question && !attached.length) || latest.current.some((m) => m.pending)) return null;
    const inTalk = spoken ? { talk: { id: spoken, seconds: 0 } } : {};
    const user: AiMessage = { id: note?.id ?? newId(), role: 'user', content: question, ...(attached.length ? { files: attached } : {}), ...inTalk, ...(note ? { voice: { seconds: note.seconds } } : {}) };
    const reply: AiMessage = { id: newId(), role: 'assistant', content: '', pending: true, steps: [], ...inTalk };
    const history = historyToSend([...base, user]);
    put([...base, user, reply]);
    stick.current = true;
    const controller = new AbortController();
    abort.current = controller;
    let answer: string | null = null;
    let problem = '';
    try {
      await askAi({ messages: history, lang, ...(spoken || note ? { voice: true } : {}), ...(note ? { written: true } : {}) }, (event) => {
        if (event.type === 'step') update(reply.id, (m) => ({ ...m, steps: [...(m.steps ?? []).filter((s) => s !== event.label), event.label] }));
        else if (event.type === 'text') update(reply.id, (m) => ({ ...m, content: m.content + event.delta }));
        else if (event.type === 'reset') update(reply.id, (m) => ({ ...m, content: '' }));
        else if (event.type === 'open') {
          openWindowPage(event.window, event.tab, event.rail);
          // ກ່ອງໃຫຍ່ບັງໜ້າຕ່າງທີ່ເປີດ — ຫຍໍ້ລົງ (ບໍ່ຈື່)
          setLarge(false);
          const opened = { window: event.window, rail: event.rail, tab: event.tab, label: event.label };
          update(reply.id, (m) => ({ ...m, opened: [...(m.opened ?? []), opened] }));
        } else if (event.type === 'action') {
          const action = actionOf({ ...(event.action as object), status: 'pending' });
          if (action) update(reply.id, (m) => ({ ...m, actions: [...(m.actions ?? []), action] }));
        } else if (event.type === 'next') update(reply.id, (m) => ({ ...m, next: String(event.note) }));
        else if (event.type === 'reply') {
          answer = event.reply;
          update(reply.id, (m) => ({ ...m, content: event.reply, pending: false, ...(note && !event.written ? { voice: { seconds: 0 } } : {}) }));
          setStatus((s) => (s ? { ...s, left: event.left } : s));
        } else if (event.type === 'error') {
          problem = event.message;
          update(reply.id, (m) => ({ ...m, content: event.message, pending: false, error: true }));
        }
      }, controller.signal);
      // ສາຍຂາດກ່ອນຄຳຕອບສຸດທ້າຍ
      if (latest.current.find((m) => m.id === reply.id)?.pending) {
        problem = t('aiNetworkError');
        update(reply.id, (m) => ({ ...m, pending: false, error: !m.content, content: m.content || problem }));
      }
    } catch (error) {
      const stopped = controller.signal.aborted;
      if (!stopped) problem = error instanceof AiError ? error.message : t('aiNetworkError');
      update(reply.id, (m) => ({ ...m, pending: false, error: !stopped || !m.content, content: stopped ? m.content || t('aiStopped') : problem }));
    } finally {
      if (abort.current === controller) abort.current = null;
    }
    if (spoken && problem) Notific.warning(problem);
    // ບັນທຶກທຸກບັດແລ້ວ ລະຫວ່າງ AI ຍັງຂຽນຄຳຕອບ
    goOn(reply.id);
    // ປິດກ່ອງໄປແລ້ວ = ບໍ່ເວົ້າຂຶ້ນມາເອງ (ເປີດຄືນແລ້ວກົດຟັງໄດ້)
    if (answer && opened.current && latest.current.find((m) => m.id === reply.id)?.voice) notes.play(reply.id, answer);
    return answer;
  };

  const stop = () => abort.current?.abort();

  const setAction = (messageId: string, actionId: string, change: Partial<AiAction>) =>
    update(messageId, (m) => ({ ...m, actions: m.actions?.map((a) => (a.id === actionId ? { ...a, ...change } : a)) }));

  /**
   * ຜູ້ໃຊ້ກົດ "ບັນທຶກ" (ບັດດຽວ ຫຼື ທັງໝົດ) — ສົ່ງເທື່ອລະບັດຕາມລຳດັບ ດ້ວຍ token ຂອງຜູ້ໃຊ້ (server ກວດສິດ / ຍອດເງິນ / ງວດ ອີກເທື່ອ).
   * ລະຫວ່າງນັ້ນຜູ້ໃຊ້ຍົກເລີກ ຫຼື ບັນທຶກບັດໃດເອງແລ້ວ = ຂ້າມ
   */
  const saveActions = async (messageId: string, list: AiAction[]) => {
    for (const { id } of list) {
      const action = latest.current.find((m) => m.id === messageId)?.actions?.find((a) => a.id === id);
      if (action?.status !== 'pending' && action?.status !== 'error') continue;
      setAction(messageId, id, { status: 'saving', message: undefined });
      try {
        setAction(messageId, id, { status: 'done', ...(await saveAction(action)) });
      } catch (error) {
        setAction(messageId, id, { status: 'error', message: error instanceof AiError ? error.message : t('aiNetworkError') });
      }
    }
    goOn(messageId);
  };

  const cancelActions = (messageId: string, list: AiAction[]) => {
    list.forEach((action) => setAction(messageId, action.id, { status: 'cancelled' }));
    goOn(messageId);
  };

  /** ທຸກບັດບັນທຶກ / ຍົກເລີກແລ້ວ ແລະ AI ມີຂັ້ນຕໍ່ໄປ = ສັ່ງຕໍ່ເອງ (ຖ້າຜູ້ໃຊ້ຍັງບໍ່ໄດ້ລົມເລື່ອງອື່ນ — ບໍ່ດັ່ງນັ້ນລໍໃຫ້ກົດ) */
  const goOn = (messageId: string, asked = false) => {
    const list = latest.current;
    const message = list.find((m) => m.id === messageId);
    const actions = message?.actions ?? [];
    if (!message?.next || message.nextDone || list.some((m) => m.pending)) return;
    if (!actions.some((a) => a.status === 'done') || actions.some((a) => a.status !== 'done' && a.status !== 'cancelled')) return;
    if (!asked && list[list.length - 1].id !== messageId) return;
    update(messageId, (m) => ({ ...m, nextDone: true }));
    const order = t('aiNextMessage').replace('{s}', message.next);
    if (talk.phase === 'off') send(order);
    else talk.submit(order);
  };

  /** ໜ້າທີ່ເບິ່ງລາຍການທີ່ບັນທຶກແລ້ວ (ວຽກບາງຢ່າງບໍ່ມີໜ້າໃຫ້ເປີດ) */
  const viewOf = (action: AiAction) => {
    const view = action.kind === 'work' ? action.view : { window: VIEW_PAGE[action.kind][0], tab: VIEW_PAGE[action.kind][1], rail: undefined };
    if (!view) return undefined;
    return () => {
      setLarge(false);
      openWindowPage(view.window, view.tab, view.rail);
    };
  };

  const notes = useVoiceNotes({
    listen: !!status?.voice.listen,
    speak: !!status?.voice.speak,
    onRecorded: (text, note) => {
      // AI ຍັງຕອບເລື່ອງກ່ອນຢູ່ (ສັ່ງຕໍ່ເອງຫຼັງບັນທຶກບັດ) = ໃສ່ຊ່ອງພິມໄວ້ ບໍ່ໃຫ້ຄຳເວົ້າເສຍ
      if (latest.current.some((m) => m.pending)) return setInput((typed) => [typed.trim(), text].filter(Boolean).join(' ').slice(0, 4000));
      setFiles([]);
      send(text, { attached: files, note });
    },
    onProblem: (problem) => Notific.warning(problem),
    onLength: (id, seconds) => update(id, (m) => (m.voice ? { ...m, voice: { seconds } } : m)),
    onVoiceless: (id, problem) => {
      update(id, (m) => ({ ...m, voice: undefined }));
      Notific.warning(problem);
    },
  });
  const talk = useTalk({
    listen: !!status?.voice.listen,
    speak: !!status?.voice.speak,
    // ໄຟລ໌ທີ່ແນບໄວ້ລະຫວ່າງລົມ ໄປພ້ອມຄຳເວົ້າຕໍ່ໄປ ("ລົງລາຍຈ່າຍຈາກໃບບິນນີ້")
    ask: (text) => {
      setFiles([]);
      return send(text, { attached: files, talkId });
    },
    stopAsking: stop,
    onProblem: (problem) => Notific.warning(problem),
    onEnd: (seconds) => put(latest.current.map((m) => (m.talk?.id === talkId ? { ...m, talk: { id: talkId, seconds } } : m))),
    // ຄຳຖາມ ແລະ ຄຳຕອບຫຼ້າສຸດ ກາຍເປັນຂໍ້ຄວາມແຊັດທຳມະດາ — ບໍ່ດັ່ງນັ້ນຜູ້ໃຊ້ຈະບໍ່ໄດ້ຄຳຕອບ
    onVoiceless: () => put(latest.current.map((m, i, list) => (i < list.length - 2 ? m : { ...m, talk: undefined }))),
  });
  const { cancel: stopRecording, hush } = notes;
  const { end: endTalk } = talk;

  /** ປິດກ່ອງ — ໄມ ແລະ ສຽງປິດພ້ອມ (ຄຳຕອບທີ່ກຳລັງຕອບຢູ່ ຕອບຕໍ່ຈົນຈົບ) */
  const closePanel = () => {
    stopRecording();
    hush();
    endTalk();
    setOpen(false);
  };
  /** Escape: ກຳລັງອັດສຽງ = ຍົກເລີກການອັດ, ນອກນັ້ນ = ປິດກ່ອງ */
  const escape = () => (notes.recording === 'off' ? closePanel() : stopRecording());
  const escapeNow = useRef(escape);
  const opened = useRef(open);
  useEffect(() => {
    escapeNow.current = escape;
    opened.current = open;
  });

  useEffect(() => {
    if (!open) return;
    if (!used) {
      setUsed(true);
      writeFlag(USED_KEY, true);
    }
    refreshStatus();
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (event: KeyboardEvent) => {
      // ມີໜ້າຕ່າງທັບຢູ່ = Escape ເປັນຂອງໜ້າຕ່າງນັ້ນ
      if (event.key === 'Escape' && isFrontNow()) escapeNow.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, refreshStatus, isFrontNow]);

  /** ສົ່ງສິ່ງທີ່ຢູ່ໃນຊ່ອງພິມ (ຂໍ້ຄວາມ + ໄຟລ໌) */
  const submit = () => {
    if (busy || reading || (!input.trim() && !files.length) || (status?.left ?? 0) <= 0) return;
    hush();
    setInput('');
    if (talk.phase !== 'off') return talk.submit(input);
    setFiles([]);
    send(input, { attached: files });
  };

  const addFiles = async (chosen: File[]) => {
    const room = MAX_ATTACH - files.length;
    if (chosen.length > room) Notific.warning(t('aiFileMany').replace('{n}', String(MAX_ATTACH)));
    const mine = chatNo.current;
    setReading(true);
    for (const file of chosen.slice(0, Math.max(0, room))) {
      try {
        const ready = await readFile(file);
        if (mine === chatNo.current) setFiles((list) => [...list, ready]);
        else dropFile(ready.id);
      } catch (error) {
        Notific.warning(t(error instanceof FileProblemError ? error.problem : 'aiFileBroken').replace('{f}', file.name));
      }
    }
    setReading(false);
    inputRef.current?.focus();
  };

  const removeFile = (id: string) => {
    dropFile(id);
    setFiles((list) => list.filter((file) => file.id !== id));
  };

  const toggleLarge = () =>
    setLarge((value) => {
      writeFlag(LARGE_KEY, !value);
      return !value;
    });

  /** ລົງແຖບລຸ່ມ (ປິດກ່ອງພ້ອມ — ຄຳຕອບທີ່ກຳລັງຕອບຢູ່ ຕອບຕໍ່ຈົນຈົບ) / ກັບຂຶ້ນບ່ອນເກົ່າ */
  const dock = (down: boolean) => {
    setDocked(down);
    writeFlag(DOCK_KEY, down);
    setHover(false);
    if (down) closePanel();
  };

  const changeVoice = (on: boolean) => {
    setVoice(on);
    writeFlag(voiceKey(), on);
  };

  // ເອີ້ນດ້ວຍສຽງ: ປຸ່ມກັບຂຶ້ນບ່ອນເກົ່າ ແລະ ກ່ອງເປີດພ້ອມຖາມ. ກ່ອງຢູ່ຕໍ່ໜ້າແລ້ວ = ໄມບໍ່ຟັງ
  const listening = useVoiceCall({
    active: !!status?.enabled && voice && voiceReady && !(open && front) && talk.phase === 'off' && notes.recording === 'off' && !notes.playing,
    onCall: () => {
      setMenu(null);
      dock(false);
      setOpen(true);
      raisePanel();
    },
    onProblem: (problem) => {
      changeVoice(false);
      Notific.warning(problem);
    },
  });

  const newChat = () => {
    abort.current?.abort();
    stopRecording();
    hush();
    notes.forget();
    endTalk();
    chatNo.current += 1;
    forgetFiles();
    put([]);
    setInput('');
    setFiles([]);
    inputRef.current?.focus();
  };

  /** ຖາມຄຳຖາມກ່ອນຄຳຕອບທີ່ຜິດພາດອີກເທື່ອ (ເອົາຄູ່ເກົ່າອອກ) */
  const retry = (index: number) => {
    const question = messages[index - 1];
    if (question?.role !== 'user') return;
    send(question.content, { attached: question.files, ...(question.voice ? { note: { id: question.id, seconds: question.voice.seconds } } : {}), base: messages.filter((_, i) => i !== index && i !== index - 1) });
  };

  const copy = (message: AiMessage) => {
    navigator.clipboard?.writeText(message.content).then(() => {
      setCopied(message.id);
      window.setTimeout(() => setCopied((id) => (id === message.id ? null : id)), 1500);
    }).catch(() => undefined);
  };

  /** ເປີດຢູ່ແຕ່ມີໜ້າຕ່າງທັບ = ດຶງກ່ອງຂຶ້ນເທິງ; ນອກນັ້ນ ເປີດ / ປິດ */
  const onBubble = () => (!open ? setOpen(true) : front ? closePanel() : raisePanel());
  const bubbleDrag = useDrag(pos, setPos, onBubble, setMenu);
  const onContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ x: event.clientX, y: event.clientY });
  };
  const headerDrag = useDrag(pos, setPos);

  if (!status?.enabled) return null;

  const box = open ? panelBox(pos, large) : null;
  const showClose = open && front;
  /** ປ້າຍຢູ່ຂ້າງທີ່ມີບ່ອນຫວ່າງ: ປຸ່ມຢູ່ເຄິ່ງຂວາຂອງຈໍ = ປ້າຍຢູ່ຊ້າຍ */
  const hintOnLeft = window.innerWidth - pos.r - SIZE / 2 > window.innerWidth / 2;
  const left = status.left;
  const userName = localStorage.getItem('user_name')?.trim();
  const greeting = t('aiGreeting').replace('{name}', userName ? ` ${userName}` : '');

  /** ໜ້າຕ່າງທີ່ AI ເປີດໃຫ້ — ກົດເພື່ອເປີດຄືນ */
  const openedOf = (m: AiMessage) =>
    !!m.opened?.length && (
      <div className="ai-chips">
        {m.opened.map((o, i) => (
          <button key={`${o.window}-${i}`} type="button" className="ai-chip" onClick={() => openWindowPage(o.window, o.tab, o.rail)}>
            <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" /> {t('aiOpened').replace('{s}', o.label)}
          </button>
        ))}
      </div>
    );
  /** ຂໍ້ຄວາມສຽງ (ຂອງຜູ້ໃຊ້ ແລະ ຂອງ AI) */
  const noteOf = (m: AiMessage, seconds: number, text: React.ReactNode) => (
    <AiVoiceNote id={m.id} seconds={seconds} state={notes.playing?.id === m.id ? notes.playing.state : 'idle'} onPlay={() => notes.play(m.id, m.content)} onStop={hush}>
      {text}
    </AiVoiceNote>
  );
  /** ບັດທີ່ AI ກຽມໃຫ້ */
  const cardsOf = (m: AiMessage) => (
    <AiActionList
      message={m}
      busy={busy || left <= 0}
      onSave={(list) => saveActions(m.id, list)}
      onCancel={(list) => cancelActions(m.id, list)}
      viewOf={viewOf}
      onNext={() => goOn(m.id, true)}
    />
  );
  /** ບັດຂອງການລົມປັດຈຸບັນ: ຊຸດຫຼ້າສຸດ ແລະ ຊຸດກ່ອນໆທີ່ຍັງບໍ່ໄດ້ບັນທຶກ / ຍົກເລີກ */
  const talkCards = messages
    .filter((m) => m.talk?.id === talkId && m.actions?.length)
    .filter((m, i, list) => i === list.length - 1 || m.actions?.some((a) => a.status !== 'done' && a.status !== 'cancelled'));

  /** ໄມກຳລັງຟັງ — ເຫັນໄດ້ທັງປຸ່ມລອຍ ແລະ ປຸ່ມໃນແຖບລຸ່ມ */
  const micSign = (listening || talk.phase === 'listening' || notes.recording === 'on') && <span className="ai-mic" aria-hidden="true"><i className="fa-solid fa-microphone" /></span>;

  return (
    <>
      {menu && (
        <AiMenu
          {...menu}
          docked={docked}
          onDock={dock}
          voice={voiceReady ? voice : null}
          onVoice={changeVoice}
          onClose={closeMenu}
        />
      )}
      {docked && traySlot && createPortal(
        <button
          type="button"
          className={`life-taskbar-tray-app ai-tray${busy ? ' is-busy' : ''}`}
          title={t(listening ? 'aiVoiceHint' : 'aiUndockTip')}
          aria-label={t('aiUndockTip')}
          onClick={() => dock(false)}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
            const rect = event.currentTarget.getBoundingClientRect();
            setMenu({ x: rect.left, y: rect.top, placement: 'above' });
          }}
        >
          <AiIcon size={26} />
          {micSign}
        </button>,
        traySlot,
      )}
      {!docked && <button
        type="button"
        className={`ai-bubble${showClose ? ' is-open' : ''}${pos.r < 40 && pos.b < 120 ? ' is-corner' : ''}${busy ? ' is-busy' : ''}`}
        // ກ່ອງຢູ່ເທິງສຸດ = ປຸ່ມຢູ່ຊັ້ນດຽວກັບກ່ອງ (ກ່ອງທັບປຸ່ມ); ມີໜ້າຕ່າງທັບກ່ອງ = ປຸ່ມຢູ່ເທິງໜ້າຕ່າງ ໃຫ້ກົດດຶງກ່ອງຄືນໄດ້
        style={{ right: pos.r, bottom: pos.b, width: SIZE, height: SIZE, zIndex: showClose ? panelZ : undefined }}
        title={t('aiOpen')}
        aria-label={t('aiOpen')}
        aria-expanded={open}
        {...bubbleDrag}
        // ກົດດ້ວຍແປ້ນພິມ (Enter / Space) — ເມົາ / ນິ້ວ ໃຊ້ pointer ຂອງ useDrag
        onClick={(event) => {
          if (event.detail === 0) onBubble();
        }}
        onContextMenu={onContextMenu}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
      >
        {showClose ? (
          <i className="fa-solid fa-xmark" aria-hidden="true" />
        ) : (
          <>
            {/* ແສງສີໝູນຢູ່ຫຼັງຫົວ + ແສງວິ່ງຜ່ານໜ້າ + ດາວກະພິບ — ໃຫ້ຮູ້ວ່າເປັນ AI */}
            <span className="ai-bubble-ring" aria-hidden="true" />
            <AiIcon size={SIZE + 10} />
            <span className="ai-bubble-shine" aria-hidden="true" />
            <span className="ai-bubble-spark is-a" aria-hidden="true" />
            <span className="ai-bubble-spark is-b" aria-hidden="true" />
            {micSign}
          </>
        )}
      </button>}
      {!docked && !open && !menu && (!used || hover) && (
        <span
          className={`ai-bubble-hint ${hintOnLeft ? 'is-left' : 'is-right'}`}
          style={{
            bottom: pos.b + SIZE / 2,
            ...(hintOnLeft ? { right: pos.r + SIZE + 14 } : { left: window.innerWidth - pos.r + 14 }),
          }}
          aria-hidden="true"
        >
          <i className={`fa-solid ${listening ? 'fa-microphone' : 'fa-wand-magic-sparkles'}`} /> {t(listening ? 'aiVoiceHint' : 'aiHint')}
        </span>
      )}

      {box && (
        <section
          className={`ai-panel${large ? ' is-large' : ''}${talk.phase !== 'off' ? ' is-talk' : ''}`}
          style={{ ...box, zIndex: panelZ }}
          role="dialog"
          aria-label={t('aiTitle')}
          onPointerDown={raisePanel}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes('Files')) return;
            event.preventDefault();
            setDropping(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
          }}
          onDrop={(event) => {
            if (!dropping) return;
            event.preventDefault();
            setDropping(false);
            addFiles(Array.from(event.dataTransfer.files));
          }}
        >
          {dropping && <div className="ai-drop" aria-hidden="true"><i className="fa-solid fa-file-arrow-up" /> {t('aiDropHere')}</div>}
          <header className="ai-panel-head" {...headerDrag}>
            <span className="ai-panel-icon"><AiIcon size={34} /></span>
            <span className="ai-panel-title">
              <strong>{t('aiTitle')}</strong>
              <small>{t('aiSubtitle')}</small>
            </span>
            <button type="button" data-no-drag onClick={newChat} disabled={!messages.length} title={t('aiNewChat')} aria-label={t('aiNewChat')}>
              <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
            </button>
            <button type="button" data-no-drag onClick={toggleLarge} title={t(large ? 'aiShrink' : 'aiEnlarge')} aria-label={t(large ? 'aiShrink' : 'aiEnlarge')}>
              <i className={`fa-solid ${large ? 'fa-down-left-and-up-right-to-center' : 'fa-up-right-and-down-left-from-center'}`} aria-hidden="true" />
            </button>
            <button type="button" data-no-drag onClick={closePanel} title={t('close')} aria-label={t('close')}>
              <i className="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          </header>

          {talk.phase !== 'off' ? (
            <AiTalk phase={talk.phase} hearing={talk.hearing} mic={talk.mic} onTap={talk.tap}>
              {talkCards.length ? talkCards.map((m) => <React.Fragment key={m.id}>{cardsOf(m)}</React.Fragment>) : null}
            </AiTalk>
          ) : (
            <div
              className="ai-panel-body"
              ref={listRef}
              onScroll={(event) => {
                const el = event.currentTarget;
                stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
              }}
            >
              {/* ຄຳທັກທາຍ — ຂໍ້ຄວາມທຳອິດຂອງ AI ໃນທຸກບົດສົນທະນາ (ບໍ່ເກັບ ແລະ ບໍ່ສົ່ງໃຫ້ AI) */}
              <div className="ai-msg is-ai is-greeting"><p>{greeting}</p></div>
              {messages.map((m, index) =>
                m.talk ? (
                  // ລົມກັນດ້ວຍສຽງ = ແຖວດຽວ, ໄຟລ໌ ແລະ ບັດທີ່ AI ກຽມໃຫ້ (ບໍ່ມີຂໍ້ຄວາມທີ່ລົມກັນ)
                  <React.Fragment key={m.id}>
                    {messages[index - 1]?.talk?.id !== m.talk.id && (
                      <div className="ai-talk-log">
                        <span className="ai-wave" aria-hidden="true"><i /><i /><i /><i /></span> {t('aiTalk')} {m.talk.seconds > 0 && <b>{talkTime(m.talk.seconds)}</b>}
                      </div>
                    )}
                    {!!m.files?.length && (
                      <div className="ai-msg-files">{m.files.map((file) => <AiFileChip key={file.id} file={file} />)}</div>
                    )}
                    {m.role === 'assistant' && (!!m.opened?.length || !!m.actions?.length) && (
                      <div className="ai-msg is-ai">{openedOf(m)}{cardsOf(m)}</div>
                    )}
                  </React.Fragment>
                ) : m.role === 'user' ? (
                  <React.Fragment key={m.id}>
                    {!!m.files?.length && (
                      <div className="ai-msg-files">{m.files.map((file) => <AiFileChip key={file.id} file={file} />)}</div>
                    )}
                    {m.voice && notes.has(m.id) ? (
                      <div className="ai-msg is-user">{noteOf(m, m.voice.seconds, <p>{m.content}</p>)}</div>
                    ) : (
                      m.content && <div className="ai-msg is-user"><p>{m.voice && <i className="fa-solid fa-microphone ai-note-said" aria-hidden="true" />}{m.content}</p></div>
                    )}
                  </React.Fragment>
                ) : (
                  <div key={m.id} className={`ai-msg is-ai${m.error ? ' is-error' : ''}${m.pending ? ' is-pending' : ''}`}>
                    {m.content ? (
                      m.error ? <p>{m.content}</p> : m.voice ? noteOf(m, m.voice.seconds, <AiMarkdown text={m.content} />) : <AiMarkdown text={m.content} />
                    ) : m.pending ? (
                      <div className="ai-typing">
                        <span className="ai-dots" aria-hidden="true"><i /><i /><i /></span>
                        {m.steps?.length ? t('aiReading').replace('{s}', m.steps[m.steps.length - 1]) : t('aiThinking')}
                      </div>
                    ) : null}
                    {openedOf(m)}
                    {cardsOf(m)}
                    {!m.pending && !!m.steps?.length && !m.error && (
                      <small className="ai-msg-steps"><i className="fa-solid fa-database" aria-hidden="true" /> {m.steps.join(' · ')}</small>
                    )}
                    {!m.pending && (
                      <div className="ai-msg-tools">
                        {m.error ? (
                          <button type="button" onClick={() => retry(index)} disabled={busy}>
                            <i className="fa-solid fa-rotate-right" aria-hidden="true" /> {t('aiRetry')}
                          </button>
                        ) : m.content ? (
                          <button type="button" onClick={() => copy(m)}>
                            <i className={`fa-solid ${copied === m.id ? 'fa-check' : 'fa-copy'}`} aria-hidden="true" /> {t(copied === m.id ? 'aiCopied' : 'aiCopy')}
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>
                ),
              )}
            </div>
          )}

          <footer className="ai-panel-foot">
            <AiComposer
              inputRef={inputRef}
              value={input}
              onChange={setInput}
              files={files}
              reading={reading}
              onFiles={addFiles}
              onRemoveFile={removeFile}
              onSend={submit}
              onStop={stop}
              busy={busy}
              full={left <= 0}
              voice={canHear(status.voice.listen) ? { state: notes.recording, level: notes.level, onRecord: notes.record, onSend: notes.finish, onCancel: stopRecording } : null}
              onTalk={() => {
                hush();
                setTalkId(newId());
                talk.start();
              }}
              talk={talk.phase === 'off' ? null : { micOff: talk.micOff, onMic: talk.toggleMic, onEnd: endTalk }}
            />
            <small className="ai-foot-note">
              <span className={left <= 5 ? 'is-low' : undefined}>{t('aiLeft').replace('{n}', String(left))}</span>
              <span>{t('aiDisclaimer')}</span>
            </small>
          </footer>
        </section>
      )}
    </>
  );
};

export default AiAssistant;
