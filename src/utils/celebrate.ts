/**
 * ສະຫຼອງສັ້ນໆ (confetti ~1.8 ວິ) ເທິງສຸດຂອງໜ້າ — ເຊັ່ນ ໃບສະເໜີລາຄາ ປິດໄດ້. ບໍ່ມີ library: canvas ດຽວ ລຶບເອງເມື່ອຈົບ.
 * ຜູ້ໃຊ້ທີ່ປິດ animation (prefers-reduced-motion) = ບໍ່ສະແດງ. ເອີ້ນຊ້ອນກັນ = ອັນເກົ່າຢຸດກ່ອນ
 */

const COLORS = ['#0b8a6a', '#12a06c', '#3fd0a4', '#f5b400', '#ffd36b', '#1d7fc4', '#e86c9a'];
const DURATION = 1800;
const COUNT = 150;

type Piece = { x: number; y: number; vx: number; vy: number; size: number; color: string; turn: number; spin: number; wide: boolean };

let stopCurrent: (() => void) | null = null;

export const celebrate = () => {
  if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  stopCurrent?.();
  const canvas = document.createElement('canvas');
  const ratio = window.devicePixelRatio || 1;
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '20000' });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }
  ctx.scale(ratio, ratio);

  // ຍິງຂຶ້ນຈາກສອງມຸມລຸ່ມ ເຂົ້າຫາກາງຈໍ
  const pieces: Piece[] = Array.from({ length: COUNT }, (_, i) => {
    const left = i % 2 === 0;
    const angle = (left ? -60 : -120) + (Math.random() - 0.5) * 40;
    const speed = 11 + Math.random() * 9;
    return {
      x: left ? width * 0.08 : width * 0.92,
      y: height + 10,
      vx: Math.cos((angle * Math.PI) / 180) * speed,
      vy: Math.sin((angle * Math.PI) / 180) * speed * 1.35,
      size: 6 + Math.random() * 6,
      color: COLORS[i % COLORS.length],
      turn: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      wide: Math.random() > 0.5,
    };
  });

  const start = performance.now();
  let raf = 0;
  const stop = () => {
    cancelAnimationFrame(raf);
    canvas.remove();
    if (stopCurrent === stop) stopCurrent = null;
  };
  stopCurrent = stop;
  const frame = (now: number) => {
    const t = now - start;
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - DURATION * 0.65) / (DURATION * 0.35));
    for (const p of pieces) {
      p.vy += 0.32;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.turn += p.spin;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.turn);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.wide ? p.size / 2 : p.size / 3);
      ctx.restore();
    }
    if (t < DURATION) raf = requestAnimationFrame(frame);
    else stop();
  };
  raf = requestAnimationFrame(frame);
};
