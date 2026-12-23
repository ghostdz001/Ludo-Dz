import { useId } from 'react';
import type { GameCharacter } from '../data/characters';
import { getEnvironment } from '../data/environments';
import { cn } from '../lib/cn';

function starPoints(cx: number, cy: number, ro: number, ri: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? ro : ri;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

/** Silhouette motif of the character's environment, behind the bust. */
function EnvMotif({ envId, mid, near }: { envId: string; mid: string; near: string }) {
  switch (envId) {
    case 'algiers':
      return (
        <g fill={near} opacity={0.5}>
          <rect x={18} y={118} width={34} height={52} rx={3} />
          <rect x={44} y={100} width={28} height={70} rx={3} />
          <rect x={134} y={104} width={30} height={66} rx={3} />
          <rect x={156} y={76} width={10} height={94} rx={2} />
          <polygon points="156,76 166,76 161,62" />
        </g>
      );
    case 'constantine':
      return (
        <g stroke={near} fill="none" opacity={0.55}>
          <path d="M14 108 Q100 62 186 108" strokeWidth={7} />
          <path d="M14 108 Q100 62 186 108" strokeWidth={2} strokeDasharray="3 7" />
          <path d="M40 96 L40 150 M78 82 L78 150 M122 82 L122 150 M160 96 L160 150" strokeWidth={5} />
          <path d="M8 168 L66 128 L96 168 L128 124 L192 168 L192 200 L8 200 Z" fill={near} stroke="none" opacity={0.65} />
        </g>
      );
    case 'sahara':
      return (
        <g fill={near} opacity={0.5}>
          <path d="M0 158 Q60 128 120 156 T240 150 L240 210 L0 210 Z" transform="translate(-20 0)" />
          <path d="M0 178 Q80 152 150 176 T260 172 L260 210 L0 210 Z" transform="translate(-24 0)" opacity={0.75} />
        </g>
      );
    case 'oran':
      return (
        <g fill="none" stroke={near} strokeWidth={5} strokeLinecap="round" opacity={0.55}>
          <path d="M10 150 q14 -12 28 0 t28 0 t28 0 t28 0 t28 0 t28 0" />
          <path d="M22 172 q14 -12 28 0 t28 0 t28 0 t28 0 t28 0" />
          <path d="M10 192 q14 -12 28 0 t28 0 t28 0 t28 0 t28 0 t28 0" />
          <polygon points="150,96 176,128 142,128" fill={mid} stroke="none" opacity={0.85} />
        </g>
      );
    case 'tlemcen':
      return (
        <g fill="none" stroke={near} strokeWidth={6} opacity={0.5}>
          <path d="M52 200 L52 96 Q100 44 148 96 L148 200" />
          <path d="M72 200 L72 108 Q100 70 128 108 L128 200" strokeWidth={4} />
          <rect x={160} y={70} width={12} height={130} fill={near} stroke="none" />
          <polygon points="160,70 172,70 166,54" fill={near} stroke="none" />
        </g>
      );
    case 'kabylie':
      return (
        <g fill={near} opacity={0.5}>
          <polygon points="6,176 66,92 126,176" />
          <polygon points="88,176 142,104 196,176" opacity={0.8} />
          <polygon points="58,104 66,92 74,104 66,100" fill="#FFF6E5" />
          <polygon points="134,116 142,104 150,116 142,112" fill="#FFF6E5" />
        </g>
      );
    case 'annaba':
      return (
        <g fill="none" stroke={near} strokeWidth={5} strokeLinecap="round" opacity={0.55}>
          <path d="M6 152 q13 -11 26 0 t26 0 t26 0 t26 0" />
          <path d="M16 172 q13 -11 26 0 t26 0 t26 0" />
          <polygon points="150,92 176,124 140,124" fill={mid} stroke="none" opacity={0.85} />
        </g>
      );
    case 'aures':
      return (
        <g fill={near} opacity={0.55}>
          <polygon points="4,178 64,104 124,178" />
          <polygon points="84,178 138,118 192,178" opacity={0.8} />
          <polygon points="56,116 64,104 72,116 64,112" fill="#FFF6E5" />
          <polygon points="130,130 138,118 146,130 138,126" fill="#FFF6E5" />
        </g>
      );
    default:
      return null;
  }
}

/** The 15 unique signature accessories (one per character). */
function Accessory({ character }: { character: GameCharacter }) {
  const p = character.palette;
  const gold = '#FFC857';
  switch (character.accessory) {
    case 'star-medal':
      return (
        <g>
          <path d="M82 138 Q100 162 118 138" fill="none" stroke={gold} strokeWidth={3} />
          <circle cx={100} cy={166} r={12} fill={gold} stroke="#8A6A14" strokeWidth={2} />
          <polygon points={starPoints(100, 166, 7, 3)} fill="#006233" />
        </g>
      );
    case 'jasmine':
      return (
        <g>
          <path d="M136 176 Q150 156 148 140" fill="none" stroke="#2E7D52" strokeWidth={3.5} strokeLinecap="round" />
          <ellipse cx={140} cy={158} rx={9} ry={4} fill="#2E7D52" transform="rotate(-38 140 158)" />
          {[0, 72, 144, 216, 288].map((deg) => {
            const a = (deg * Math.PI) / 180;
            return <circle key={deg} cx={148 + 8 * Math.cos(a)} cy={134 + 8 * Math.sin(a)} r={6} fill="#FFFDF6" stroke="#E3D5B8" strokeWidth={1} />;
          })}
          <circle cx={148} cy={134} r={3.4} fill="#FFC857" />
        </g>
      );
    case 'lantern':
      return (
        <g>
          <path d="M44 142 q8 -10 16 0" fill="none" stroke={gold} strokeWidth={3} />
          <rect x={42} y={142} width={20} height={30} rx={5} fill={gold} stroke="#8A6A14" strokeWidth={2} />
          <circle cx={52} cy={157} r={7} fill="#FFF3B0" stroke="#C99327" strokeWidth={1.5} />
          <path d="M30 150 l-6 -3 M74 150 l6 -3 M30 164 l-7 0 M74 164 l7 0" stroke={gold} strokeWidth={2.4} strokeLinecap="round" />
        </g>
      );
    case 'palm-frond':
      return (
        <g stroke="#2E7D52" strokeWidth={3} strokeLinecap="round" fill="none">
          <path d="M138 178 Q152 152 158 126" />
          <path d="M152 140 l-14 -6 M156 132 l-13 -8 M158 126 l-9 -10 M154 146 l-15 -2 M160 138 l-12 3" />
          <circle cx={146} cy={158} r={4} fill="#E08A2E" stroke="none" />
          <circle cx={152} cy={148} r={4} fill="#B96F1D" stroke="none" />
        </g>
      );
    case 'bridge-key':
      return (
        <g transform="rotate(32 150 156)">
          <circle cx={140} cy={146} r={10} fill="none" stroke={gold} strokeWidth={5} />
          <path d="M148 152 L172 152" stroke={gold} strokeWidth={6} strokeLinecap="round" />
          <path d="M164 152 l0 10 M174 152 l0 12" stroke={gold} strokeWidth={5} strokeLinecap="round" />
        </g>
      );
    case 'shell':
      return (
        <g>
          <path d="M134 162 a20 20 0 0 1 32 0 l-5 6 h-22 Z" fill={p.secondary} stroke="#B45F10" strokeWidth={2} />
          <path d="M142 162 L146 146 M150 162 L150 144 M158 162 L154 146" stroke="#B45F10" strokeWidth={2} fill="none" />
          <path d="M136 168 h28" stroke="#B45F10" strokeWidth={3} strokeLinecap="round" />
        </g>
      );
    case 'star-circlet':
      return (
        <g>
          <path d="M88 138 Q100 150 112 138" fill="none" stroke={gold} strokeWidth={2.6} />
          <polygon points={starPoints(100, 156, 8, 3.6)} fill={gold} stroke="#8A6A14" strokeWidth={1.2} />
        </g>
      );
    case 'feather':
      return (
        <g transform="rotate(28 152 150)">
          <path d="M152 118 C166 132 166 158 152 176 C138 158 138 132 152 118 Z" fill={p.secondary} stroke={p.primary} strokeWidth={2.2} />
          <path d="M152 122 L152 180" stroke={p.primary} strokeWidth={2} />
          <path d="M152 138 l9 -5 M152 150 l10 -5 M152 138 l-9 -5 M152 150 l-10 -5" stroke={p.primary} strokeWidth={1.6} />
        </g>
      );
    case 'story-book':
      return (
        <g>
          <path d="M100 158 C88 150 76 150 66 154 L66 180 C76 176 88 176 100 182 C112 176 124 176 134 180 L134 154 C124 150 112 150 100 158 Z" fill="#FFFDF6" stroke={p.primary} strokeWidth={2.2} />
          <path d="M100 158 L100 182" stroke={p.primary} strokeWidth={2} />
          <path d="M72 162 q10 -3 20 0 M72 170 q10 -3 20 0 M108 162 q10 -3 20 0 M108 170 q10 -3 20 0" stroke="#B9A37E" strokeWidth={1.8} fill="none" />
        </g>
      );
    case 'woven-sash':
      return (
        <g>
          <rect x={22} y={156} width={156} height={23} rx={3} fill={p.primary} transform="rotate(17 100 168)" />
          {[44, 74, 104, 134].map((x) => (
            <polygon key={x} points={`${x},162 ${x + 8},168 ${x},174 ${x - 8},168`} fill={p.secondary} transform={`rotate(17 ${x} 168)`} />
          ))}
        </g>
      );
    case 'clay-jug':
      return (
        <g>
          <path d="M44 146 h14 M47 146 q-3 8 -8 12 q-7 6 -6 14 q1 12 12 12 l6 0 q11 0 12 -12 q1 -8 -6 -14 q-5 -4 -8 -12" fill="#B96F1D" stroke="#7A4A10" strokeWidth={2} />
          <path d="M38 160 q13 5 26 0" stroke="#F2E3C9" strokeWidth={2.4} fill="none" />
          <path d="M45 146 v-6 h12 v6" fill="none" stroke="#7A4A10" strokeWidth={2.4} />
        </g>
      );
    case 'date-cluster':
      return (
        <g>
          <path d="M146 128 Q158 142 154 158" fill="none" stroke="#7A4A10" strokeWidth={3.4} strokeLinecap="round" />
          {[
            [150, 148], [160, 150], [146, 160], [156, 162], [150, 172], [161, 166],
          ].map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx={6.4} ry={8.4} fill={i % 2 ? '#B45F10' : '#D97706'} stroke="#7A4A10" strokeWidth={1.2} transform={`rotate(${(i % 3) * 9 - 9} ${x} ${y})`} />
          ))}
        </g>
      );
    case 'olive-branch':
      return (
        <g>
          <path d="M140 180 Q152 156 158 130" fill="none" stroke="#4E7A3A" strokeWidth={3.4} strokeLinecap="round" />
          <ellipse cx={146} cy={164} rx={9} ry={4} fill="#5E9150" transform="rotate(-42 146 164)" />
          <ellipse cx={154} cy={156} rx={9} ry={4} fill="#6FA35C" transform="rotate(34 154 156)" />
          <ellipse cx={150} cy={146} rx={8.5} ry={3.8} fill="#5E9150" transform="rotate(-36 150 146)" />
          <ellipse cx={157} cy={139} rx={8} ry={3.6} fill="#6FA35C" transform="rotate(28 157 139)" />
          <circle cx={149} cy={158} r={4.6} fill="#3E5E2E" stroke="#2C471E" strokeWidth={1.2} />
          <circle cx={156} cy={149} r={4.2} fill="#4E7A3A" stroke="#2C471E" strokeWidth={1.2} />
          <circle cx={153} cy={168} r={4} fill="#3E5E2E" stroke="#2C471E" strokeWidth={1.2} />
        </g>
      );
    case 'coral-branch':
      return (
        <g strokeLinecap="round">
          <path d="M142 182 Q146 164 152 150" fill="none" stroke="#C73E2A" strokeWidth={4.5} />
          <path d="M147 164 Q138 156 134 146" fill="none" stroke="#E2543E" strokeWidth={3.6} />
          <path d="M150 154 Q158 148 160 138" fill="none" stroke="#E2543E" strokeWidth={3.6} />
          <path d="M145 172 Q154 170 160 162" fill="none" stroke="#C73E2A" strokeWidth={3.2} />
          <circle cx={134} cy={144} r={3.4} fill="#FF8A5B" />
          <circle cx={152} cy={148} r={3.8} fill="#FF8A5B" />
          <circle cx={161} cy={136} r={3.2} fill="#FF8A5B" />
          <circle cx={161} cy={160} r={3.2} fill="#FF8A5B" />
          <circle cx={153} cy={136} r={3} fill="#FFB08A" />
        </g>
      );
    case 'cedar-sprig':
      return (
        <g strokeLinecap="round">
          <path d="M141 182 Q149 160 155 136" fill="none" stroke="#2E6B34" strokeWidth={3.6} />
          <path d="M146 168 L136 162 M150 158 L160 152 M153 148 L144 141" stroke="#3E7A3A" strokeWidth={2.6} fill="none" />
          <ellipse cx={156} cy={130} rx={5} ry={8.5} fill="#6B4A2A" stroke="#4A3016" strokeWidth={1.4} transform="rotate(14 156 130)" />
          <path d="M152 126 Q156 122 160 126" fill="none" stroke="#8A6A42" strokeWidth={1.6} />
        </g>
      );
    default:
      return null;
  }
}

