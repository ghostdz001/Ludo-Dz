import { getEnvironment, type EnvironmentId } from '../data/environments';
import { cn } from '../lib/cn';

/**
 * Original flat SVG scenes for the Algerian environments (Phase 2 + 3.6B).
 * Pure inline SVG — no external images.
 */
export function EnvironmentArt({ envId, className }: { envId: EnvironmentId; className?: string }) {
  const s = getEnvironment(envId).scene;
  return (
    <svg viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice" className={cn('h-full w-full', className)} role="img" aria-label={envId}>
      <defs>
        <linearGradient id={`env-sky-${envId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={s.skyTop} />
          <stop offset="100%" stopColor={s.skyBottom} />
        </linearGradient>
      </defs>
      <rect width={400} height={180} fill={`url(#env-sky-${envId})`} />
      {envId === 'algiers' && <Algiers s={s} />}
      {envId === 'constantine' && <Constantine s={s} />}
      {envId === 'sahara' && <Sahara s={s} />}
      {envId === 'oran' && <Oran s={s} />}
      {envId === 'tlemcen' && <Tlemcen s={s} />}
      {envId === 'kabylie' && <Kabylie s={s} />}
      {envId === 'annaba' && <Annaba s={s} />}
      {envId === 'aures' && <Aures s={s} />}
    </svg>
  );
}

type Scene = ReturnType<typeof getEnvironment>['scene'];

function Sun({ s, cx = 322, cy = 42, r = 20 }: { s: Scene; cx?: number; cy?: number; r?: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r + 13} fill={s.sun} opacity={0.22} />
      <circle cx={cx} cy={cy} r={r} fill={s.sun} />
    </g>
  );
}

function Algiers({ s }: { s: Scene }) {
  const houses = [
    [18, 96, 44, 84], [58, 74, 38, 106], [92, 108, 48, 72], [136, 82, 40, 98],
    [172, 112, 52, 68], [220, 92, 42, 88], [258, 118, 50, 62], [304, 100, 44, 80],
  ] as const;
  return (
    <g>
      <Sun s={s} />
      <path d="M0 150 L400 126 L400 180 L0 180 Z" fill={s.far} opacity={0.55} />
      {houses.map(([x, y, w, h], i) => (
        <g key={i}>
          <rect x={x} y={y} width={w} height={h} rx={4} fill={i % 2 ? s.mid : s.near} />
          <rect x={x + 7} y={y + 12} width={9} height={12} rx={2} fill={s.skyTop} opacity={0.75} />
          <rect x={x + w - 16} y={y + 12} width={9} height={12} rx={2} fill={s.skyTop} opacity={0.75} />
          <rect x={x + w / 2 - 5} y={y + h - 20} width={10} height={20} rx={4} fill={s.accent} opacity={0.85} />
        </g>
      ))}
      <g fill={s.near}>
        <rect x={352} y={52} width={15} height={128} rx={3} />
        <polygon points="348,52 371,52 359,30" />
      </g>
      <path d="M0 180 L400 168 L400 180 Z" fill={s.accent} opacity={0.5} />
    </g>
  );
}

function Constantine({ s }: { s: Scene }) {
  return (
    <g>
      <Sun s={s} cx={58} cy={40} r={17} />
      <polygon points="0,180 0,96 92,120 150,180" fill={s.mid} />
      <polygon points="400,180 400,90 292,118 240,180" fill={s.mid} />
      <polygon points="0,180 90,140 170,180" fill={s.near} opacity={0.85} />
      <polygon points="400,180 310,142 235,180" fill={s.near} opacity={0.85} />
      <path d="M28 116 Q200 58 372 116" stroke={s.sun} strokeWidth={7} fill="none" />
      <path d="M28 116 Q200 58 372 116" stroke={s.skyTop} strokeWidth={2} strokeDasharray="4 8" fill="none" />
      <path d="M86 100 L86 138 M132 84 L132 134 M200 74 L200 130 M268 84 L268 134 M314 100 L314 140" stroke={s.sun} strokeWidth={4} />
      <path d="M150 180 Q200 156 250 180" stroke={s.far} strokeWidth={6} fill="none" strokeLinecap="round" />
      <path d="M120 180 Q200 148 280 180" stroke={s.far} strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.7} />
      <g fill={s.near}>
        <rect x={20} y={104} width={16} height={26} rx={3} />
        <rect x={364} y={104} width={16} height={26} rx={3} />
      </g>
    </g>
  );
}

