const TRANSFERABLE_TYPES = [
  ArrayBuffer,
  Uint8Array,
  Int8Array,
  Uint16Array,
  Int16Array,
  Uint32Array,
  Int32Array,
  Float32Array,
  Float64Array,
];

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

    const transferList = args
      .map((arg) => {
        if (TRANSFERABLE_TYPES.some((Type) => arg instanceof Type)) {
          return arg instanceof ArrayBuffer ? arg : arg.buffer;
        }
        return null;
      })
      .filter(Boolean);

    this.worker.postMessage({ fn, args }, transferList);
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
    return this.runFn('demosaicImageData');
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
