const toneMapCache = new Map();
const MAX_TONE_MAP_CACHE_ENTRIES = 8;

function exposureScale8(value, scale) {
  if (!Number.isFinite(scale) || scale === 1) return value;
  return Math.max(0, Math.min(255, Math.round(value * scale)));
}

function getToneMap16LUT(maxVal, gamma = 2.2, exposureScale = 1) {
  const normalizedMax = Math.max(1, Math.round(maxVal || 1));
  const normalizedGamma = Number.isFinite(gamma) && gamma > 0 ? gamma : 2.2;
  const normalizedExposure = Number.isFinite(exposureScale) && exposureScale > 0 ? exposureScale : 1;
  const key = `${normalizedMax}:${normalizedGamma}:${normalizedExposure}`;
  const cached = toneMapCache.get(key);
  if (cached) {
    toneMapCache.delete(key);
    toneMapCache.set(key, cached);
    return cached;
  }

  const lut = new Uint8ClampedArray(65536);
  if (normalizedGamma === 1) {
    for (let i = 0; i < lut.length; i++) {
      lut[i] = Math.min(1, Math.max(0, (i * normalizedExposure) / normalizedMax)) * 255;
    }
  } else {
    const invGamma = 1 / normalizedGamma;
    for (let i = 0; i < lut.length; i++) {
      const normalized = Math.min(1, Math.max(0, (i * normalizedExposure) / normalizedMax));
      lut[i] = Math.pow(normalized, invGamma) * 255;
    }
  }

  toneMapCache.set(key, lut);
  while (toneMapCache.size > MAX_TONE_MAP_CACHE_ENTRIES) {
    toneMapCache.delete(toneMapCache.keys().next().value);
  }
  return lut;
}

function createCanvasImageData(width, height) {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const imageData = ctx.createImageData(width, height);
  return { canvas, ctx, imageData };
}

function renderRGB8({ rgb, width, height, mode = 'color', exposureScale = 1 }) {
  const { canvas, ctx, imageData } = createCanvasImageData(width, height);
  const applyExposure = Number.isFinite(exposureScale) && exposureScale !== 1;
  const pixels = width * height;
  const grayscale = mode === 'gray';

  for (let i = 0; i < pixels; i++) {
    const src = i * 3;
    const dst = i * 4;

    if (grayscale) {
      const baseGray = rgb[src] * 0.299 + rgb[src + 1] * 0.587 + rgb[src + 2] * 0.114;
      const gray = applyExposure ? exposureScale8(baseGray, exposureScale) : Math.round(baseGray);
      imageData.data[dst] = gray;
      imageData.data[dst + 1] = gray;
      imageData.data[dst + 2] = gray;
    } else {
      imageData.data[dst] = applyExposure ? exposureScale8(rgb[src], exposureScale) : rgb[src];
      imageData.data[dst + 1] = applyExposure ? exposureScale8(rgb[src + 1], exposureScale) : rgb[src + 1];
      imageData.data[dst + 2] = applyExposure ? exposureScale8(rgb[src + 2], exposureScale) : rgb[src + 2];
    }

    imageData.data[dst + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.transferToImageBitmap();
}

function renderMono16({ data, width, height, maxVal = 65535, gamma = 1, exposureScale = 1 }) {
  const { canvas, ctx, imageData } = createCanvasImageData(width, height);
  const toneMap = getToneMap16LUT(maxVal, gamma, exposureScale);
  const pixels = width * height;

  for (let i = 0; i < pixels; i++) {
    const value = toneMap[data[i]];
    const dst = i * 4;
    imageData.data[dst] = value;
    imageData.data[dst + 1] = value;
    imageData.data[dst + 2] = value;
    imageData.data[dst + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.transferToImageBitmap();
}

self.onmessage = ({ data }) => {
  const { id, task, payload } = data || {};
  try {
    let bitmap;
    if (task === 'rgb8Full') {
      bitmap = renderRGB8({ ...payload, mode: 'color' });
    } else if (task === 'grayFromRGB8Full') {
      bitmap = renderRGB8({ ...payload, mode: 'gray' });
    } else if (task === 'mono16Full') {
      bitmap = renderMono16(payload);
    } else {
      throw new Error(`Unsupported render task: ${task}`);
    }
    self.postMessage({ id, bitmap }, [bitmap]);
  } catch (err) {
    self.postMessage({ id, error: err?.message || String(err) });
  }
};
