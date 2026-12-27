import type { LangCode } from '../../context/LanguageContext';
import { CONFIG, getToken } from '../../utils/configApi';
import { goToLogin } from '../../utils/session';
import { SPEECH_LANG, recognitionClass, type Recognition } from './speechKit';
import { soundContext } from './mouth';

/**
 * ຟັງຜູ້ໃຊ້ເວົ້າ → ຂໍ້ຄວາມ (ສົ່ງສຽງ ແລະ ລົມກັນ). ໃຊ້ການຟັງຂອງ browser ກ່ອນ (ບໍ່ເສຍຄ່າ, ເຫັນຂໍ້ຄວາມທັນທີ);
 * browser ເຮັດບໍ່ໄດ້ (Firefox, ບໍ່ຮູ້ພາສາລາວ) = ອັດສຽງ ແລ້ວສົ່ງໃຫ້ server ແປງ (POST /ai/transcribe — Gemini)
 */

export type Ears = {
  /** ເວົ້າແລ້ວ — ແປງສ່ວນທີ່ເຫຼືອ ແລ້ວ onDone */
  stop: () => void;
  /** ເລີກ — ບໍ່ມີ onDone */
  cancel: () => void;
};

type Options = {
  lang: LangCode;
  /** server ແປງສຽງໄດ້ບໍ (/ai/status voice.listen) */
  server: boolean;
  /** ມິດເທົ່ານີ້ (ms) ຫຼັງເວົ້າ = ເວົ້າແລ້ວ; 0 = ຟັງຈົນກວ່າຈະກົດຢຸດ */
  pause: number;
  /** ບໍ່ໄດ້ຍິນຫຍັງເລີຍເທົ່ານີ້ (ms) = ເລີກຟັງ */
  idle: number;
  onLive?: (text: string) => void;
  /** ໄດ້ຍິນຜູ້ໃຊ້ເລີ່ມເວົ້າ (ທັງສອງທາງ) */
  onSpeech?: () => void;
  /** ອັດແລ້ວ ກຳລັງໃຫ້ server ແປງ */
  onWorking?: () => void;
  /** ຕ້ອງການສຽງທີ່ອັດໄວ້ (ສົ່ງສຽງ) = ໃຊ້ທາງ server ກ່ອນ; ເອີ້ນກ່ອນ onDone */
  onClip?: (clip: Blob) => void;
  /** ຄວາມດັງຂອງສຽງຜູ້ໃຊ້ (0–1) ຕະຫຼອດການອັດ */
  onLevel?: (level: number) => void;
  /** problem = key ຂອງ lao-dict ຫຼື ຂໍ້ຄວາມຂອງ server */
  onDone: (text: string, problem?: string) => void;
};

const RESTART_MS = 250;
const SHORT_MS = 1000;
/** ລໍຂໍ້ຄວາມສຸດທ້າຍຂອງ browser ຫຼັງບອກໃຫ້ຢຸດ */
const LAST_WORDS_MS = 1200;
/** ອັດດົນສຸດຕໍ່ເທື່ອ */
const MAX_RECORD_MS = 60_000;

/** browser ນີ້ຟັງພາສານີ້ບໍ່ໄດ້ (ລອງແລ້ວ) — ເທື່ອຕໍ່ໄປໄປຫາ server ເລີຍ */
const deaf = new Set<LangCode>();

const joinText = (...parts: string[]) => parts.join(' ').replace(/\s+/g, ' ').trim();

export const canHear = (server: boolean) => !!recognitionClass() || (server && !!navigator.mediaDevices?.getUserMedia);

const LEVEL_MS = 80;

/** ວັດຄວາມດັງຂອງໄມ (RMS) ທຸກ LEVEL_MS — ຄືນຄຳສັ່ງຢຸດ */
const watchLevel = (stream: MediaStream, onLevel: (rms: number) => void) => {
  const context = soundContext();
  context.resume().catch(() => undefined);
  const ear = context.createAnalyser();
  ear.fftSize = 1024;
  const source = context.createMediaStreamSource(stream);
  source.connect(ear);
  const wave = new Float32Array(ear.fftSize);
  const timer = window.setInterval(() => {
    ear.getFloatTimeDomainData(wave);
    onLevel(Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length));
  }, LEVEL_MS);
  return () => {
    window.clearInterval(timer);
    source.disconnect();
  };
};
/** RMS → 0–1 ສຳລັບແຕ້ມຄື້ນ: ເວົ້າຄ່ອຍກໍ່ເຫັນ, ສຽງອ້ອມຂ້າງບໍ່ເຫັນ */
const loudness = (rms: number) => Math.min(1, Math.max(0, Math.sqrt(rms) * 2.2 - 0.12));

