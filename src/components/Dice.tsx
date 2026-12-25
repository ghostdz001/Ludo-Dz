import { useEffect, useRef, useState } from 'react';
import { cn } from '../lib/cn';
import { playDice, playSixCelebration } from '../lib/sound';

const PIPS: Record<number, string[]> = {
  1: ['center'],
  2: ['tl', 'br'],
  3: ['tl', 'center', 'br'],
  4: ['tl', 'tr', 'bl', 'br'],
  5: ['tl', 'tr', 'center', 'bl', 'br'],
  6: ['tl', 'tr', 'ml', 'mr', 'bl', 'br'],
};

const POS: Record<string, string> = {
  tl: 'left-[18%] top-[18%]',
  tr: 'right-[18%] top-[18%]',
  ml: 'left-[18%] top-1/2 -translate-y-1/2',
  mr: 'right-[18%] top-1/2 -translate-y-1/2',
  center: 'left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2',
  bl: 'bottom-[18%] left-[18%]',
  br: 'bottom-[18%] right-[18%]',
};

/**
 * Phase 3.7N: true 3D cube — the value brought to the front by these
 * cube orientations (deg). Adjacent faces: 1 front / 6 back, 3 right /
 * 4 left, 5 top / 2 bottom (opposites sum to 7, like a real die).
 */
const ORIENT: Record<number, { x: number; y: number }> = {
  1: { x: 0, y: 0 },
  2: { x: 90, y: 0 },
  3: { x: 0, y: -90 },
  4: { x: 0, y: 90 },
  5: { x: -90, y: 0 },
  6: { x: 0, y: 180 },
};

/** Physical face placement for each value (translateZ = half the die). */
const FACE_TRANSFORMS: Record<number, string> = {
  1: 'translateZ(var(--dice-half))',
  6: 'rotateY(180deg) translateZ(var(--dice-half))',
  3: 'rotateY(90deg) translateZ(var(--dice-half))',
  4: 'rotateY(-90deg) translateZ(var(--dice-half))',
  5: 'rotateX(90deg) translateZ(var(--dice-half))',
  2: 'rotateX(-90deg) translateZ(var(--dice-half))',
};
const FACE_VALUES = [1, 6, 3, 4, 5, 2];

/**
 * Minimum pointer travel (CSS px) that counts as a deliberate
 * drag/flick of the dice (Phase 3.5A.1, kept in 3.5A.2). Shorter
 * touches are accidental: they never roll (they only wiggle the dice).
 */
export const DICE_DRAG_THRESHOLD_PX = 32;

const MAX_DRAG_OFFSET_PX = 64;
/** Touch drags lift the dice above the fingertip so it stays visible. */
const TOUCH_LIFT_PX = -54;
/** Resting spots stay within this % of the dice size around the centre. */
const REST_RANGE_PCT = 42;

