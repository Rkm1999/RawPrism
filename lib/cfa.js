/**
 * CFA channel extraction logic.
 *
 * Extracts physical CFA pixels from a Bayer mosaic buffer.
 * Works on the one-component raw_image after LibRaw unpack().
 *
 * Bayer 2×2 phase mapping (for filters bitfield pattern):
 *   RGGB: phase0=R at (even,even), phase1=G at (odd,even),
 *         phase2=G at (even,odd), phase3=B at (odd,odd)
 *   Other patterns are rotated/shifted variants.
 */

/**
 * Map a channel name to a Bayer phase index.
 * Returns { phaseX, phaseY } — the starting offset within the 2×2 Bayer grid.
 */
function getBayerPhase(channel, cfaPattern) {
  // cfaPattern is like 'RGGB', 'BGGR', etc.
  // The phase mapping depends on the pattern.

  const phaseMap = {
    // For each pattern, define the (x, y) phase for each channel
    RGGB: {
      R:  { x: 0, y: 0 },  // top-left
      G1: { x: 1, y: 0 },  // top-right
      G2: { x: 0, y: 1 },  // bottom-left
      B:  { x: 1, y: 1 },  // bottom-right
    },
    GRBG: {
      G1: { x: 0, y: 0 },
      R:  { x: 1, y: 0 },
      B:  { x: 0, y: 1 },
      G2: { x: 1, y: 1 },
    },
    GBRG: {
      G1: { x: 0, y: 0 },
      B:  { x: 1, y: 0 },
      R:  { x: 0, y: 1 },
      G2: { x: 1, y: 1 },
    },
    BGGR: {
      B:  { x: 0, y: 0 },
      G1: { x: 1, y: 0 },
      G2: { x: 0, y: 1 },
      R:  { x: 1, y: 1 },
    },
  };

  // Normalize channel names
  const key = channel.toUpperCase();
  const pattern = cfaPattern || 'RGGB';
  const map = phaseMap[pattern];

  if (!map) {
    throw new Error(`Unsupported CFA pattern: ${pattern}`);
  }

  const phase = map[key];
  if (!phase) {
    throw new Error(`Channel "${channel}" not found in pattern "${pattern}"`);
  }

  return phase;
}

/**
 * Extract a single CFA channel from the raw mosaic.
 *
 * @param {Uint16Array} rawImage - Full raw mosaic (includes margins)
 * @param {object} meta - Metadata from LibRaw (sizes, margins, CFA)
 * @param {string} channel - 'R', 'G1', 'G2', or 'B'
 * @param {boolean} subtractBlack - Whether to subtract black level
 * @param {number} blackLevel - Global black level value
 * @returns {object} { data: Uint16Array, width: number, height: number }
 */
function extractChannel(rawImage, meta, channel, subtractBlack, blackLevel) {
  const rawWidth = meta.rawWidth ?? meta.raw_width;
  const rawHeight = meta.rawHeight ?? meta.raw_height;
  const visibleW = meta.width;
  const visibleH = meta.height;
  const topMargin = meta.topMargin ?? meta.top_margin ?? 0;
  const leftMargin = meta.leftMargin ?? meta.left_margin ?? 0;
  const cfaPattern = meta.cfaPattern || meta.cfa_pattern || 'RGGB';

  // Get the Bayer phase for this channel
  const phase = getBayerPhase(channel, cfaPattern);

  // Determine visible area in raw coordinates
  const visTop = topMargin;
  const visLeft = leftMargin;
  // Calculate output dimensions
  // For a 2×2 Bayer pattern, each channel occupies ~half the pixels
  // in each dimension (every other pixel).
  const outputW = phase.x < visibleW ? Math.floor((visibleW - 1 - phase.x) / 2) + 1 : 0;
  const outputH = phase.y < visibleH ? Math.floor((visibleH - 1 - phase.y) / 2) + 1 : 0;

  // Allocate output buffer
  const output = new Uint16Array(outputW * outputH);
  let outIdx = 0;

  // Iterate every pixel so phase checks work for all 2×2 offsets.
      // Stepping by 2 here would only ever visit phase (0,0).
      for (let oy = 0; oy < visibleH; oy++) {
        for (let ox = 0; ox < visibleW; ox++) {
          const pixelInPhase = ((ox % 2) === phase.x) && ((oy % 2) === phase.y);

          if (pixelInPhase) {
            const rawY = visTop + oy;
            const rawX = visLeft + ox;

            if (rawY >= 0 && rawY < rawHeight && rawX >= 0 && rawX < rawWidth) {
              let value = rawImage[rawY * rawWidth + rawX];

              if (subtractBlack) {
                value = Math.max(0, value - blackLevel);
              }

              output[outIdx++] = value;
            }
          }
        }
      }

  return {
    data: output,
    width: outputW,
    height: outputH,
  };
}

/**
 * Create a sparse diagnostic image: place selected samples at their
 * original coordinates, fill non-selected positions with 0.
 *
 * @param {Uint16Array} rawImage
 * @param {object} meta
 * @param {string} channel
 * @param {number} blackLevel
 * @returns {object} { data: Uint16Array, width: number, height: number }
 */
function extractSparse(rawImage, meta, channel, blackLevel) {
  const rawWidth = meta.rawWidth ?? meta.raw_width;
  const rawHeight = meta.rawHeight ?? meta.raw_height;
  const topMargin = meta.topMargin ?? meta.top_margin ?? 0;
  const leftMargin = meta.leftMargin ?? meta.left_margin ?? 0;
  const { width: visibleW, height: visibleH } = meta;

  const output = new Uint16Array(rawWidth * rawHeight);
  const phase = getBayerPhase(channel, meta.cfaPattern || meta.cfa_pattern || 'RGGB');

  for (let oy = phase.y; oy < visibleH; oy += 2) {
    for (let ox = phase.x; ox < visibleW; ox += 2) {
      const rawY = topMargin + oy;
      const rawX = leftMargin + ox;
      if (rawY >= 0 && rawY < rawHeight && rawX >= 0 && rawX < rawWidth) {
        let value = rawImage[rawY * rawWidth + rawX];
        if (blackLevel > 0) {
          value = Math.max(0, value - blackLevel);
        }
        output[rawY * rawWidth + rawX] = value;
      }
    }
  }

  return {
    data: output,
    width: rawWidth,
    height: rawHeight,
  };
}

if (typeof globalThis !== 'undefined') {
  globalThis.CFAExtract = {
    getBayerPhase,
    extractChannel,
    extractSparse,
  };
}
