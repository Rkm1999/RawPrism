import LibRawModule from './libraw.js';

let ready;
let LibRawClass;
let raw;

async function initLibRaw() {
  ready = (async () => {
    const module = await LibRawModule();
    LibRawClass = module.LibRaw;
    raw = new LibRawClass();
  })();
}

initLibRaw();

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
    const { out, transferList } = serializeResult(raw[fn](...args));
    self.postMessage({ out }, transferList);
  } catch (err) {
    self.postMessage({ error: err.message });
  }
};
