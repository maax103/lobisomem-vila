import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Smile, Trash2, X } from 'lucide-react';
import type { PlayerAvatar } from '../../domain/api';
import type { SavedPhotoEntry } from '../../storage/api';
import { compressImageToSquareDataUrl } from '../../storage/impl/imageProcessor';
import { AVATAR_BG_COLORS, AVATAR_EMOJIS } from '../../storage/impl/localStorageAdapter';
import { PlayerAvatarBadge } from './PlayerAvatarBadge';

interface AvatarPickerModalProps {
  isOpen: boolean;
  playerName: string;
  initialAvatar: PlayerAvatar;
  savedPhotos: SavedPhotoEntry[];
  onSelect: (avatar: PlayerAvatar, saveLabel?: string) => void;
  onSavePhoto: (dataUrl: string, label: string) => void;
  onDeletePhoto: (photoId: string) => void;
  onClose: () => void;
}

type TabKind = 'emoji' | 'camera' | 'saved';

export function AvatarPickerModal({
  isOpen,
  playerName,
  initialAvatar,
  savedPhotos,
  onSelect,
  onSavePhoto,
  onDeletePhoto,
  onClose,
}: AvatarPickerModalProps) {
  const [tab, setTab] = useState<TabKind>('emoji');
  const [selectedBg, setSelectedBg] = useState<string>(initialAvatar.bgColor || AVATAR_BG_COLORS[0]!);
  const [selectedEmoji, setSelectedEmoji] = useState<string>(
    initialAvatar.kind === 'emoji' ? initialAvatar.emoji : '🐺',
  );
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const captureInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    };
  }, []);

  function stopCameraStream() {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  async function startLiveCamera() {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Câmera ao vivo indisponível neste navegador. Use o botão de câmera do aparelho ou galeria abaixo.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      });
    } catch {
      setCameraError('Permissão de câmera recusada ou indisponível. Você pode usar o botão "Câmera do Celular" ou "Galeria".');
    }
  }

  async function handleCaptureFromVideo() {
    if (!videoRef.current) return;
    setProcessingPhoto(true);
    try {
      const dataUrl = await compressImageToSquareDataUrl(videoRef.current, {
        size: 192,
        quality: 0.78,
      });
      onSavePhoto(dataUrl, playerName || 'Foto');
      onSelect({ kind: 'photo', dataUrl, bgColor: selectedBg }, playerName);
      stopCameraStream();
      onClose();
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Erro ao capturar foto.');
    } finally {
      setProcessingPhoto(false);
    }
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setProcessingPhoto(true);
    setCameraError(null);
    try {
      const dataUrl = await compressImageToSquareDataUrl(file, { size: 192, quality: 0.78 });
      onSavePhoto(dataUrl, playerName || 'Foto');
      onSelect({ kind: 'photo', dataUrl, bgColor: selectedBg }, playerName);
      stopCameraStream();
      onClose();
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Não foi possível processar a imagem.');
    } finally {
      setProcessingPhoto(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Escolher avatar de ${playerName}`}
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-700/80 bg-[#111726] px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-5 shadow-2xl max-h-[90dvh] overflow-y-auto">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-700 sm:hidden" />
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatarBadge
              avatar={
                tab === 'emoji'
                  ? { kind: 'emoji', emoji: selectedEmoji, bgColor: selectedBg }
                  : initialAvatar
              }
              name={playerName}
              size="md"
            />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white truncate">Avatar de {playerName}</h2>
              <p className="mt-0.5 text-xs text-slate-400">Escolha emoji, tire foto ou reutilize salva</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            className="shrink-0 rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Fechar modal de avatar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Abas */}
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-800/80 bg-[#080B13] p-1.5 mb-5">
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              setTab('emoji');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold whitespace-nowrap transition ${
              tab === 'emoji' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <Smile className="h-4 w-4 shrink-0" />
            Emoji
          </button>
          <button
            type="button"
            onClick={() => setTab('camera')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold whitespace-nowrap transition ${
              tab === 'camera' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <Camera className="h-4 w-4 shrink-0" />
            Câmera
          </button>
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              setTab('saved');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold whitespace-nowrap tabular-nums transition ${
              tab === 'saved' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <ImagePlus className="h-4 w-4 shrink-0" />
            Salvas ({savedPhotos.length})
          </button>
        </div>

        {tab === 'emoji' && (
          <div className="space-y-5">
            <div>
              <p className="text-xs font-medium text-slate-400 mb-2.5">Cor do fundo</p>
              <div className="flex flex-wrap gap-2.5">
                {AVATAR_BG_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedBg(color)}
                    className={`h-8 w-8 rounded-full border-2 transition ${
                      selectedBg === color ? 'border-amber-400 scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: color }}
                    aria-label={`Cor ${color}`}
                  />
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-400 mb-2.5">Escolha um emoji</p>
              <div className="grid grid-cols-6 gap-2.5 max-h-56 overflow-y-auto pr-1">
                {AVATAR_EMOJIS.map((emoji, idx) => (
                  <button
                    key={`${emoji}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelectedEmoji(emoji);
                      onSelect({ kind: 'emoji', emoji, bgColor: selectedBg });
                      onClose();
                    }}
                    className={`flex h-12 items-center justify-center rounded-xl text-2xl transition ${
                      selectedEmoji === emoji
                        ? 'bg-amber-400/20 ring-2 ring-amber-400'
                        : 'bg-[#080B13] hover:bg-slate-800'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'camera' && (
          <div className="space-y-3">
            {cameraActive ? (
              <div className="space-y-3">
                <div className="relative mx-auto h-52 w-52 overflow-hidden rounded-full border-2 border-amber-400 bg-black">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="h-full w-full object-cover scale-x-[-1]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={stopCameraStream}
                    className="min-h-12 rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm font-semibold text-slate-200"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={processingPhoto}
                    onClick={() => void handleCaptureFromVideo()}
                    className="min-h-12 rounded-xl bg-amber-400 px-3 text-sm font-bold text-slate-950 disabled:opacity-60"
                  >
                    {processingPhoto ? 'Salvando...' : 'Tirar Foto'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => void startLiveCamera()}
                  className="flex w-full min-h-12 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-bold text-slate-950 hover:bg-amber-300"
                >
                  <Camera className="h-4 w-4" />
                  Abrir câmera ao vivo
                </button>

                <button
                  type="button"
                  disabled={processingPhoto}
                  onClick={() => captureInputRef.current?.click()}
                  className="flex w-full min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#080B13] px-4 text-sm font-semibold text-slate-100 hover:bg-slate-800"
                >
                  <Camera className="h-4 w-4 text-amber-400" />
                  Tirar foto (câmera nativa do celular)
                </button>

                <button
                  type="button"
                  disabled={processingPhoto}
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex w-full min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#080B13] px-4 text-sm font-semibold text-slate-100 hover:bg-slate-800"
                >
                  <ImagePlus className="h-4 w-4 text-sky-400" />
                  Escolher foto da galeria
                </button>

                <input
                  ref={captureInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  className="hidden"
                  data-testid="avatar-capture-input"
                  onChange={(e) => {
                    void handleFileSelected(e.target.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  data-testid="avatar-file-input"
                  onChange={(e) => {
                    void handleFileSelected(e.target.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
              </div>
            )}

            {cameraError && (
              <p className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
                {cameraError}
              </p>
            )}
            <p className="text-[11px] text-slate-400 text-center">
              As fotos são recortadas e salvas localmente apenas neste aparelho para reutilizar em próximos jogos.
            </p>
          </div>
        )}

        {tab === 'saved' && (
          <div>
            {savedPhotos.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-700 bg-[#080B13] p-6 text-center">
                <p className="text-sm font-medium text-slate-300">Nenhuma foto salva ainda</p>
                <p className="mt-1 text-xs text-slate-400">
                  Quando alguém tirar ou enviar uma foto na aba ao lado, ela fica guardada aqui para futuras partidas.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1">
                {savedPhotos.map((entry) => (
                  <div
                    key={entry.id}
                    className="group relative flex flex-col items-center rounded-xl border border-slate-700/70 bg-[#080B13] p-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelect({ kind: 'photo', dataUrl: entry.dataUrl, bgColor: selectedBg });
                        onClose();
                      }}
                      className="flex flex-col items-center gap-1.5 w-full"
                    >
                      <img
                        src={entry.dataUrl}
                        alt={entry.label}
                        className="h-16 w-16 rounded-full object-cover ring-1 ring-white/20"
                      />
                      <span className="w-full truncate text-center text-[11px] text-slate-300">
                        {entry.label}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePhoto(entry.id)}
                      className="absolute top-1 right-1 rounded-full bg-black/70 p-1 text-slate-300 hover:text-rose-400"
                      aria-label={`Apagar foto ${entry.label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