/**
 * Original SVG portrait for a character: medallion bust with a unique
 * hair/headwear style, facial hair, garment and signature accessory,
 * over a silhouette motif of the character's environment.
 */
export function CharacterArt({ character, className }: { character: GameCharacter; className?: string }) {
  const uid = useId().replace(/[:]/g, '');
  const p = character.palette;
  const env = getEnvironment(character.envId);
  const female = character.art.hairStyle === 'braid' || character.art.hairStyle === 'scarf' || character.art.hairStyle === 'circlet';
  const clipId = `char-clip-${uid}`;
  const gradId = `char-grad-${uid}`;

  return (
    <svg viewBox="0 0 200 200" className={cn('h-auto w-full', className)} role="img" aria-label={character.name.en}>
      <defs>
        <clipPath id={clipId}>
          <circle cx={100} cy={100} r={96} />
        </clipPath>
        <linearGradient id={gradId} x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor={p.primary} />
          <stop offset="100%" stopColor={character.ui.bg2} />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect width={200} height={200} fill={`url(#${gradId})`} />
        <circle cx={162} cy={38} r={17} fill={env.scene.sun} opacity={0.85} />
        <EnvMotif envId={character.envId} mid={env.scene.mid} near={env.scene.near} />

        {/* hair behind face: hood / scarf drape / braid */}
        {character.art.hairStyle === 'hood' ? (
          <path d="M100 24 C58 24 44 66 50 126 L66 126 C62 84 70 44 100 40 C130 44 138 84 134 126 L150 126 C156 66 142 24 100 24 Z" fill={p.wrap} />
        ) : null}
        {character.art.hairStyle === 'scarf' ? (
          <g>
            <path d="M62 92 C58 44 80 28 100 28 C120 28 142 44 138 92 L150 150 L126 150 L124 96 L76 96 L74 150 L50 150 Z" fill={p.wrap} />
            <circle cx={84} cy={52} r={3} fill={p.primary} opacity={0.85} />
            <circle cx={116} cy={52} r={3} fill={p.primary} opacity={0.85} />
            <circle cx={100} cy={40} r={3} fill={p.primary} opacity={0.85} />
            <circle cx={62} cy={120} r={3} fill={p.primary} opacity={0.7} />
            <circle cx={138} cy={120} r={3} fill={p.primary} opacity={0.7} />
          </g>
        ) : null}
        {character.art.hairStyle === 'braid' ? (
          <g>
            <path d="M130 52 q22 30 16 78 l-16 52 q-3 8 -11 5 q-7 -3 -4 -11 l10 -44 q3 -34 -8 -58 Z" fill={p.hair} />
            <path d="M128 128 l14 -3 M124 146 l14 -3 M120 164 l13 -3" stroke={p.secondary} strokeWidth={3.4} strokeLinecap="round" />
          </g>
        ) : null}

        {/* shoulders / garment */}
        <path d="M28 200 C36 152 62 136 100 136 C138 136 164 152 172 200 Z" fill={p.garment} />
        <path d="M84 138 L100 158 L116 138 L108 136 L100 146 L92 136 Z" fill={p.secondary} opacity={0.9} />
        <path d="M100 158 L100 200" stroke={p.secondary} strokeWidth={2.4} opacity={0.55} />

        {/* neck + face */}
        <rect x={90} y={112} width={20} height={30} rx={7} fill={p.skin} />
        <rect x={90} y={112} width={20} height={12} rx={6} fill="#000" opacity={0.1} />
        <circle cx={66} cy={92} r={7.5} fill={p.skin} />
        <circle cx={134} cy={92} r={7.5} fill={p.skin} />
        <ellipse cx={100} cy={88} rx={35} ry={39} fill={p.skin} />

        {/* facial hair */}
        {character.art.facialHair === 'beard' || character.art.facialHair === 'full' ? (
          <path d="M67 92 C69 122 83 139 100 139 C117 139 131 122 133 92 C125 112 118 118 100 118 C82 118 75 112 67 92 Z" fill={p.hair} />
        ) : null}
        {character.art.facialHair === 'mustache' ? (
          <g fill={p.hair}>
            <ellipse cx={92} cy={110} rx={9} ry={4} transform="rotate(14 92 110)" />
            <ellipse cx={108} cy={110} rx={9} ry={4} transform="rotate(-14 108 110)" />
          </g>
        ) : null}

        {/* features */}
        <path d="M78 78 q9 -6 18 -1 M104 77 q9 -5 18 1" stroke={p.hair} strokeWidth={3} fill="none" strokeLinecap="round" />
        <circle cx={87} cy={89} r={3.4} fill="#241611" />
        <circle cx={113} cy={89} r={3.4} fill="#241611" />
        <circle cx={88.2} cy={87.8} r={1.1} fill="#fff" />
        <circle cx={114.2} cy={87.8} r={1.1} fill="#fff" />
        {female ? (
          <path d="M81 84 l-4 -3 M119 84 l4 -3" stroke="#241611" strokeWidth={2} strokeLinecap="round" />
        ) : null}
        <path d="M100 93 L96.5 105 Q100 108.5 104.5 105" stroke="#B07B4F" strokeWidth={2.2} fill="none" strokeLinecap="round" />
        <path d="M89 109 Q100 115.5 111 109" stroke="#8A4B3A" strokeWidth={2.6} fill="none" strokeLinecap="round" />
        {female ? (
          <g fill="#E86A92" opacity={0.32}>
            <ellipse cx={76} cy={103} rx={6.5} ry={3.6} />
            <ellipse cx={124} cy={103} rx={6.5} ry={3.6} />
          </g>
        ) : null}
        {character.art.glasses ? (
          <g fill="rgba(255,255,255,0.12)" stroke="#2B2118" strokeWidth={2.4}>
            <circle cx={87} cy={89} r={11} />
            <circle cx={113} cy={89} r={11} />
            <path d="M98 89 L102 89 M76 87 L66 83 M124 87 L134 83" fill="none" />
          </g>
        ) : null}

        {/* hair / headwear on top */}
        {character.art.hairStyle === 'short' ? (
          <path d="M65 86 C62 48 80 34 100 34 C122 34 138 50 135 86 C128 62 112 56 98 58 C82 60 70 68 65 86 Z" fill={p.hair} />
        ) : null}
        {character.art.hairStyle === 'braid' ? (
          <g>
            <path d="M64 88 C60 46 80 30 102 31 C124 32 138 50 136 88 C126 62 112 54 98 56 C82 58 70 68 64 88 Z" fill={p.hair} />
            <path d="M70 76 q30 -18 60 0" stroke={p.secondary} strokeWidth={3} fill="none" strokeLinecap="round" />
          </g>
        ) : null}
        {character.art.hairStyle === 'circlet' ? (
          <g>
            <path d="M63 96 C58 44 82 28 100 28 C118 28 142 44 137 96 L132 132 L120 132 L122 92 C110 66 90 66 78 92 L80 132 L68 132 Z" fill={p.hair} />
            <path d="M66 74 Q100 58 134 74 L134 84 Q100 68 66 84 Z" fill={p.secondary} />
            <polygon points={starPoints(100, 68, 8, 3.6)} fill="#FFF6E5" stroke="#8A6A14" strokeWidth={1} />
          </g>
        ) : null}
        {character.art.hairStyle === 'cap' ? (
          <g>
            <path d="M66 80 C66 52 82 40 100 40 C118 40 134 52 134 80 C118 66 82 66 66 80 Z" fill={p.wrap} />
            <path d="M66 80 C82 70 118 70 134 80 L134 86 C116 76 84 76 66 86 Z" fill={p.primary} />
          </g>
        ) : null}
        {character.art.hairStyle === 'turban' ? (
          <g>
            <ellipse cx={100} cy={54} rx={42} ry={19} fill={p.wrap} stroke="#00000022" strokeWidth={1.5} />
            <ellipse cx={100} cy={42} rx={34} ry={16} fill={p.wrap} stroke="#00000022" strokeWidth={1.5} />
            <circle cx={100} cy={34} r={10} fill={p.wrap} stroke="#00000022" strokeWidth={1.5} />
            <path d="M64 62 q36 14 72 0 l-4 10 q-32 12 -64 0 Z" fill={p.primary} opacity={0.92} />
            <rect x={126} y={58} width={13} height={34} rx={6} fill={p.wrap} stroke="#00000022" strokeWidth={1.2} transform="rotate(8 132 75)" />
          </g>
        ) : null}
        {character.art.hairStyle === 'hood' ? (
          <path d="M66 82 C66 50 82 36 100 36 C118 36 134 50 134 82 C124 60 76 60 66 82 Z" fill={p.hair} opacity={0.9} />
        ) : null}

        <Accessory character={character} />
      </g>
      <circle cx={100} cy={100} r={96} fill="none" stroke={p.secondary} strokeWidth={3} opacity={0.9} />
    </svg>
  );
}
