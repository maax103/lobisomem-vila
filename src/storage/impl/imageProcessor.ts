import type { ImageCompressOptions } from '../api/types';

export function readFileAsImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Não foi possível ler a imagem selecionada.'));
        return;
      }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Arquivo de imagem inválido ou corrompido.'));
      img.src = result;
    };
    reader.onerror = () => reject(new Error('Falha ao abrir arquivo de imagem.'));
    reader.readAsDataURL(file);
  });
}

function drawSquareToCanvas(
  source: HTMLImageElement | HTMLVideoElement,
  srcWidth: number,
  srcHeight: number,
  size: number,
  quality: number,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto 2D do canvas indisponível neste navegador.');
  }

  const side = Math.min(srcWidth, srcHeight);
  const sx = Math.max(0, (srcWidth - side) / 2);
  const sy = Math.max(0, (srcHeight - side) / 2);

  ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size);

  const jpegUrl = canvas.toDataURL('image/jpeg', quality);
  if (jpegUrl.startsWith('data:image/jpeg')) {
    return jpegUrl;
  }
  return canvas.toDataURL('image/png');
}

export async function compressImageToSquareDataUrl(
  source: Blob | HTMLImageElement | HTMLVideoElement,
  options: ImageCompressOptions = {},
): Promise<string> {
  const size = options.size ?? 192;
  const quality = options.quality ?? 0.78;

  if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) {
    const w = source.videoWidth || 320;
    const h = source.videoHeight || 320;
    return drawSquareToCanvas(source, w, h, size, quality);
  }

  const img =
    typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement
      ? source
      : await readFileAsImageElement(source as Blob);

  const w = img.naturalWidth || img.width || size;
  const h = img.naturalHeight || img.height || size;
  return drawSquareToCanvas(img, w, h, size, quality);
}