interface DragState {
  dx: number;
  dy: number;
  /** Extra Z-rotation (deg) from drag direction + flick velocity. */
  rz: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Physical in-board dice (Phase 3.5A.2c revision — "the dice must move").
 *
 * - Grabbing (touch/mouse) drags the dice with the pointer (touch
 *   drags float above the fingertip), tilting in 3D by drag direction
 *   and flick velocity. Window-level listeners keep tracking even if
 *   pointer capture is unavailable (e.g. inside preview iframes).
 * - Releasing after a deliberate drag/flick triggers exactly one roll
 *   (`onClick`); the face then plays a fast tumble (`.ludo-dice-rolling`)
 *   while the engine hook cycles cosmetic faces and settles on the true
 *   value, and the dice lands at a **new resting spot near the centre**
 *   every roll (random offset within REST_RANGE_PCT of its own size) —
 *   it never sits statically in the same place between rolls.
 * - A short tap only wiggles the dice (no roll) for tactile feedback.
 * - Keyboard: Enter/Space rolls; the same random landing applies.
 */
export function Dice({
  value,
  rolling = false,
  disabled = false,
  soundEnabled = true,
  playRollSound = false,
  label,
  hint,
  onClick,
  className,
}: {
  value: number | null;
  rolling?: boolean;
  disabled?: boolean;
  /** Master gate for dice sounds (mirrors the user's sound setting). */
  soundEnabled?: boolean;
  /**
   * Play the rattling roll sound on roll start. Local games already
   * rattle via useLudoGame, so this defaults off; the remote screen
   * (silent otherwise) turns it on.
   */
  playRollSound?: boolean;
  label: string;
  /** Accessible hint appended to the aria-label (drag instruction). */
  hint?: string;
  onClick?: () => void;
  className?: string;
}) {
  const interactive = !!onClick && !disabled && !rolling;
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const lastRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const velocityRef = useRef(0);
  const rolledRef = useRef(false);
  const pointerTypeRef = useRef<string>('mouse');
  const timersRef = useRef<number[]>([]);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [returning, setReturning] = useState(false);
  const [wiggle, setWiggle] = useState(false);
  /** Random near-centre resting offset (percent of dice size). */
  const [rest, setRest] = useState({ x: 0, y: 0 });
  /* Phase 3.7N: cumulative cube orientation (deg); grows with spins and
     is re-based to the nearest equivalent of the shown face on landing. */
  const [cube, setCube] = useState(() => ORIENT[value ?? 6] ?? ORIENT[6]);
  const [reducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const wasRollingRef = useRef(false);

  /* Every roll (drag, keyboard or AI) lands at a fresh near-centre spot. */
  useEffect(() => {
    if (rolling) {
      setRest({
        x: (Math.random() * 2 - 1) * REST_RANGE_PCT,
        y: (Math.random() * 2 - 1) * REST_RANGE_PCT,
      });
    }
  }, [rolling]);

  /* Phase 3.7J/K: roll rattle on start (remote only), six jingle on settle. */
  useEffect(() => {
    if (soundEnabled && playRollSound && !wasRollingRef.current && rolling) {
      playDice();
    } else if (soundEnabled && wasRollingRef.current && !rolling && value === 6) {
      playSixCelebration();
    }
    wasRollingRef.current = rolling;
  }, [rolling, value, soundEnabled, playRollSound]);

  /* Phase 3.7N: while rolling, keep adding full turns (plus random
     quarter turns) so the cube tumbles continuously; the landing
     effect below then rotates it to the true face. */
  useEffect(() => {
    if (!rolling || reducedMotion) return;
    const spins = [360, 450, 540, 630, 720];
    const id = window.setInterval(() => {
      setCube((p) => ({
        x: p.x + spins[Math.floor(Math.random() * spins.length)],
        y: p.y + spins[Math.floor(Math.random() * spins.length)],
      }));
    }, 110);
    return () => window.clearInterval(id);
  }, [rolling, reducedMotion]);

  /* Phase 3.7N: when idle, settle on the shown face — nearest
     equivalent angle to the current cumulative spin (short hop). */
  useEffect(() => {
    if (rolling) return;
    const o = ORIENT[value ?? 6] ?? ORIENT[6];
    setCube((p) => {
      const nx = o.x + 360 * Math.round((p.x - o.x) / 360);
      const ny = o.y + 360 * Math.round((p.y - o.y) / 360);
      return nx === p.x && ny === p.y ? p : { x: nx, y: ny };
    });
  }, [rolling, value]);

  useEffect(() => () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
  }, []);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const tiltFor = (dx: number, dy: number): DragState => ({
    dx,
    dy,
    rz: clamp(dx * 0.18 + velocityRef.current * 26, -30, 30),
  });

  /** Ease the dice back to its resting spot with a soft bounce. */
  const snapBack = (from: DragState | null) => {
    startRef.current = null;
    lastRef.current = null;
    setDrag(from);
    setReturning(true);
    clearTimers();
    timersRef.current.push(
      window.setTimeout(() => setDrag(null), 30),
      window.setTimeout(() => setReturning(false), 500),
    );
  };

  const moveClient = (clientX: number, clientY: number) => {
    const start = startRef.current;
    if (!start || !interactive) return;
    const now = performance.now();
    const last = lastRef.current;
    if (last) {
      const dt = Math.max(now - last.t, 1);
      const inst = Math.hypot(clientX - last.x, clientY - last.y) / dt; // px/ms
      velocityRef.current = velocityRef.current * 0.65 + inst * 0.35;
      lastRef.current = { x: clientX, y: clientY, t: now };
    }
    setDrag(
      tiltFor(
        clamp(clientX - start.x, -MAX_DRAG_OFFSET_PX, MAX_DRAG_OFFSET_PX),
        clamp(clientY - start.y, -MAX_DRAG_OFFSET_PX, MAX_DRAG_OFFSET_PX),
      ),
    );
  };

  const upClient = (clientX: number, clientY: number) => {
    const start = startRef.current;
    if (!start) return;
    const rawDx = clientX - start.x;
    const rawDy = clientY - start.y;
    const dist = Math.hypot(rawDx, rawDy);
    const finalDrag = tiltFor(
      clamp(rawDx, -MAX_DRAG_OFFSET_PX, MAX_DRAG_OFFSET_PX),
      clamp(rawDy, -MAX_DRAG_OFFSET_PX, MAX_DRAG_OFFSET_PX),
    );
    const shouldRoll = interactive && dist >= DICE_DRAG_THRESHOLD_PX && !rolledRef.current;
    if (shouldRoll && onClick) {
      rolledRef.current = true;
      onClick();
    } else if (interactive && !rolledRef.current) {
      // Short tap: lively wiggle feedback, but never a roll.
      setWiggle(true);
      timersRef.current.push(window.setTimeout(() => setWiggle(false), 320));
    }
    snapBack(finalDrag);
  };

  const cancelDrag = () => {
    if (startRef.current) snapBack(drag);
  };

  const moveRef = useRef(moveClient);
  moveRef.current = moveClient;
  const upRef = useRef(upClient);
  upRef.current = upClient;
  const cancelRef = useRef(cancelDrag);
  cancelRef.current = cancelDrag;

  /* Track the pointer on the window too, so dragging keeps following
     the finger even if pointer capture is unavailable. */
  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => moveRef.current(e.clientX, e.clientY);
    const onUp = (e: PointerEvent) => upRef.current(e.clientX, e.clientY);
    const onCancel = () => cancelRef.current();
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [drag !== null]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || startRef.current) return;
    clearTimers();
    setReturning(false);
    setWiggle(false);
    pointerTypeRef.current = e.pointerType || 'mouse';
    startRef.current = { x: e.clientX, y: e.clientY };
    lastRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    velocityRef.current = 0;
    rolledRef.current = false;
    setDrag({ dx: 0, dy: 0, rz: 0 });
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* pointer capture unsupported — window listeners keep tracking */
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive || !onClick) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };

  const ariaLabel = `${label}: ${value ?? '—'}${interactive && hint ? ` — ${hint}` : ''}`;
  const lift = drag && pointerTypeRef.current === 'touch' ? TOUCH_LIFT_PX : 0;

  const transform = drag
    ? `translate(${drag.dx}px, ${drag.dy + lift}px) perspective(520px) ` +
      `rotateX(${clamp(-drag.dy * 0.32, -24, 24)}deg) ` +
      `rotateY(${clamp(drag.dx * 0.32, -24, 24)}deg) ` +
      `rotate(${drag.rz}deg) scale(1.06)`
    : `translate(${rest.x}%, ${rest.y}%)`;

  return (
    <div
      role="button"
      tabIndex={interactive ? 0 : -1}
      aria-label={ariaLabel}
      aria-disabled={interactive ? undefined : true}
      title={hint}
      onPointerDown={handlePointerDown}
      onPointerMove={(e) => moveClient(e.clientX, e.clientY)}
      onPointerUp={(e) => upClient(e.clientX, e.clientY)}
      onPointerCancel={cancelDrag}
      onKeyDown={handleKeyDown}
      className={cn(
        'ludo-dice relative h-14 w-14 shrink-0 touch-none select-none sm:h-16 sm:w-16',
        interactive && 'cursor-grab active:cursor-grabbing hover:brightness-105',
        drag && 'cursor-grabbing',
        !interactive && 'cursor-default',
        className,
      )}
      style={{
        touchAction: 'none',
        transform,
        transition: returning
          ? 'transform 460ms cubic-bezier(.2, 1.45, .36, 1)'
          : drag
            ? undefined
            : 'transform 480ms cubic-bezier(.2, 1.4, .36, 1)',
      }}
    >
      {/* Phase 3.7N: real 3D cube — six physical faces inside a
          perspective scene; the cube tumbles by accumulated turns
          while rolling and lands on the true face (see ORIENT). */}
      <div
        aria-hidden="true"
        className={cn('ludo-dice-scene absolute inset-0', !rolling && wiggle && 'ludo-dice-wiggle')}
      >
        <span className="ludo-dice-shadow" />
        <div
          className={cn('ludo-dice-cube absolute inset-0', rolling && 'ludo-dice-rolling')}
          style={{
            transform: `rotateX(${cube.x}deg) rotateY(${cube.y}deg)`,
            transition: reducedMotion
              ? 'none'
              : rolling
                ? 'transform 185ms linear'
                : 'transform 300ms cubic-bezier(.22,.9,.3,1.05)',
            background: 'var(--theme-dice-bg, #FFFDF6)',
            borderRadius: '22%',
          }}
        >
          {FACE_VALUES.map((v) => (
            <div
              key={v}
              className="ludo-dice-face absolute inset-0 overflow-hidden rounded-[1.6rem]"
              style={{
                transform: FACE_TRANSFORMS[v],
                background: 'var(--theme-dice-bg, #FFFDF6)',
                boxShadow:
                  'inset 0 2px 3px rgba(255,255,255,0.9), inset 0 -6px 10px rgba(0,0,0,0.18), inset -4px 0 8px rgba(0,0,0,0.08)',
              }}
            >
              {/* Glossy face shading */}
              <span className="pointer-events-none absolute inset-0 rounded-[1.6rem] bg-gradient-to-br from-white/45 via-transparent to-black/15" />
              {(PIPS[v] ?? PIPS[6]).map((pos) => (
                <span
                  key={pos}
                  className={cn('pointer-events-none absolute h-[19%] w-[19%] rounded-full', POS[pos])}
                  style={{
                    background: 'var(--theme-dice-dot, #D21034)',
                    boxShadow: 'inset 0 2px 3px rgba(0,0,0,0.35), 0 1px 0 rgba(255,255,255,0.5)',
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