/** ການຟັງຂອງ browser ບໍ່ບອກຄວາມດັງ — ເປີດໄມອີກທາງເພື່ອວັດ (ອະນຸຍາດໄວ້ແລ້ວເທົ່ານັ້ນ ບໍ່ໃຫ້ຖາມຊ້ຳ; Android ໃຊ້ໄມສອງທາງພ້ອມກັນບໍ່ໄດ້) */
const micMeter = (onLevel: (level: number) => void) => {
  let over = false;
  let release = () => undefined as void;
  const open = async () => {
    if (/android/i.test(navigator.userAgent)) return;
    const allowed = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    if (over || allowed.state !== 'granted') return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const close = () => stream.getTracks().forEach((track) => track.stop());
    if (over) return close();
    const stop = watchLevel(stream, (rms) => onLevel(loudness(rms)));
    meter.on = true;
    release = () => {
      stop();
      close();
    };
  };
  const meter = {
    on: false,
    stop: () => {
      over = true;
      release();
    },
  };
  open().catch(() => undefined);
  return meter;
};

const browserEars = (o: Options, onUnusable: (problem: string) => void): Ears => {
  const Recognizer = recognitionClass()!;
  let current: Recognition | null = null;
  /** ຂໍ້ຄວາມຂອງຮອບກ່ອນ (browser ຢຸດເອງເມື່ອມິດ ແລ້ວເລີ່ມໃໝ່) + ຮອບນີ້ */
  let kept = '';
  let live = '';
  let over = false;
  let ending = false;
  let fails = 0;
  let restart = 0;
  let quiet = 0;
  let lastHeard = Date.now();
  const text = () => joinText(kept, live);
  const meter = o.onLevel ? micMeter(o.onLevel) : null;
  let fade = 0;
  /** ວັດບໍ່ໄດ້ = ຂະຫຍັບຄື້ນເທື່ອລະຄຳທີ່ໄດ້ຍິນ */
  const pulse = () => {
    if (!meter || meter.on) return;
    o.onLevel?.(0.6);
    window.clearTimeout(fade);
    fade = window.setTimeout(() => o.onLevel?.(0), 400);
  };

  const close = () => {
    over = true;
    window.clearTimeout(restart);
    window.clearTimeout(quiet);
    window.clearTimeout(fade);
    meter?.stop();
    const running = current;
    current = null;
    running?.abort();
  };
  const finish = (problem?: string) => {
    if (over) return;
    close();
    o.onDone(text(), problem);
  };
  const stop = () => {
    if (over || ending) return;
    ending = true;
    window.clearTimeout(quiet);
    if (!current) return finish();
    // ຂໍ້ຄວາມສຸດທ້າຍມັກຖືກກວ່າຂໍ້ຄວາມລະຫວ່າງຟັງ — ລໍມັນ ແຕ່ບໍ່ດົນ
    quiet = window.setTimeout(finish, LAST_WORDS_MS);
    current.stop();
  };

  const start = () => {
    if (over) return;
    const session = new Recognizer();
    const startedAt = Date.now();
    let fault = '';
    current = session;
    session.lang = SPEECH_LANG[o.lang];
    // Android ສົ່ງຂໍ້ຄວາມຊ້ຳໃນໂໝດຟັງຕໍ່ເນື່ອງ — ຟັງເທື່ອລະປະໂຫຍກ ແລ້ວເລີ່ມໃໝ່ເອງ
    session.continuous = !/android/i.test(navigator.userAgent);
    session.interimResults = true;
    session.maxAlternatives = 1;
    session.onresult = (event) => {
      if (current !== session) return;
      live = joinText(...Array.from(event.results, (result) => result[0]?.transcript ?? ''));
      if (!live) return;
      fails = 0;
      lastHeard = Date.now();
      pulse();
      o.onSpeech?.();
      o.onLive?.(text());
      if (ending || !o.pause) return;
      window.clearTimeout(quiet);
      quiet = window.setTimeout(stop, o.pause);
    };
    session.onerror = (event) => {
      fault = event.error;
    };
    session.onend = () => {
      if (current !== session) return;
      current = null;
      kept = text();
      live = '';
      if (ending) return finish();
      if (fault === 'not-allowed') return finish('aiVoiceBlocked');
      if (fault === 'audio-capture') return finish('aiVoiceNoMic');
      const failed = (!!fault && fault !== 'no-speech' && fault !== 'aborted') || Date.now() - startedAt < SHORT_MS;
      fails = failed ? fails + 1 : 0;
      const unusable = fault === 'language-not-supported' || fault === 'service-not-allowed' || fails >= 3;
      if (unusable && !kept) {
        close();
        if (navigator.onLine) deaf.add(o.lang);
        return onUnusable(fault === 'language-not-supported' ? 'aiVoiceNoLang' : 'aiListenFailed');
      }
      if (unusable || Date.now() - lastHeard > o.idle) return finish();
      restart = window.setTimeout(start, RESTART_MS * (fails + 1));
    };
    try {
      session.start();
    } catch {
      session.onend?.();
    }
  };
  start();
  return { stop, cancel: close };
};