function Sahara({ s }: { s: Scene }) {
  return (
    <g>
      <Sun s={s} cx={200} cy={58} r={26} />
      <path d="M0 118 Q120 84 240 112 T400 104 L400 180 L0 180 Z" fill={s.far} />
      <path d="M0 142 Q140 110 260 138 T400 132 L400 180 L0 180 Z" fill={s.mid} />
      <path d="M0 164 Q160 138 400 158 L400 180 L0 180 Z" fill={s.near} />
      <g stroke={s.skyTop} strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.85}>
        <path d="M82 168 Q86 128 76 104" />
        <path d="M76 104 q-26 -16 -38 -4 M76 104 q-8 -24 8 -30 M76 104 q22 -20 36 -10 M76 104 q28 -4 36 10 M76 104 q-22 -6 -30 6" />
      </g>
      <g stroke={s.skyTop} strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.7}>
        <path d="M316 172 Q319 142 312 124" />
        <path d="M312 124 q-20 -12 -28 -2 M312 124 q24 -14 34 -4 M312 124 q-4 -18 8 -22" />
      </g>
      <ellipse cx={200} cy={166} rx={52} ry={7} fill={s.skyTop} opacity={0.35} />
    </g>
  );
}

function Oran({ s }: { s: Scene }) {
  return (
    <g>
      <Sun s={s} cx={70} cy={42} r={18} />
      <path d="M0 108 Q200 88 400 104 L400 180 L0 180 Z" fill={s.far} opacity={0.65} />
      <g fill={s.near}>
        <polygon points="0,180 0,128 120,142 170,180" />
        <polygon points="262,180 300,140 400,152 400,180" />
      </g>
      <g>
        <rect x={318} y={92} width={18} height={54} rx={4} fill={s.near} />
        <path d="M318 104 h18 M318 120 h18" stroke={s.accent} strokeWidth={5} />
        <polygon points="315,92 339,92 327,72" fill={s.accent} />
        <circle cx={327} cy={88} r={5} fill={s.sun} />
      </g>
      <g stroke={s.near} strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.85}>
        <path d="M20 142 q18 -14 36 0 t36 0 t36 0" />
        <path d="M60 162 q18 -14 36 0 t36 0 t36 0" />
        <path d="M180 158 q18 -14 36 0 t36 0" />
      </g>
      <g>
        <polygon points="196,128 196,98 224,122" fill={s.near} />
        <rect x={192} y={126} width={38} height={7} rx={3} fill={s.accent} />
      </g>
      <path d="M96 118 L150 118 L140 132 L104 132 Z" fill={s.near} opacity={0.8} />
    </g>
  );
}

function Tlemcen({ s }: { s: Scene }) {
  return (
    <g>
      <Sun s={s} cx={336} cy={40} r={17} />
      <polygon points="0,150 80,96 170,136 260,90 340,128 400,104 400,180 0,180" fill={s.far} opacity={0.6} />
      <g fill={s.mid}>
        <rect x={52} y={96} width={296} height={84} rx={6} />
      </g>
      <path d="M170 180 L170 118 Q200 84 230 118 L230 180 Z" fill={s.skyTop} />
      <path d="M170 180 L170 118 Q200 84 230 118 L230 180" fill="none" stroke={s.accent} strokeWidth={5} />
      <g fill={s.near}>
        <rect x={86} y={52} width={17} height={128} rx={3} />
        <polygon points="82,52 107,52 94,28" />
        <rect x={297} y={52} width={17} height={128} rx={3} />
        <polygon points="293,52 318,52 305,28" />
      </g>
      <g fill={s.accent}>
        <circle cx={128} cy={128} r={7} />
        <circle cx={272} cy={128} r={7} />
        <polygon points="94,44 100,58 94,72 88,58" />
        <polygon points="305,44 311,58 305,72 299,58" />
      </g>
      <rect x={52} y={150} width={296} height={10} fill={s.accent} opacity={0.8} />
      <path d="M0 180 L400 180 L400 168 L0 168 Z" fill={s.near} />
    </g>
  );
}

