import { useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import type { Faction } from '../../domain/api';
import { ROLE_LIST } from '../../domain/impl/roles';

interface RoleEncyclopediaModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const FACTION_LABEL: Record<Faction, string> = {
  alcateia: 'Alcateia',
  vila: 'Vila',
  neutro: 'Neutro',
};

const FACTION_BADGE: Record<Faction, string> = {
  alcateia: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  vila: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  neutro: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
};

export function RoleEncyclopediaModal({ isOpen, onClose }: RoleEncyclopediaModalProps) {
  const [filter, setFilter] = useState<'all' | Faction>('all');
  const [query, setQuery] = useState('');

  const filteredRoles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return ROLE_LIST.filter((role) => {
      if (filter !== 'all' && role.faction !== filter) return false;
      if (!normalized) return true;
      return (
        role.name.toLowerCase().includes(normalized) ||
        role.shortSummary.toLowerCase().includes(normalized)
      );
    }).sort((a, b) => a.wakeOrder - b.wakeOrder);
  }, [filter, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Guia completo dos 18 personagens"
    >
      <div className="flex w-full max-w-lg flex-col rounded-t-3xl sm:rounded-2xl border border-slate-700/80 bg-[#111726] max-h-[88dvh] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-slate-700 sm:hidden" />
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-white">Guia dos 18 Personagens</h2>
              <p className="text-xs text-slate-400">Poderes, ordem noturna e peso de equilíbrio</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Fechar guia de personagens"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 border-b border-slate-800 px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar personagem ou poder..."
              className="w-full rounded-xl border border-slate-700 bg-[#080B13] py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                ['all', 'Todos (18)'],
                ['alcateia', 'Alcateia (4)'],
                ['vila', 'Vila (10)'],
                ['neutro', 'Neutros (4)'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  filter === key
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-[#080B13] text-slate-300 hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filteredRoles.map((role) => (
            <div
              key={role.id}
              className="rounded-2xl border border-slate-800 bg-[#080B13] p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-xl">
                    {role.emoji}
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-white">{role.name}</h3>
                    <span
                      className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${FACTION_BADGE[role.faction]}`}
                    >
                      {FACTION_LABEL[role.faction]}
                    </span>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-mono text-slate-300">
                  Peso {role.balanceWeight > 0 ? `+${role.balanceWeight}` : role.balanceWeight}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{role.shortSummary}</p>
              <p className="text-[11px] text-slate-400">
                <span className="font-semibold text-amber-300/90">À noite:</span>{' '}
                {role.nightInstruction}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
