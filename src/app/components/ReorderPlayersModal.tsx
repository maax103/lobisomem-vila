import { ArrowUpDown, X } from 'lucide-react';
import type { PlayerState } from '../../domain/api';
import { PlayerAvatarBadge } from './PlayerAvatarBadge';
import { SortablePlayerList } from './SortablePlayerList';

interface ReorderPlayersModalProps {
  isOpen: boolean;
  players: PlayerState[];
  onReorder: (orderedIds: string[]) => void;
  onClose: () => void;
}

export function ReorderPlayersModal({
  isOpen,
  players,
  onReorder,
  onClose,
}: ReorderPlayersModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Ordem da Roda"
      data-testid="reorder-players-modal"
    >
      <div className="flex max-h-[85dvh] w-full max-w-md flex-col gap-4 rounded-3xl border border-slate-700 bg-[#0D121F] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-amber-300">
              <ArrowUpDown className="h-4 w-4 shrink-0" />
              <h2 className="text-base font-extrabold text-white">Ordem da Roda</h2>
            </div>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Arraste <span className="font-mono text-slate-200">⋮⋮</span> para ajustar a ordem dos
              jogadores antes da próxima noite.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ordenação da roda"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#111726] text-slate-300 hover:border-slate-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <SortablePlayerList
          items={players}
          onReorder={onReorder}
          testIdPrefix="modal"
          rowTestIdPrefix="reorder-modal-row"
          containerClassName="flex-1 space-y-2 overflow-y-auto pr-1"
          renderRowContent={(player, index) => (
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="w-5 shrink-0 text-center text-xs font-bold text-amber-300 tabular-nums">
                {index + 1}
              </span>
              <PlayerAvatarBadge avatar={player.avatar} name={player.name} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">
                {player.name}
              </span>
            </div>
          )}
        />

        <button
          type="button"
          onClick={onClose}
          data-testid="close-reorder-modal-btn"
          className="w-full min-h-12 shrink-0 rounded-2xl bg-amber-400 px-4 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
        >
          Concluir Ordem
        </button>
      </div>
    </div>
  );
}
