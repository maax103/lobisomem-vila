import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Moon,
  Search,
  Share2,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { Faction, RoleDeck, RoleId } from '../../domain/api';
import {
  type CatalogScope,
  buildCatalogShareUrl,
} from '../../domain/impl/catalogLink';
import { countDeckCards } from '../../domain/impl/presets';
import { ROLE_LIST, getRoleDefinition } from '../../domain/impl/roles';
import { AnimatedRoleArt } from './AnimatedRoleArt';

interface RoleCatalogViewProps {
  isOpen: boolean;
  standalone?: boolean;
  initialScope?: CatalogScope;
  matchDeck: RoleDeck | null;
  onClose?: () => void;
  onOpenGame?: () => void;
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

const FACTION_CARD_GLOW: Record<Faction, string> = {
  alcateia: 'border-rose-500/35 hover:border-rose-400/70 bg-gradient-to-b from-rose-950/20 to-[#0B0F1A]',
  vila: 'border-emerald-500/30 hover:border-emerald-400/65 bg-gradient-to-b from-emerald-950/15 to-[#0B0F1A]',
  neutro: 'border-amber-500/35 hover:border-amber-400/70 bg-gradient-to-b from-amber-950/20 to-[#0B0F1A]',
};

const WAKE_LABEL = {
  every: 'Acorda toda noite',
  first_only: 'Só na 1ª noite',
  none: 'Passivo à noite',
} as const;

export function RoleCatalogView(props: RoleCatalogViewProps) {
  if (!props.isOpen) return null;
  const deckKey = props.matchDeck ? JSON.stringify(props.matchDeck) : 'none';
  return (
    <RoleCatalogContent
      key={`${props.standalone ? 'standalone' : 'modal'}-${props.initialScope ?? 'all'}-${deckKey}`}
      {...props}
    />
  );
}

function RoleCatalogContent({
  standalone = false,
  initialScope = 'all',
  matchDeck,
  onClose,
  onOpenGame,
}: RoleCatalogViewProps) {
  const hasMatchDeck = useMemo(
    () => Boolean(matchDeck && countDeckCards(matchDeck) > 0),
    [matchDeck],
  );

  const [scope, setScope] = useState<CatalogScope>(() =>
    hasMatchDeck && initialScope === 'match' ? 'match' : 'all',
  );
  const [filter, setFilter] = useState<'all' | Faction>('all');
  const [query, setQuery] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState<RoleId | null>(null);
  const [spotlightNonce, setSpotlightNonce] = useState(0);
  const [detailAutoSpotlight, setDetailAutoSpotlight] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const effectiveScope: CatalogScope = hasMatchDeck ? scope : 'all';

  const scopedRoles = useMemo(() => {
    const base =
      effectiveScope === 'match' && matchDeck
        ? ROLE_LIST.filter((r) => (matchDeck[r.id] ?? 0) > 0)
        : ROLE_LIST;
    return [...base].sort((a, b) => a.wakeOrder - b.wakeOrder);
  }, [effectiveScope, matchDeck]);

  const factionCounts = useMemo(() => {
    return {
      all: scopedRoles.length,
      alcateia: scopedRoles.filter((r) => r.faction === 'alcateia').length,
      vila: scopedRoles.filter((r) => r.faction === 'vila').length,
      neutro: scopedRoles.filter((r) => r.faction === 'neutro').length,
    };
  }, [scopedRoles]);

  const filteredRoles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return scopedRoles.filter((role) => {
      if (filter !== 'all' && role.faction !== filter) return false;
      if (!normalized) return true;
      return (
        role.name.toLowerCase().includes(normalized) ||
        role.shortSummary.toLowerCase().includes(normalized) ||
        role.nightInstruction.toLowerCase().includes(normalized)
      );
    });
  }, [scopedRoles, filter, query]);

  const shareUrl = useMemo(() => {
    const base =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://maax103.github.io/lobisomem-vila/';
    return buildCatalogShareUrl(base, {
      scope: effectiveScope,
      deck: matchDeck,
    });
  }, [effectiveScope, matchDeck]);

  const totalMatchCards = useMemo(
    () => (matchDeck ? countDeckCards(matchDeck) : 0),
    [matchDeck],
  );

  const selectedRole = selectedRoleId ? getRoleDefinition(selectedRoleId) : null;
  const selectedIndex = selectedRole
    ? filteredRoles.findIndex((r) => r.id === selectedRole.id)
    : -1;

  async function copyShareLink() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setShareFeedback('Link copiado! Envie no grupo da roda.');
        return;
      }
    } catch {
      // ignora erro de permissão de clipboard
    }
    setShareFeedback('Copie o link exibido abaixo para enviar aos amigos.');
  }

  async function handleShareLink() {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title:
            effectiveScope === 'match'
              ? 'Lobisomem da Vila — Papéis da Partida'
              : 'Lobisomem da Vila — Catálogo de Papéis',
          text:
            effectiveScope === 'match'
              ? 'Confira os personagens em jogo nesta rodada e suas animações:'
              : 'Veja todas as funções do Lobisomem da Vila:',
          url: shareUrl,
        });
        setShareFeedback('Link compartilhado com a roda!');
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return;
        }
      }
    }
    await copyShareLink();
  }

  function openRoleDetail(roleId: RoleId, withSpotlight = false) {
    setSelectedRoleId(roleId);
    setDetailAutoSpotlight(withSpotlight);
    setSpotlightNonce((n) => n + 1);
  }

  const containerShell = (
    <div
      className={
        standalone
          ? 'min-h-dvh bg-[#080B13] text-slate-100'
          : 'fixed inset-0 z-50 flex flex-col bg-[#080B13]/98 backdrop-blur-md text-slate-100 overflow-hidden'
      }
      role={standalone ? 'main' : 'dialog'}
      aria-modal={standalone ? undefined : true}
      aria-label="Catálogo completo de papéis"
      data-testid="role-catalog-view"
    >
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col min-h-0">
        {/* Cabeçalho */}
        <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-[#0D121F]/95 px-4 pt-4 pb-3.5 backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30">
                <BookOpen className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h1 className="text-base font-black tracking-tight text-white truncate">
                  Catálogo de Papéis
                </h1>
                <p
                  className="text-[11px] text-slate-400 truncate tabular-nums"
                  data-testid="catalog-subtitle"
                >
                  {effectiveScope === 'match' && hasMatchDeck
                    ? `${totalMatchCards} cartas • ${scopedRoles.length} funções nesta partida`
                    : `${ROLE_LIST.length} personagens completos • toque para animar`}
                </p>
              </div>
            </div>

            {standalone ? (
              <button
                type="button"
                onClick={onOpenGame}
                data-testid="catalog-go-to-game-btn"
                className="flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
              >
                Abrir Jogo
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                data-testid="close-catalog-btn"
                className="rounded-full p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
                aria-label="Fechar catálogo de papéis"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Barra de Escopo + Compartilhamento */}
          <div className="mt-3.5 space-y-2.5">
            {hasMatchDeck && (
              <div
                className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-[#080B13] p-1"
                role="tablist"
                aria-label="Escopo do catálogo"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveScope === 'match'}
                  onClick={() => setScope('match')}
                  data-testid="catalog-scope-match"
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition ${
                    effectiveScope === 'match'
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  Nesta Partida ({Object.values(matchDeck ?? {}).filter((n) => (n ?? 0) > 0).length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveScope === 'all'}
                  onClick={() => setScope('all')}
                  data-testid="catalog-scope-all"
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition ${
                    effectiveScope === 'all'
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                  Todos ({ROLE_LIST.length})
                </button>
              </div>
            )}

            <div
              className="rounded-2xl border border-slate-800 bg-[#080B13] p-2.5 space-y-2"
              data-testid="catalog-share-bar"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-[11px] font-semibold text-slate-300 leading-snug">
                  {effectiveScope === 'match'
                    ? 'Link desta partida para os celulares da roda:'
                    : 'Link do catálogo completo para todos aprenderem:'}
                </p>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleShareLink()}
                    data-testid="share-catalog-btn"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                  >
                    <Share2 className="h-3.5 w-3.5 shrink-0" />
                    Compartilhar link
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyShareLink()}
                    data-testid="copy-catalog-link-btn"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-[#111726] px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:border-amber-400/60"
                    aria-label="Copiar link do catálogo"
                  >
                    <Copy className="h-3.5 w-3.5 shrink-0" />
                    Copiar
                  </button>
                </div>
              </div>

              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                data-testid="catalog-share-url-input"
                aria-label="Link compartilhável do catálogo"
                className="w-full rounded-lg border border-slate-800 bg-[#05070D] px-2.5 py-1.5 font-mono text-[11px] text-slate-300 focus:border-amber-400 focus:outline-none"
              />

              {shareFeedback && (
                <p
                  data-testid="catalog-share-feedback"
                  className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  {shareFeedback}
                </p>
              )}
            </div>

            {/* Busca e Filtro por Facção */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar função ou poder..."
                data-testid="catalog-search-input"
                className="w-full rounded-xl border border-slate-700 bg-[#080B13] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  ['all', `Todos (${factionCounts.all})`],
                  ['alcateia', `Alcateia (${factionCounts.alcateia})`],
                  ['vila', `Vila (${factionCounts.vila})`],
                  ['neutro', `Neutros (${factionCounts.neutro})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  data-testid={`catalog-filter-${key}`}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition tabular-nums ${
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
        </header>

        {/* Lista / Grade de Personagens */}
        <div className="flex-1 overflow-y-auto px-4 py-4 pb-10">
          {filteredRoles.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-[#111726] p-8 text-center space-y-2">
              <p className="text-sm font-bold text-white">Nenhuma função encontrada</p>
              <p className="text-xs text-slate-400">
                Limpe a busca ou alterne para "Todos ({ROLE_LIST.length})" para ver o catálogo completo.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredRoles.map((role) => {
                const qty = matchDeck?.[role.id] ?? 0;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => openRoleDetail(role.id, false)}
                    data-testid={`catalog-role-card-${role.id}`}
                    className={`group flex flex-col gap-3 rounded-2xl border p-4 text-left transition ${FACTION_CARD_GLOW[role.faction]}`}
                  >
                    <div className="flex items-start gap-3">
                      <AnimatedRoleArt
                        roleId={role.id}
                        size="sm"
                        autoSpotlight={false}
                        interactive={false}
                        className="shrink-0 mx-0"
                      />

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <h2 className="text-sm font-extrabold text-white leading-tight">
                            {role.emoji} {role.name}
                          </h2>
                          {qty > 0 && (
                            <span
                              data-testid={`catalog-role-qty-${role.id}`}
                              className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 tabular-nums"
                            >
                              {qty}×
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${FACTION_BADGE[role.faction]}`}
                          >
                            {FACTION_LABEL[role.faction]}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-900/90 px-1.5 py-0.5 text-[10px] text-slate-300">
                            {role.wakeNight === 'none' ? (
                              <Sun className="h-2.5 w-2.5 text-amber-300" />
                            ) : (
                              <Moon className="h-2.5 w-2.5 text-indigo-300" />
                            )}
                            {WAKE_LABEL[role.wakeNight]}
                          </span>
                        </div>
                      </div>
                    </div>

                    <p
                      className="text-xs text-slate-200 leading-relaxed"
                      data-testid={`catalog-role-summary-${role.id}`}
                    >
                      {role.shortSummary}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                      <span className="font-mono text-slate-400 tabular-nums">
                        Peso {role.balanceWeight > 0 ? `+${role.balanceWeight}` : role.balanceWeight}
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-amber-300 group-hover:underline">
                        <Sparkles className="h-3 w-3 shrink-0" />
                        Ver animação e detalhes
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal de Detalhe + Animação do Personagem */}
      {selectedRole && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Detalhes de ${selectedRole.name}`}
          data-testid="catalog-role-detail"
        >
          <div className="flex w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl border border-slate-700/80 bg-[#111726] max-h-[90dvh] overflow-hidden pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold ${FACTION_BADGE[selectedRole.faction]}`}
                >
                  {FACTION_LABEL[selectedRole.faction]}
                </span>
                {(matchDeck?.[selectedRole.id] ?? 0) > 0 && (
                  <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 tabular-nums">
                    {matchDeck?.[selectedRole.id]}× na partida
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedRoleId(null)}
                data-testid="close-role-detail-btn"
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Fechar detalhes do personagem"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4 text-center">
              <AnimatedRoleArt
                key={`${selectedRole.id}-${spotlightNonce}`}
                roleId={selectedRole.id}
                size="lg"
                autoSpotlight={detailAutoSpotlight}
              />

              <div>
                <h2 className="text-2xl font-black text-white">
                  {selectedRole.emoji} {selectedRole.name}
                </h2>
                <p className="mt-1 text-xs font-semibold text-slate-400">
                  {WAKE_LABEL[selectedRole.wakeNight]} • Peso{' '}
                  {selectedRole.balanceWeight > 0
                    ? `+${selectedRole.balanceWeight}`
                    : selectedRole.balanceWeight}
                </p>
              </div>

              <button
                type="button"
                onClick={() => openRoleDetail(selectedRole.id, true)}
                data-testid="catalog-play-spotlight-btn"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3.5 py-2 text-xs font-bold text-amber-300 hover:bg-amber-400/20"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                Ver animação em tela cheia
              </button>

              <p className="text-sm text-slate-200 leading-relaxed text-left">
                {selectedRole.shortSummary}
              </p>

              <div className="rounded-2xl border border-slate-800 bg-[#080B13] p-3.5 text-left space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Como age à noite
                </p>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {selectedRole.nightInstruction}
                </p>
              </div>
            </div>

            {filteredRoles.length > 1 && selectedIndex >= 0 && (
              <div className="flex items-center justify-between gap-2 border-t border-slate-800 px-5 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    const prevIdx =
                      (selectedIndex - 1 + filteredRoles.length) % filteredRoles.length;
                    openRoleDetail(filteredRoles[prevIdx]!.id, false);
                  }}
                  data-testid="catalog-prev-role-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#080B13] px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-slate-500"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Anterior
                </button>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {selectedIndex + 1} / {filteredRoles.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (selectedIndex + 1) % filteredRoles.length;
                    openRoleDetail(filteredRoles[nextIdx]!.id, false);
                  }}
                  data-testid="catalog-next-role-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#080B13] px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-slate-500"
                >
                  Próximo
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return containerShell;
}
