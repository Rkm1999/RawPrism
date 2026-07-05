export default class LibRaw {
  constructor() {
    this.worker = new Worker(new URL('./rawWorker.js?rev=7', import.meta.url), { type: 'module' });
    this.waitForWorker = null;
    this.terminated = false;

    this.worker.onmessage = ({ data }) => {
      if (!this.waitForWorker) return;
      const { resolve, reject } = this.waitForWorker;
      this.waitForWorker = null;

      if (data?.error) {
        reject(new Error(data.error));
      } else {
        resolve(data?.out);
      }
    };

    this.worker.onerror = (event) => {
      if (!this.waitForWorker) return;
      const { reject } = this.waitForWorker;
      this.waitForWorker = null;
      reject(new Error(event.message || 'LibRaw worker failed'));
    };
  }

  async runFn(fn, ...args) {
    if (this.terminated) {
      throw new Error('LibRaw worker has been terminated');
    }
    if (this.waitForWorker) {
      throw new Error('LibRaw worker is already processing a request');
    }

    const result = new Promise((resolve, reject) => {
      this.waitForWorker = { resolve, reject };
    });

    this.worker.postMessage({ fn, args });
    return result;
  }

  terminate(reason = 'LibRaw worker was terminated') {
    if (this.terminated) return;
    this.terminated = true;
    if (this.waitForWorker) {
      const { reject } = this.waitForWorker;
      this.waitForWorker = null;
      reject(new Error(reason));
    }
    this.worker.terminate();
  }

  async open(buffer, settings) {
    return this.runFn('open', buffer, settings);
  }

  async metadata(fullOutput) {
    const meta = await this.runFn('metadata', Boolean(fullOutput));
    if (meta?.hasOwnProperty('thumb_format')) {
      meta.thumb_format = ['unknown', 'jpeg', 'bitmap', 'bitmap16', 'layer', 'rollei', 'h265'][meta.thumb_format] || 'unknown';
    }
    if (meta?.hasOwnProperty('desc')) {
      meta.desc = String(meta.desc).trim();
    }
    if (meta?.hasOwnProperty('timestamp')) {
      meta.timestamp = new Date(meta.timestamp);
    }
    return meta;
  }

  async imageData() {
    return this.runFn('imageData');
  }

  async demosaicImageData() {
    const image = await this.imageData();
    if (!image?.data || !image.width || !image.height || image.colors < 3) {
      return undefined;
    }

    const totalPixels = image.width * image.height;
    const output = new Uint8Array(totalPixels * 3);
    const colors = image.colors;
    const data = image.data;

    if (image.bits === 16) {
      const source = data instanceof Uint16Array
        ? data
        : new Uint16Array(data.buffer, data.byteOffset, Math.floor(data.byteLength / 2));
      let maxValue = 0;
      for (let i = 0; i < totalPixels; i++) {
        const offset = i * colors;
        if (source[offset] > maxValue) maxValue = source[offset];
        if (source[offset + 1] > maxValue) maxValue = source[offset + 1];
        if (source[offset + 2] > maxValue) maxValue = source[offset + 2];
      }
      const scale = maxValue > 255 ? 255 / maxValue : 1;
      for (let i = 0; i < totalPixels; i++) {
        const src = i * colors;
        const dst = i * 3;
        output[dst] = Math.min(255, Math.round(source[src] * scale));
        output[dst + 1] = Math.min(255, Math.round(source[src + 1] * scale));
        output[dst + 2] = Math.min(255, Math.round(source[src + 2] * scale));
      }
      return output;
    }

    for (let i = 0; i < totalPixels; i++) {
      const src = i * colors;
      const dst = i * 3;
      output[dst] = data[src];
      output[dst + 1] = data[src + 1];
      output[dst + 2] = data[src + 2];
    }
    return output;
  }

  async thumbnailData() {
    return this.runFn('thumbnailData');
  }

  async rawImageData() {
    return this.runFn('rawImageData');
  }

  async cfaPattern() {
    return this.runFn('cfaPattern');
  }
}
