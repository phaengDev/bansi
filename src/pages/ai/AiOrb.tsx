import { useEffect, useRef } from 'react';
import { soundLevel } from './mouth';
import type { TalkPhase } from './useTalk';

/**
 * ວົງກົມຂອງ AI ຕອນລົມກັນດ້ວຍສຽງ — ແທນຕົວໜັງສືທັງໝົດ: ແຖບແສງສີຂຽວ (ຄືໃນຮູບ AI ຂອງບໍລິສັດ) ເຄື່ອນໄຫວຕາມສະຖານະ.
 * ຟັງ = ໄຫຼຊ້າໆ, ໄດ້ຍິນຜູ້ໃຊ້ = ແຮງຂຶ້ນ, ຄິດ = ໝຸນ, AI ເວົ້າ = ເຕັ້ນຕາມຄວາມດັງຂອງສຽງແທ້, ພັກ = ສີເທົາ ຢຸດນິ້ງ
 */

/** ຂະໜາດແຕ້ມ (px) — CSS ຫຍໍ້ລົງຕາມບ່ອນ */
const SIZE = 440;
const MID = SIZE / 2;
const RADIUS = SIZE * 0.366;
/** ຊັ້ນຂອງແຕ່ລະແຖບແສງ — ຫຼາຍ = ຂອບນຸ້ມ */
const LAYERS = 12;
/** ແຕ້ມ ~30 ຮູບຕໍ່ວິນາທີ — ຄອມຫ້ອງການເກົ່າໆກໍ່ບໍ່ໜັກ */
const FRAME_MS = 30;

type Rgb = readonly [number, number, number];
/** ສີຂອງແຖບແສງ: ຟັງ (ຂຽວ) → ເວົ້າ (ຟ້າຂຽວ) */
const LISTEN: readonly Rgb[] = [[190, 245, 120], [70, 225, 140], [20, 190, 165], [120, 240, 200]];
const SPEAK: readonly Rgb[] = [[150, 250, 215], [50, 215, 205], [30, 160, 225], [170, 240, 255]];
const GREY: Rgb = [135, 155, 165];

const mixed = (a: Rgb, b: Rgb, part: number): Rgb => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part, a[2] + (b[2] - a[2]) * part];
const paint = ([r, g, b]: Rgb, alpha: number) => `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${alpha})`;

/** ແຮງ (0–1), ຄວາມໄວ, ການໝຸນ, ສີຂອງການເວົ້າ, ສີເທົາ */
type Mood = { force: number; speed: number; spin: number; speak: number; grey: number };
const moodOf = (phase: TalkPhase, hearing: boolean, time: number): Mood => {
  // ບໍ່ມີຄ່າຄວາມດັງ (ສຽງຂອງ browser / ໄມຂອງຜູ້ໃຊ້) = ຈັງຫວະຄ້າຍການເວົ້າ
  const beat = 0.35 + 0.45 * Math.abs(Math.sin(time * 5.1) * Math.sin(time * 2.3));
  if (phase === 'speaking') return { force: 0.2 + 0.8 * (soundLevel() || beat), speed: 1.5, spin: 0, speak: 1, grey: 0 };
  if (phase === 'thinking') return { force: 0.24, speed: 1.1, spin: 1.5, speak: 0.5, grey: 0 };
  if (phase === 'listening') return hearing ? { force: beat, speed: 1.3, spin: 0, speak: 0, grey: 0 } : { force: 0.16, speed: 0.6, spin: 0, speak: 0, grey: 0 };
  return { force: 0.05, speed: 0.15, spin: 0, speak: 0, grey: 1 };
};

