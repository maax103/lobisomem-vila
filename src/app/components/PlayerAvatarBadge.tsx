import type { PlayerAvatar } from '../../domain/api';

interface PlayerAvatarBadgeProps {
  avatar: PlayerAvatar;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  alive?: boolean;
  selected?: boolean;
  badgeText?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarBadgeProps['size']>, string> = {
  xs: 'h-7 w-7 text-sm',
  sm: 'h-9 w-9 text-base',
  md: 'h-12 w-12 text-xl',
  lg: 'h-16 w-16 text-3xl',
  xl: 'h-24 w-24 text-5xl',
};

export function PlayerAvatarBadge({
  avatar,
  name,
  size = 'md',
  alive = true,
  selected = false,
  badgeText,
}: PlayerAvatarBadgeProps) {
  const sizeClass = SIZE_CLASSES[size];
  const ringClass = selected
    ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#080B13]'
    : 'ring-1 ring-white/15';

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center">
      <div
        className={`${sizeClass} ${ringClass} overflow-hidden rounded-full flex items-center justify-center select-none transition ${
          alive ? '' : 'grayscale opacity-55'
        }`}
        style={{ backgroundColor: avatar.bgColor || '#1E293B' }}
        aria-label={`Avatar de ${name}`}
      >
        {avatar.kind === 'photo' ? (
          <img
            src={avatar.dataUrl}
            alt={name}
            className="h-full w-full object-cover"
            draggable={false}
          />
        ) : (
          <span role="img" aria-hidden="true">
            {avatar.emoji}
          </span>
        )}
      </div>

      {!alive && (
        <span
          className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-950 text-[10px] ring-1 ring-rose-500/60"
          title="Eliminado"
        >
          💀
        </span>
      )}

      {alive && badgeText && (
        <span className="absolute -top-1 -right-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold leading-none text-slate-950 shadow">
          {badgeText}
        </span>
      )}
    </div>
  );
}
