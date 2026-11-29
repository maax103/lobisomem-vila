import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw } from 'lucide-react';
import type { RoleId } from '../../domain/api';
import { getRoleDefinition } from '../../domain/impl/roles';
import { ROLE_ART_DATA } from '../assets/roleArtData';

type RoleArtEntry = (typeof ROLE_ART_DATA)[RoleId];

interface AnimatedRoleArtProps {
  roleId: RoleId;
  size?: 'sm' | 'md' | 'lg';
  autoSpotlight?: boolean;
  interactive?: boolean;
  className?: string;
}

type SpotlightPhase = 'spotlight' | 'docking' | 'docked';

interface DocumentDockGeometry {
  docLeft: number;
  docTop: number;
  stageWidth: number;
  stageHeight: number;
  fromDx: number;
  fromDy: number;
  toScale: number;
  animating: boolean;
  docHeight: number;
}

const SPOTLIGHT_HOLD_MS = 1450;
const DOCK_DURATION_MS = 680;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const FACTION_BADGE_LABEL = {
  alcateia: 'Alcateia',
  vila: 'Aldeia',
  neutro: 'Papel Neutro',
} as const;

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
    case 'vidente_aura':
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

function renderRoleArtworkLayer(params: {
  roleId: RoleId;
  art: RoleArtEntry;
  accentColor: string;
  auraStyle: CSSProperties;
  replayKey: number;
  withVectorTestId: boolean;
}) {
  const { roleId, art, accentColor, auraStyle, replayKey, withVectorTestId } = params;
  return (
    <>
      <span
        aria-hidden="true"
        className="role-aura-burst pointer-events-none absolute inset-2 rounded-full"
        style={auraStyle}
      />

      <div
        key={replayKey}
        className={`relative flex h-full w-full items-center justify-center role-anim-${roleId}`}
      >
        {renderRoleAccentLayer(roleId, accentColor)}

        <svg
          viewBox={art.viewBox}
          data-testid={withVectorTestId ? 'role-vector-svg' : undefined}
          className="relative z-10 h-full w-full overflow-visible"
          style={{ filter: `drop-shadow(0 0 10px ${accentColor}55)` }}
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
                stroke={accentColor}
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
    </>
  );
}

