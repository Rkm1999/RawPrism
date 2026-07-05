import LibRawModule from './libraw.js';

let ready;
let LibRawClass;
let raw;

const ALLOWED_FUNCTIONS = new Set([
  'open',
  'metadata',
  'imageData',
  'thumbnailData',
  'rawImageData',
  'cfaPattern',
]);

async function initLibRaw() {
  ready = (async () => {
    const module = await LibRawModule();
    LibRawClass = module.LibRaw;
    resetRawInstance();
  })();
}

initLibRaw();

function resetRawInstance() {
  if (raw && typeof raw.delete === 'function') {
    raw.delete();
  }
  raw = new LibRawClass();
}

function isTypedArray(obj) {
  return ArrayBuffer.isView(obj) && !(obj instanceof DataView);
}

function serializeResult(value) {
  const transferList = [];
  const transferred = new Set();

  const addTransfer = (item) => {
    if (!isTypedArray(item) || !(item.buffer instanceof ArrayBuffer)) return;
    if (transferred.has(item.buffer)) return;
    transferred.add(item.buffer);
    transferList.push(item.buffer);
  };

  if (isTypedArray(value)) {
    addTransfer(value);
    return { out: value, transferList };
  }

  if (!value || typeof value !== 'object') {
    return { out: value, transferList };
  }

  const out = {};
  for (const key of Object.getOwnPropertyNames(value)) {
    out[key] = value[key];
    addTransfer(out[key]);
  }
  return { out, transferList };
}

self.onmessage = async (event) => {
  const { fn, args } = event.data;
  try {
    await ready;
    if (fn === 'open') {
      resetRawInstance();
    }
    if (!ALLOWED_FUNCTIONS.has(fn) || !raw || typeof raw[fn] !== 'function') {
      throw new Error(`Unsupported LibRaw function: ${fn}`);
    }
    const { out, transferList } = serializeResult(raw[fn](...args));
    self.postMessage({ out }, transferList);
  } catch (err) {
    self.postMessage({ error: err.message });
  }
};
