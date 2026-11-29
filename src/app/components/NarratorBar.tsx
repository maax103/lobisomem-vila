import { RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { NarrationPlaybackState } from '../../narration/api';

interface NarratorBarProps {
  narration: NarrationPlaybackState;
  onRepeat: () => void;
  onToggleMute: () => void;
  onCycleRate: () => void;
}

const BACKEND_LABEL: Record<NarrationPlaybackState['activeBackend'], string> = {
  piper: 'Piper IA Offline',
  webspeech: 'Voz Nativa',
  silent: 'Silencioso',
};

export function NarratorBar({
  narration,
  onRepeat,
  onToggleMute,
  onCycleRate,
}: NarratorBarProps) {
  const displayCaption =
    narration.currentText || narration.lastText || 'Narrador pronto para conduzir a rodada.';

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#111726]/95 px-4 py-3 shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex h-2.5 w-2.5 shrink-0 rounded-full ${
              narration.muted
                ? 'bg-slate-600'
                : narration.isSpeaking
                  ? 'animate-pulse bg-amber-400'
                  : 'bg-emerald-400'
            }`}
          />
          <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            {narration.muted ? 'Mudo' : BACKEND_LABEL[narration.activeBackend]}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onCycleRate}
            className="rounded-lg border border-slate-700 bg-[#080B13] px-2.5 py-1 text-[11px] font-semibold text-slate-300 tabular-nums hover:border-amber-400/60"
            title="Velocidade da fala"
          >
            {narration.rate.toFixed(2).replace(/\.00$/, '')}x
          </button>

          <button
            type="button"
            onClick={onRepeat}
            disabled={!narration.lastText}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-[#080B13] text-slate-200 hover:border-amber-400/60 disabled:opacity-40"
            aria-label="Repetir última fala"
            title="Repetir última fala"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
              narration.muted
                ? 'border-rose-500/50 bg-rose-950/40 text-rose-300'
                : 'border-slate-700 bg-[#080B13] text-slate-200 hover:border-amber-400/60'
            }`}
            aria-label={narration.muted ? 'Ativar som do narrador' : 'Silenciar narrador'}
          >
            {narration.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      <p
        className="mt-2 text-xs text-slate-300 leading-relaxed whitespace-normal break-words"
        data-testid="narrator-caption"
      >
        “{displayCaption}”
      </p>

      {narration.lastError && !narration.muted && narration.activeBackend !== 'silent' && (
        <p
          data-testid="narrator-error-banner"
          role="alert"
          className="mt-2 rounded-xl border border-rose-500/35 bg-rose-950/35 px-2.5 py-1.5 text-[11px] leading-relaxed text-rose-200"
        >
          {narration.lastError}
        </p>
      )}
    </div>
  );
}