export function AnimatedRoleArt({
  roleId,
  size = 'lg',
  autoSpotlight = true,
  interactive = true,
  className = '',
}: AnimatedRoleArtProps) {
  const reducedMotion = prefersReducedMotion();
  const [replayKey, setReplayKey] = useState(0);
  const [phase, setPhase] = useState<SpotlightPhase>(() =>
    !autoSpotlight || reducedMotion ? 'docked' : 'spotlight',
  );
  const [settledFromSpotlight, setSettledFromSpotlight] = useState(false);
  const [dockGeometry, setDockGeometry] = useState<DocumentDockGeometry | null>(null);

  const slotRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const role = getRoleDefinition(roleId);
  const art = ROLE_ART_DATA[roleId];

  const boxSize = size === 'sm' ? 'h-16 w-16' : size === 'md' ? 'h-28 w-28' : 'h-40 w-40';
  const auraStyle: CSSProperties = {
    background: `radial-gradient(circle, ${role.accentColor}44 0%, ${role.accentColor}12 48%, transparent 74%)`,
  };
  const fullscreenAuraStyle: CSSProperties = {
    background: `radial-gradient(circle at 50% 44%, ${role.accentColor}38 0%, ${role.accentColor}10 42%, transparent 74%)`,
  };

  const startDocking = useCallback(() => {
    if (phase !== 'spotlight') return;

    const slotRect = slotRef.current?.getBoundingClientRect();
    const stageRect = stageRef.current?.getBoundingClientRect();

    if (slotRect && stageRect && slotRect.width > 0 && stageRect.width > 0) {
      const scrollX = window.scrollX || document.documentElement.scrollLeft || 0;
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const slotCenterX = slotRect.left + scrollX + slotRect.width / 2;
      const slotCenterY = slotRect.top + scrollY + slotRect.height / 2;
      const stageCenterX = stageRect.left + scrollX + stageRect.width / 2;
      const stageCenterY = stageRect.top + scrollY + stageRect.height / 2;
      const docHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight,
        window.innerHeight,
      );

      setDockGeometry({
        docLeft: slotCenterX - stageRect.width / 2,
        docTop: slotCenterY - stageRect.height / 2,
        stageWidth: stageRect.width,
        stageHeight: stageRect.height,
        fromDx: stageCenterX - slotCenterX,
        fromDy: stageCenterY - slotCenterY,
        toScale: slotRect.width / stageRect.width,
        animating: false,
        docHeight,
      });
    } else {
      setDockGeometry({
        docLeft: 0,
        docTop: 0,
        stageWidth: 280,
        stageHeight: 280,
        fromDx: 0,
        fromDy: 0,
        toScale: 0.5,
        animating: true,
        docHeight: 800,
      });
    }
    setPhase('docking');
  }, [phase]);

  useEffect(() => {
    if (phase !== 'spotlight') return;
    const holdTimer = window.setTimeout(startDocking, SPOTLIGHT_HOLD_MS);
    return () => window.clearTimeout(holdTimer);
  }, [phase, replayKey, startDocking]);

  useEffect(() => {
    if (phase !== 'docking' || !dockGeometry || dockGeometry.animating) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setDockGeometry((prev) => (prev ? { ...prev, animating: true } : prev));
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [phase, dockGeometry]);

  useEffect(() => {
    if (phase !== 'docking') return;
    const dockTimer = window.setTimeout(() => {
      setPhase('docked');
      setSettledFromSpotlight(true);
      setDockGeometry(null);
    }, DOCK_DURATION_MS + 50);
    return () => window.clearTimeout(dockTimer);
  }, [phase]);

  function handleReplay() {
    setReplayKey((k) => k + 1);
    if (!prefersReducedMotion()) {
      setSettledFromSpotlight(false);
      setDockGeometry(null);
      setPhase('spotlight');
    }
  }

  const spotlightStageStyle: CSSProperties = {
    width: 'min(84vw, 50dvh, 340px)',
    height: 'min(84vw, 50dvh, 340px)',
    padding: '6.25%',
    borderRadius: '36px',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    backgroundColor: 'rgba(7, 11, 20, 0.25)',
  };

  const dockingArtStyle: CSSProperties | undefined = dockGeometry
    ? {
        position: 'absolute',
        left: `${dockGeometry.docLeft}px`,
        top: `${dockGeometry.docTop}px`,
        width: `${dockGeometry.stageWidth}px`,
        height: `${dockGeometry.stageHeight}px`,
        padding: '6.25%',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        borderRadius: dockGeometry.animating
          ? `${Math.round(24 / Math.max(0.25, dockGeometry.toScale))}px`
          : '36px',
        backgroundColor: dockGeometry.animating ? 'rgba(7, 11, 20, 0.85)' : 'rgba(7, 11, 20, 0.25)',
        transformOrigin: 'center center',
        transform: dockGeometry.animating
          ? `translate3d(0px, 0px, 0) scale(${dockGeometry.toScale})`
          : `translate3d(${dockGeometry.fromDx}px, ${dockGeometry.fromDy}px, 0) scale(1)`,
        transition: dockGeometry.animating
          ? 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1), background-color 520ms ease-out, border-radius 680ms cubic-bezier(0.22, 1, 0.36, 1)'
          : 'none',
        willChange: 'transform',
      }
    : undefined;

  const containerClass = `group relative mx-auto flex items-center justify-center rounded-3xl border border-white/10 bg-[#070B14]/85 ${
    size === 'sm' ? 'p-1.5 rounded-2xl' : 'p-2.5'
  } shadow-inner ${boxSize} ${phase !== 'docked' ? 'opacity-0' : 'opacity-100'} ${
    settledFromSpotlight && phase === 'docked' ? 'role-art-settled' : ''
  } ${interactive ? 'focus:outline-none focus:ring-2 focus:ring-amber-400' : ''} ${className}`;

  const artContent = (
    <>
      {renderRoleArtworkLayer({
        roleId,
        art,
        accentColor: role.accentColor,
        auraStyle,
        replayKey,
        withVectorTestId: true,
      })}

      {interactive && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/50 text-slate-300 opacity-75 transition group-hover:opacity-100"
        >
          <RotateCcw className="h-3 w-3" />
        </span>
      )}
    </>
  );

  return (
    <>
      {interactive ? (
        <button
          ref={(el) => {
            slotRef.current = el;
          }}
          type="button"
          onClick={handleReplay}
          data-testid="role-animated-art"
          data-role-art={roleId}
          aria-label={`Reproduzir animação de ${role.name}`}
          title="Toque para rever animação"
          className={containerClass}
        >
          {artContent}
        </button>
      ) : (
        <div
          ref={(el) => {
            slotRef.current = el;
          }}
          data-testid="role-animated-art"
          data-role-art={roleId}
          className={containerClass}
        >
          {artContent}
        </div>
      )}

      {typeof document !== 'undefined' &&
        phase === 'spotlight' &&
        createPortal(
          <div
            data-testid="role-spotlight-overlay"
            data-spotlight-phase="spotlight"
            onClick={startDocking}
            className="fixed inset-0 z-50 flex cursor-pointer touch-none flex-col items-center justify-center overflow-hidden px-6"
          >
            <div
              aria-hidden="true"
              className="role-spotlight-backdrop absolute inset-0 backdrop-blur-md"
              style={{ backgroundColor: 'rgba(5, 8, 16, 0.94)' }}
            >
              <div className="absolute inset-0" style={fullscreenAuraStyle} />
            </div>

            <div
              ref={stageRef}
              data-testid="role-spotlight-art"
              className="relative z-10 flex items-center justify-center shadow-2xl"
              style={spotlightStageStyle}
            >
              <div className="role-spotlight-stage relative flex h-full w-full items-center justify-center">
                {renderRoleArtworkLayer({
                  roleId,
                  art,
                  accentColor: role.accentColor,
                  auraStyle,
                  replayKey,
                  withVectorTestId: false,
                })}
              </div>
            </div>

            <div className="role-spotlight-meta relative z-10 mt-6 text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300/90">
                {FACTION_BADGE_LABEL[role.faction]}
              </p>
              <h2 className="mt-1 text-3xl font-black tracking-tight text-white">
                {role.name}
              </h2>
              <p className="mt-2 text-xs text-slate-400">Toque para continuar</p>
            </div>
          </div>,
          document.body,
        )}

      {typeof document !== 'undefined' &&
        phase === 'docking' &&
        dockGeometry &&
        createPortal(
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-40 backdrop-blur-md"
              style={{
                backgroundColor: 'rgba(5, 8, 16, 0.94)',
                opacity: dockGeometry.animating ? 0 : 1,
                transition: 'opacity 560ms cubic-bezier(0.4, 0, 0.2, 1)',
              }}
            >
              <div className="absolute inset-0" style={fullscreenAuraStyle} />
            </div>

            <div
              data-testid="role-spotlight-overlay"
              data-spotlight-phase="docking"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: `${dockGeometry.docHeight}px`,
                zIndex: 50,
                overflow: 'hidden',
                pointerEvents: 'none',
              }}
            >
              <div
                ref={stageRef}
                data-testid="role-spotlight-art"
                className="role-art-settled flex items-center justify-center shadow-2xl"
                style={dockingArtStyle}
              >
                {renderRoleArtworkLayer({
                  roleId,
                  art,
                  accentColor: role.accentColor,
                  auraStyle,
                  replayKey,
                  withVectorTestId: false,
                })}
              </div>
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
