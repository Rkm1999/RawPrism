/**
 * Export utilities for 16-bit grayscale images.
 *
 * Supports:
 *   - 16-bit PGM (Portable GrayMap) — simple, no dependencies
 *   - 16-bit TIFF (little-endian, grayscale, no compression)
 *   - JSON metadata sidecar
 *   - Sparse diagnostic image as 16-bit PGM
 */

// ─── PGM Export ───

/**
 * Write a 16-bit grayscale PGM file.
 * Format: P5\n<width> <height>\n65535\n<binary data (big-endian uint16)>
 */
function writePGM(data, width, height) {
  const header = `P5\n${width} ${height}\n65535\n`;
  const headerBytes = new TextEncoder().encode(header);

  // Data must be big-endian for PGM
  const beBuffer = new ArrayBuffer(data.length * 2);
  const beView = new DataView(beBuffer);

  for (let i = 0; i < data.length; i++) {
    beView.setUint16(i * 2, data[i], false);
  }

  const blob = new Blob([headerBytes, beBuffer], { type: 'application/octet-stream' });
  return blob;
}

// ─── TIFF Export ───

/**
 * Write a minimal 16-bit grayscale TIFF (little-endian, no compression).
 *
 * TIFF structure:
 *   Byte order (2) + IFD offset (2) + reserved (2) + entry count (2)
 *   + N IFD entries (12 bytes each)
 *   + next IFD offset (4)
 *   + image data (width * height * 2 bytes)
 */
function writeTIFF(data, width, height) {
  const numEntries = 10;
  const dataOffset = 8 + 2 + 12 * numEntries + 4;
  const dataLen = data.length * 2;
  const buf = new ArrayBuffer(dataOffset + dataLen);
  const view = new DataView(buf);

  // Byte order: little-endian
  view.setUint16(0, 0x4949, true); // "II"
  view.setUint16(2, 42, true);     // TIFF magic

  // IFD offset at byte 4
  const ifdOffset = 8;
  view.setUint32(4, ifdOffset, true);

  view.setUint16(ifdOffset, numEntries, true);

  const entries = [
    // Tag, Type, Count, Value/Offset
    [256, 4, 1, width],       // ImageWidth
    [257, 4, 1, height],      // ImageLength
    [258, 3, 1, 16],          // BitsPerSample
    [259, 3, 1, 1],           // Compression (none)
    [262, 3, 1, 1],           // PhotometricInterpretation (MinIsBlack)
    [273, 4, 1, dataOffset],  // StripOffsets
    [277, 3, 1, 1],           // SamplesPerPixel
    [278, 4, 1, height],      // RowsPerStrip
    [279, 4, 1, dataLen],     // StripByteCounts
    [284, 3, 1, 1],           // PlanarConfiguration (chunky)
  ];

  let offset = ifdOffset + 2;
  for (const entry of entries) {
    const tag = entry[0];
    const type = entry[1];
    const count = entry[2];
    const value = entry[3];

    view.setUint16(offset + 0, tag, true);
    view.setUint16(offset + 2, type, true);
    view.setUint32(offset + 4, count, true);

    // Value or offset in bytes 8-11
    if (type === 3 && count === 1) { // SHORT
      view.setUint16(offset + 8, value, true);
      view.setUint16(offset + 10, 0, true);
    } else {
      view.setUint32(offset + 8, value, true);
    }

    offset += 12;
  }

  // Next IFD offset (0 = no more IFDs)
  view.setUint32(offset, 0, true);

  for (let i = 0; i < data.length; i++) {
    view.setUint16(dataOffset + i * 2, data[i], true);
  }

  return new Blob([buf], { type: 'image/tiff' });
}

// ─── Metadata Export ───

function writeMetadataJSON(meta, channel, options) {
  const color = meta.color_data || {};
  const report = {
    sourceFile: meta._sourceFile || '',
    cameraMake: meta.make || meta.camera_make || '',
    cameraModel: meta.camera || meta.camera_model || '',
    channel: channel,
    cfaPattern: meta.cfaPattern || meta.cfa_pattern || '',
    rawWidth: meta.rawWidth || meta.raw_width || 0,
    rawHeight: meta.rawHeight || meta.raw_height || 0,
    visibleWidth: meta.width || 0,
    visibleHeight: meta.height || 0,
    outputWidth: meta._outputWidth || 0,
    outputHeight: meta._outputHeight || 0,
    blackLevelApplied: options.subtractBlack ?? false,
    blackLevel: meta.black || color.black || 0,
    whiteLevel: meta.maximum || color.maximum || 0,
    exposure: meta.shutter || '',
    iso: meta.iso || meta.iso_speed || '',
    processing: ['open', 'unpack', 'cfa_extract'],
  };

  if (options.subtractBlack) {
    report.processing = ['open', 'unpack', 'cfa_extract', 'black_subtract'];
  } else {
    report.processing = ['open', 'unpack', 'cfa_extract'];
  }

  return new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
}

// ─── Preview Generation ───

/**
 * Convert 16-bit linear data to 8-bit RGBA for canvas display.
 * Applies a simple exposure/gamma curve for visual inspection.
 *
 * @param {Uint16Array} data - 16-bit linear pixel data
 * @param {object} options - { exposure: number, gamma: number }
 * @returns {Uint8ClampedArray} RGBA pixel data
 */
function generatePreview(data, options = {}) {
  const {
    exposure = 1.0,
    gamma = 2.2,
    whiteLevel = 65535,
  } = options;

  const rgba = new Uint8ClampedArray(data.length * 4);

  // Find the actual max for normalization
  let maxVal = 0;
  for (let i = 0; i < data.length; i++) {
    if (data[i] > maxVal) maxVal = data[i];
  }

  const scale = whiteLevel > 0 ? exposure / whiteLevel : exposure / maxVal;

  for (let i = 0; i < data.length; i++) {
    // Linear → exposure → gamma
    let v = data[i] * scale;
    v = Math.pow(Math.min(1, v), 1 / gamma);
    const p = Math.round(v * 255);

    const idx = i * 4;
    rgba[idx]     = p; // R
    rgba[idx + 1] = p; // G
    rgba[idx + 2] = p; // B
    rgba[idx + 3] = 255; // A
  }

  return rgba;
}

// ─── Helpers ───

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Export for module use (if loaded as script)
if (typeof globalThis !== 'undefined') {
  globalThis.CFAExport = {
    writePGM,
    writeTIFF,
    writeMetadataJSON,
    generatePreview,
    downloadBlob,
  };
}
