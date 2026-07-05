import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const context = {
  ArrayBuffer,
  Blob,
  DataView,
  TextDecoder,
  TextEncoder,
  Uint8Array,
  Uint8ClampedArray,
  Uint16Array,
  URL: {
    createObjectURL: () => 'blob:test',
    revokeObjectURL: () => {},
  },
  document: {
    body: {
      appendChild: () => {},
      removeChild: () => {},
    },
    createElement: () => ({
      click: () => {},
    }),
  },
};
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(new URL('../lib/cfa.js', import.meta.url), 'utf8'), context);
vm.runInContext(fs.readFileSync(new URL('../lib/export.js', import.meta.url), 'utf8'), context);

const { CFAExtract, CFAExport } = context;

function extract(raw, cfaPattern, channel, width = 4, height = 4) {
  return CFAExtract.extractChannel(raw, {
    rawWidth: width,
    rawHeight: height,
    width,
    height,
    topMargin: 0,
    leftMargin: 0,
    cfaPattern,
  }, channel, false, 0);
}

const raw4 = new Uint16Array([
  1, 2, 3, 4,
  5, 6, 7, 8,
  9, 10, 11, 12,
  13, 14, 15, 16,
]);

assert.deepEqual(Array.from(extract(raw4, 'RGGB', 'R').data), [1, 3, 9, 11]);
assert.deepEqual(Array.from(extract(raw4, 'RGGB', 'G').data), [4, 6, 12, 14]);
assert.deepEqual(Array.from(extract(raw4, 'RGGB', 'G1').data), [2, 4, 10, 12]);
assert.deepEqual(Array.from(extract(raw4, 'RGGB', 'G2').data), [5, 7, 13, 15]);
assert.deepEqual(Array.from(extract(raw4, 'RGGB', 'B').data), [6, 8, 14, 16]);

assert.deepEqual(Array.from(extract(raw4, 'GRBG', 'G1').data), [1, 3, 9, 11]);
assert.deepEqual(Array.from(extract(raw4, 'GRBG', 'R').data), [2, 4, 10, 12]);
assert.deepEqual(Array.from(extract(raw4, 'GRBG', 'B').data), [5, 7, 13, 15]);
assert.deepEqual(Array.from(extract(raw4, 'GRBG', 'G2').data), [6, 8, 14, 16]);

assert.deepEqual(Array.from(extract(raw4, 'GBRG', 'G1').data), [1, 3, 9, 11]);
assert.deepEqual(Array.from(extract(raw4, 'GBRG', 'B').data), [2, 4, 10, 12]);
assert.deepEqual(Array.from(extract(raw4, 'GBRG', 'R').data), [5, 7, 13, 15]);
assert.deepEqual(Array.from(extract(raw4, 'GBRG', 'G2').data), [6, 8, 14, 16]);

assert.deepEqual(Array.from(extract(raw4, 'BGGR', 'B').data), [1, 3, 9, 11]);
assert.deepEqual(Array.from(extract(raw4, 'BGGR', 'G1').data), [2, 4, 10, 12]);
assert.deepEqual(Array.from(extract(raw4, 'BGGR', 'G2').data), [5, 7, 13, 15]);
assert.deepEqual(Array.from(extract(raw4, 'BGGR', 'R').data), [6, 8, 14, 16]);

const raw3 = new Uint16Array([
  1, 2, 3,
  4, 5, 6,
  7, 8, 9,
]);
const oddB = extract(raw3, 'RGGB', 'B', 3, 3);
assert.equal(oddB.width, 1);
assert.equal(oddB.height, 1);
assert.deepEqual(Array.from(oddB.data), [5]);

const oddG = extract(raw3, 'RGGB', 'G', 3, 3);
assert.equal(oddG.width, 1);
assert.equal(oddG.height, 1);
assert.deepEqual(Array.from(oddG.data), [3]);

const sparse = CFAExtract.extractSparse(raw4, {
  rawWidth: 4,
  rawHeight: 4,
  width: 4,
  height: 4,
  topMargin: 0,
  leftMargin: 0,
  cfaPattern: 'RGGB',
}, 'B', 0);
assert.equal(sparse.data[5], 6);
assert.equal(sparse.data[7], 8);
assert.equal(sparse.data[13], 14);
assert.equal(sparse.data[15], 16);

const pgm = await CFAExport.writePGM(new Uint16Array([0x1234, 0xabcd]), 2, 1).arrayBuffer();
const pgmBytes = new Uint8Array(pgm);
const pgmText = new TextDecoder().decode(pgmBytes);
const headerEnd = pgmText.indexOf('65535\n') + '65535\n'.length;
assert.deepEqual(Array.from(pgmBytes.slice(headerEnd)), [0x12, 0x34, 0xab, 0xcd]);

const tiff = await CFAExport.writeTIFF(new Uint16Array([1, 2, 3, 4]), 2, 2).arrayBuffer();
const tiffView = new DataView(tiff);
assert.equal(tiffView.getUint16(0, true), 0x4949);
assert.equal(tiffView.getUint16(2, true), 42);
assert.equal(tiffView.getUint32(4, true), 8);
assert.equal(tiffView.getUint16(8, true), 10);
const dataOffset = 8 + 2 + 12 * 10 + 4;
assert.equal(tiffView.getUint16(dataOffset, true), 1);
assert.equal(tiffView.getUint16(dataOffset + 6, true), 4);

const metadata = JSON.parse(await CFAExport.writeMetadataJSON({
  _sourceFile: 'sample.ARW',
  camera_make: 'Sony',
  camera_model: 'ILCE-1',
  raw_width: 8672,
  raw_height: 5784,
  width: 8660,
  height: 5784,
  color_data: {
    black: 512,
    maximum: 16383,
  },
}, 'R', { subtractBlack: true }).text());
assert.equal(metadata.cameraMake, 'Sony');
assert.equal(metadata.cameraModel, 'ILCE-1');
assert.equal(metadata.rawWidth, 8672);
assert.equal(metadata.blackLevel, 512);
assert.deepEqual(metadata.processing, ['open', 'unpack', 'cfa_extract', 'black_subtract']);

console.log('All tests passed');