const draw = (pen: CanvasRenderingContext2D, now: Mood, flow: number, turn: number) => {
  const tones = LISTEN.map((tone, i) => mixed(mixed(tone, SPEAK[i], now.speak), GREY, now.grey));
  const radius = RADIUS * (0.95 + 0.012 * Math.sin(flow * 1.4) + 0.09 * now.force);
  pen.clearRect(0, 0, SIZE, SIZE);

  // ແສງອ້ອມວົງ
  const glow = pen.createRadialGradient(MID, MID, radius * 0.9, MID, MID, MID);
  glow.addColorStop(0, paint(tones[1], 0.16 + 0.3 * now.force));
  glow.addColorStop(1, paint(tones[1], 0));
  pen.fillStyle = glow;
  pen.fillRect(0, 0, SIZE, SIZE);

  pen.save();
  pen.beginPath();
  pen.arc(MID, MID, radius, 0, Math.PI * 2);
  pen.clip();
  const ball = pen.createRadialGradient(MID - radius * 0.3, MID - radius * 0.45, radius * 0.1, MID, MID, radius * 1.05);
  ball.addColorStop(0, paint(mixed(tones[2], [8, 70, 72], 0.35), 1));
  ball.addColorStop(0.6, paint(mixed(tones[2], [6, 48, 56], 0.72), 1));
  ball.addColorStop(1, paint(mixed(tones[2], [3, 26, 36], 0.88), 1));
  pen.fillStyle = ball;
  pen.fillRect(0, 0, SIZE, SIZE);

  // ແຖບແສງໄຂວ້ກັນ
  pen.translate(MID, MID);
  pen.rotate(-0.45 + turn);
  pen.globalCompositeOperation = 'lighter';
  tones.forEach((tone, i) => {
    const swing = radius * (0.16 + 0.42 * now.force) * (1 - i * 0.1);
    const thick = radius * (0.2 + 0.26 * now.force) * (1 - i * 0.12);
    const line = (x: number, side: number) => {
      const at = x / radius;
      const ends = Math.cos((at * Math.PI) / 2.3);
      return (
        radius * (i - 1.5) * 0.13 +
        swing * Math.sin(at * (2.1 + i * 0.35) + flow * (1 + i * 0.22) + i * 1.7) +
        side * thick * ends * (0.65 + 0.35 * Math.sin(at * 3.2 - flow * 1.3 + i))
      );
    };
    const shade = pen.createLinearGradient(-radius, 0, radius, 0);
    shade.addColorStop(0, paint(tone, 0));
    shade.addColorStop(0.3 + i * 0.12, paint(tone, (0.45 + 0.25 * now.force) / LAYERS));
    shade.addColorStop(1, paint(tone, 0.05 / LAYERS));
    pen.fillStyle = shade;
    // ຂອບນຸ້ມ: ແຕ້ມຊ້ອນຈາກກວ້າງ-ຈາງ ຫາ ແຄບ-ແຈ້ງ
    for (let layer = 1; layer <= LAYERS; layer += 1) {
      const width = 1.7 * (layer / LAYERS) ** 1.4;
      pen.beginPath();
      for (let x = -radius; x <= radius; x += 10) pen.lineTo(x, line(x, width));
      for (let x = radius; x >= -radius; x -= 10) pen.lineTo(x, line(x, -width));
      pen.fill();
    }
  });
  pen.restore();

  // ແສງສະທ້ອນເທິງ ແລະ ຂອບ — ໃຫ້ເປັນໜ່ວຍກົມ
  pen.save();
  pen.beginPath();
  pen.arc(MID, MID, radius, 0, Math.PI * 2);
  pen.clip();
  const shine = pen.createRadialGradient(MID - radius * 0.32, MID - radius * 0.62, 0, MID - radius * 0.32, MID - radius * 0.62, radius * 0.75);
  shine.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
  shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
  pen.fillStyle = shine;
  pen.fillRect(0, 0, SIZE, SIZE);
  const rim = pen.createRadialGradient(MID, MID, radius * 0.84, MID, MID, radius);
  rim.addColorStop(0, paint(tones[3], 0));
  rim.addColorStop(1, paint(tones[3], 0.38));
  pen.fillStyle = rim;
  pen.fillRect(0, 0, SIZE, SIZE);
  pen.restore();
};

const AiOrb = ({ phase, hearing }: { phase: TalkPhase; hearing: boolean }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef({ phase, hearing });
  useEffect(() => {
    state.current = { phase, hearing };
  });

  useEffect(() => {
    const pen = canvas.current?.getContext('2d');
    if (!pen) return;
    // ຜູ້ໃຊ້ທີ່ປິດການເຄື່ອນໄຫວໃນເຄື່ອງ: ບໍ່ໄຫຼ ບໍ່ໝຸນ — ເຫັນແຕ່ສີ ແລະ ຂະໜາດປ່ຽນ
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const now = moodOf(state.current.phase, false, 0);
    let flow = 0;
    let turn = 0;
    let last = performance.now();
    let frame = 0;
    const step = (at: number) => {
      frame = requestAnimationFrame(step);
      if (at - last < FRAME_MS) return;
      const passed = Math.min(0.1, (at - last) / 1000);
      last = at;
      const goal = moodOf(state.current.phase, state.current.hearing, at / 1000);
      // ຄ່ອຍໆປ່ຽນ: ແຮງຂຶ້ນໄວ ລົງຊ້າ
      (Object.keys(goal) as (keyof Mood)[]).forEach((key) => {
        const rate = key !== 'force' ? 3 : goal.force > now.force ? 14 : 5;
        now[key] += (goal[key] - now[key]) * Math.min(1, passed * rate);
      });
      if (!still) {
        flow += passed * now.speed;
        turn += passed * now.spin;
      }
      draw(pen, now, flow, turn);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <canvas ref={canvas} width={SIZE} height={SIZE} aria-hidden="true" />;
};

export default AiOrb;