/** ສຽງທີ່ອັດ → WAV 16 kHz ຊ່ອງດຽວ (ທຸກ browser ອັດຄົນລະແບບ — server ຮັບແບບດຽວ) */
const toWav = async (recorded: Blob) => {
  const sound = await soundContext().decodeAudioData(await recorded.arrayBuffer());
  const rate = 16000;
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(sound.duration * rate)), rate);
  const source = offline.createBufferSource();
  source.buffer = sound;
  source.connect(offline.destination);
  source.start();
  const samples = (await offline.startRendering()).getChannelData(0);
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const word = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  word(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return new Blob([view.buffer], { type: 'audio/wav' });
};

const transcribe = async (wav: Blob, lang: LangCode, signal: AbortSignal): Promise<string> => {
  const body = new FormData();
  body.append('audio', wav, 'voice.wav');
  body.append('lang', lang);
  const res = await fetch(`${CONFIG.URLAPI}/ai/transcribe`, { method: 'POST', headers: { Authorization: `Bearer ${getToken() ?? ''}` }, body, signal });
  if (res.status === 401) goToLogin();
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(String(data?.message ?? 'aiListenFailed'));
  return joinText(String(data?.text ?? ''));
};

/** ຕອນເລີ່ມອັດ ຍັງມີສຽງສັນຍານຂອງເຮົາເອງ — ບໍ່ນັບວ່າຜູ້ໃຊ້ເວົ້າ */
const SETTLE_MS = 300;
/** ດັງກວ່ານີ້ (RMS) ຈຶ່ງນັບວ່າເວົ້າ — ແລະ ຕ້ອງດັງກວ່າສຽງອ້ອມຂ້າງ */
const MIN_LEVEL = 0.012;

const serverEars = (o: Options): Ears => {
  const request = new AbortController();
  let over = false;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let unwatch = () => undefined as void;
  let wanted = true;
  let spoke = false;

  const release = () => {
    unwatch();
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
  };
  const finish = (text: string, problem?: string) => {
    if (over) return;
    over = true;
    release();
    o.onDone(text, problem);
  };
  const stop = () => {
    wanted = false;
    if (recorder?.state === 'recording') recorder.stop();
  };
  const cancel = () => {
    over = true;
    request.abort();
    if (recorder?.state === 'recording') recorder.stop();
    release();
  };

  const record = async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (error) {
      finish('', (error as DOMException).name === 'NotAllowedError' ? 'aiVoiceBlocked' : 'aiVoiceNoMic');
      return;
    }
    // ເລີກກ່ອນຜູ້ໃຊ້ອະນຸຍາດໄມ
    if (over) return release();
    if (!wanted) return finish('');
    const parts: Blob[] = [];
    const running = new MediaRecorder(stream);
    recorder = running;
    running.ondataavailable = (event) => parts.push(event.data);
    running.onstop = async () => {
      release();
      if (over) return;
      if (!spoke) return finish('');
      o.onWorking?.();
      try {
        const wav = await toWav(new Blob(parts, { type: running.mimeType }));
        const text = await transcribe(wav, o.lang, request.signal);
        if (!over && text) o.onClip?.(wav);
        finish(text);
      } catch (error) {
        finish('', error instanceof Error && !(error instanceof TypeError) && !(error instanceof DOMException) ? error.message : 'aiListenFailed');
      }
    };
    running.start();

    const startedAt = Date.now();
    let lastLoud = startedAt;
    // ເລີ່ມຈາກລະດັບມິດ — ຜູ້ທີ່ເວົ້າທັນທີທີ່ເປີດໄມ ບໍ່ຖືກນັບເປັນສຽງອ້ອມຂ້າງ
    let floor = MIN_LEVEL;
    unwatch = watchLevel(stream, (level) => {
      // ສຽງອ້ອມຂ້າງ: ລົງໄວ ຂຶ້ນຊ້າ
      floor = Math.min(level, floor * 1.02);
      o.onLevel?.(loudness(level));
      const now = Date.now();
      if (now - startedAt > SETTLE_MS && level > Math.max(MIN_LEVEL, floor * 2.5)) {
        if (!spoke) o.onSpeech?.();
        spoke = true;
        lastLoud = now;
      }
      if (now - startedAt > MAX_RECORD_MS) stop();
      else if (spoke ? o.pause && now - lastLoud > o.pause : now - startedAt > o.idle) stop();
    });
  };
  record();
  return { stop, cancel };
};

/** ເລີ່ມຟັງ — ຟັງບໍ່ໄດ້ທັງສອງທາງ = onDone('', ເຫດຜົນ) */
export const openEars = (o: Options): Ears => {
  const recorderReady = o.server && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
  if (!recognitionClass() || ((o.onClip || deaf.has(o.lang)) && recorderReady)) {
    if (recorderReady) return serverEars(o);
    window.setTimeout(() => o.onDone('', 'aiVoiceNoLang'));
    return { stop: () => undefined, cancel: () => undefined };
  }
  let ears = browserEars(o, (problem) => {
    if (recorderReady) ears = serverEars(o);
    else o.onDone('', problem);
  });
  return { stop: () => ears.stop(), cancel: () => ears.cancel() };
};
