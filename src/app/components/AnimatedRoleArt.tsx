import { useState, type CSSProperties } from 'react';
import { RotateCcw } from 'lucide-react';
import type { RoleId } from '../../domain/api';
import { getRoleDefinition } from '../../domain/impl/roles';
import { ROLE_ART_DATA } from '../assets/roleArtData';

interface AnimatedRoleArtProps {
  roleId: RoleId;
  size?: 'md' | 'lg';
  className?: string;
}

function renderRoleAccentLayer(roleId: RoleId, accentColor: string) {
  switch (roleId) {
    case 'lobisomem_alfa':
      return (
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <circle
            cx="100"
            cy="100"
            r="72"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.5"
            className="role-ring-ripple"
          />
          <circle
            cx="100"
            cy="100"
            r="58"
            fill="none"
            stroke={accentColor}
            strokeWidth="1"
            strokeDasharray="10 8"
            className="role-ring-spin opacity-50"
          />
        </svg>
      );
    case 'lobisomem':
    case 'lobisomem_solitario':
      return (
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <circle
            cx="100"
            cy="100"
            r="76"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.2"
            strokeDasharray="36 22 10 22"
            className="role-ring-spin opacity-55"
          />
          <path
            d="M152 38 A24 24 0 1 1 130 62 A18 18 0 1 0 152 38 Z"
            fill={accentColor}
            className="role-spark-twinkle opacity-75"
          />
        </svg>
      );
    case 'vidente':
    case 'vidente_aprendiz':
      return (
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <circle
            cx="100"
            cy="100"
            r="78"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.2"
            strokeDasharray="6 6"
            className="role-ring-spin opacity-60"
          />
          <polygon
            points="158,34 161,43 170,46 161,49 158,58 155,49 146,46 155,43"
            fill={accentColor}
            className="role-spark-twinkle"
          />
          <polygon
            points="38,142 40,148 46,150 40,152 38,158 36,152 30,150 36,148"
            fill={accentColor}
            className="role-spark-twinkle"
          />
        </svg>
      );
    case 'bruxa':
      return (
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <circle cx="42" cy="148" r="3.5" fill={accentColor} className="role-bubble-rise" />
          <circle
            cx="154"
            cy="132"
            r="4.5"
            fill={accentColor}
            className="role-bubble-rise"
            style={{ animationDelay: '0.7s' }}
          />
          <circle
            cx="138"
            cy="158"
            r="2.5"
            fill={accentColor}
            className="role-bubble-rise"
            style={{ animationDelay: '1.3s' }}
          />
        </svg>
      );
    case 'cacador':
      return (
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <g className="role-reticle-lock" stroke={accentColor} strokeWidth="1.5" fill="none">
            <circle cx="100" cy="100" r="78" strokeDasharray="18 140" />
            <circle cx="100" cy="100" r="78" strokeDasharray="18 140" transform="rotate(180 100 100)" />
            <line x1="16" y1="100" x2="28" y2="100" />
            <line x1="172" y1="100" x2="184" y2="100" />
            <line x1="100" y1="16" x2="100" y2="28" />
            <line x1="100" y1="172" x2="100" y2="184" />
          </g>
        </svg>
      );
    case 'lider_culto':
      return (
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <circle
            cx="100"
            cy="100"
            r="68"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.4"
            className="role-ring-ripple"
          />
          <circle
            cx="100"
            cy="100"
            r="68"
            fill="none"
            stroke={accentColor}
            strokeWidth="1"
            className="role-ring-ripple"
            style={{ animationDelay: '1.2s' }}
          />
        </svg>
      );
    case 'amaldicoado':
      return (
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <path
            d="M100 22 A78 78 0 0 1 178 100"
            fill="none"
            stroke="#EF4444"
            strokeWidth="2"
            strokeLinecap="round"
            className="role-duality-spin opacity-75"
          />
          <path
            d="M100 178 A78 78 0 0 1 22 100"
            fill="none"
            stroke={accentColor}
            strokeWidth="2"
            strokeLinecap="round"
            className="role-duality-spin opacity-75"
          />
        </svg>
      );
    case 'guardiao':
    case 'macom':
    case 'prefeito':
    case 'anciao':
      return (
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <polygon
            points="100,18 178,100 100,182 22,100"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.2"
            className="role-reticle-lock opacity-45"
          />
        </svg>
      );
    case 'cupido':
    case 'bobo_da_corte':
      return (
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <polygon
            points="44,36 47,43 54,46 47,49 44,56 41,49 34,46 41,43"
            fill={accentColor}
            className="role-spark-twinkle"
          />
          <polygon
            points="158,144 161,150 167,153 161,156 158,162 155,156 149,153 155,150"
            fill={accentColor}
            className="role-spark-twinkle"
            style={{ animationDelay: '0.8s' }}
          />
        </svg>
      );
    case 'lacaio':
    case 'aldeao':
    case 'menininha':
    default:
      return (
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <circle
            cx="100"
            cy="100"
            r="74"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.2"
            strokeDasharray="16 14"
            className="role-flame-flicker opacity-45"
          />
        </svg>
      );
  }
}

export function AnimatedRoleArt({ roleId, size = 'lg', className = '' }: AnimatedRoleArtProps) {
  const [replayKey, setReplayKey] = useState(0);
  const role = getRoleDefinition(roleId);
  const art = ROLE_ART_DATA[roleId];

  const boxSize = size === 'lg' ? 'h-40 w-40' : 'h-28 w-28';
  const auraStyle: CSSProperties = {
    background: `radial-gradient(circle, ${role.accentColor}44 0%, ${role.accentColor}12 48%, transparent 74%)`,
  };

  return (
    <button
      type="button"
      onClick={() => setReplayKey((k) => k + 1)}
      data-testid="role-animated-art"
      data-role-art={roleId}
      aria-label={`Reproduzir animação de ${role.name}`}
      title="Toque para rever animação"
      className={`group relative mx-auto flex items-center justify-center rounded-3xl border border-white/10 bg-[#070B14]/85 p-2.5 shadow-inner focus:outline-none focus:ring-2 focus:ring-amber-400 ${boxSize} ${className}`}
    >
      <span
        aria-hidden="true"
        className="role-aura-burst pointer-events-none absolute inset-2 rounded-full"
        style={auraStyle}
      />

      <div
        key={replayKey}
        className={`relative flex h-full w-full items-center justify-center role-anim-${roleId}`}
      >
        {renderRoleAccentLayer(roleId, role.accentColor)}

        <svg
          viewBox={art.viewBox}
          data-testid="role-vector-svg"
          className="relative z-10 h-full w-full overflow-visible"
          style={{ filter: `drop-shadow(0 0 10px ${role.accentColor}55)` }}
          role="img"
          aria-hidden="true"
        >
          <g className="role-art-stroke">
            {art.paths.map((d, idx) => (
              <path
                key={`stroke-${idx}`}
                d={d}
                pathLength={100}
                fill="none"
                stroke={role.accentColor}
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </g>
          <g className="role-art-fill">
            {art.paths.map((d, idx) => (
              <path key={`fill-${idx}`} d={d} fill="#F8FAFC" fillRule="evenodd" />
            ))}
          </g>
        </svg>
      </div>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/50 text-slate-300 opacity-75 transition group-hover:opacity-100"
      >
        <RotateCcw className="h-3 w-3" />
      </span>
    </button>
  );
}