function Annaba({ s }: { s: Scene }) {
  return (
    <g>
      <Sun s={s} cx={322} cy={40} r={19} />
      {/* distant headland */}
      <polygon points="230,108 310,84 400,100 400,140 230,140" fill={s.far} opacity={0.85} />
      {/* cliff with the white coastal town */}
      <polygon points="0,96 128,78 168,118 150,180 0,180" fill={s.near} />
      <g fill="#FFF6E5">
        <rect x={18} y={86} width={30} height={18} rx={3} />
        <rect x={54} y={76} width={26} height={20} rx={3} />
        <rect x={86} y={82} width={32} height={18} rx={3} />
        <rect x={40} y={100} width={24} height={15} rx={3} />
        <rect x={96} y={96} width={26} height={16} rx={3} />
      </g>
      <polygon points="54,76 67,64 80,76" fill={s.near} />
      {/* lighthouse on the point */}
      <rect x={136} y={88} width={10} height={34} fill="#FFF6E5" />
      <polygon points="134,88 148,88 141,78" fill={s.accent} />
      {/* sea */}
      <rect x={150} y={132} width={250} height={48} fill={s.mid} />
      <g stroke="#FFF6E5" strokeWidth={3} fill="none" strokeLinecap="round" opacity={0.75}>
        <path d="M168 146 q12 -9 24 0 t24 0 t24 0 t24 0" />
        <path d="M196 162 q12 -9 24 0 t24 0 t24 0" />
        <path d="M282 152 q12 -9 24 0 t24 0 t24 0" />
      </g>
      {/* coral accents glinting on the rocks */}
      <g fill={s.accent}>
        <circle cx={36} cy={150} r={5} />
        <circle cx={52} cy={158} r={4} />
        <circle cx={120} cy={146} r={4.5} />
        <circle cx={136} cy={160} r={3.5} />
      </g>
      {/* sailboat */}
      <g>
        <polygon points="302,118 302,96 318,116" fill="#FFF6E5" />
        <path d="M292 122 L326 122 L320 130 L298 130 Z" fill={s.near} />
      </g>
    </g>
  );
}

function Aures({ s }: { s: Scene }) {
  return (
    <g>
      <Sun s={s} cx={78} cy={40} r={18} />
      <polygon points="0,128 90,52 180,128 270,60 360,124 400,104 400,180 0,180" fill={s.far} />
      <polygon points="0,150 120,84 230,146 320,92 400,138 400,180 0,180" fill={s.mid} opacity={0.95} />
      <polygon points="0,166 150,118 280,158 400,128 400,180 0,180" fill={s.near} />
      {/* snow caps */}
      <polygon points="76,66 90,52 104,66 90,60" fill="#FFF6E5" />
      <polygon points="256,74 270,60 284,74 270,68" fill="#FFF6E5" />
      {/* cedar silhouettes on the near ridge */}
      <g fill={s.skyTop} opacity={0.85}>
        <polygon points="52,158 64,124 76,158" />
        <polygon points="196,164 206,136 216,164" />
        <polygon points="330,158 338,134 346,158" />
      </g>
      {/* stone kasbah village clinging to the slope */}
      <g fill={s.accent} opacity={0.9}>
        <rect x={292} y={134} width={26} height={18} rx={2} />
        <rect x={322} y={142} width={22} height={15} rx={2} />
        <rect x={306} y={148} width={20} height={14} rx={2} />
      </g>
      <g fill="#FFF6E5" opacity={0.85}>
        <polygon points="292,134 305,124 318,134" />
        <polygon points="322,142 333,133 344,142" />
      </g>
    </g>
  );
}

function Kabylie({ s }: { s: Scene }) {
  const zig = '0,172 25,152 50,172 75,152 100,172 125,152 150,172 175,152 200,172 225,152 250,172 275,152 300,172 325,152 350,172 375,152 400,172 400,180 0,180';
  return (
    <g>
      <Sun s={s} cx={202} cy={38} r={16} />
      <polygon points="10,140 110,44 210,140" fill={s.far} />
      <polygon points="150,140 248,58 346,140" fill={s.mid} />
      <polygon points="96,60 110,44 124,60 110,54" fill="#FFF6E5" />
      <polygon points="234,74 248,58 262,74 248,68" fill="#FFF6E5" />
      <polygon points="0,158 110,108 220,158 330,104 400,140 400,180 0,180" fill={s.near} opacity={0.9} />
      <g fill={s.skyTop} opacity={0.8}>
        <rect x={70} y={140} width={30} height={22} rx={3} />
        <rect x={120} y={148} width={26} height={18} rx={3} />
        <rect x={268} y={142} width={30} height={20} rx={3} />
        <rect x={318} y={150} width={24} height={16} rx={3} />
      </g>
      <g fill={s.accent}>
        <polygon points="70,140 85,128 100,140" />
        <polygon points="268,142 283,130 298,142" />
      </g>
      <g fill={s.skyTop} opacity={0.75}>
        <polygon points="180,158 192,132 204,158" />
        <polygon points="350,164 360,142 370,164" />
      </g>
      <polygon points={zig} fill={s.accent} opacity={0.9} />
    </g>
  );
}
