// S-1 spike worker: builds the 2048 px and 400 px WebP previews of one JPEG (D52).
// Variant "full": decode at full size, scale on a canvas.
// Variant "resize": read size and orientation from the JPEG header and let
// createImageBitmap decode straight to 2048 px.

const SIZES = [2048, 400];

function jpegInfo(buffer) {
  const v = new DataView(buffer);
  let width = 0,
    height = 0,
    orientation = 1,
    i = 2;
  while (i < v.byteLength - 4) {
    if (v.getUint8(i) !== 0xff) break;
    const marker = v.getUint8(i + 1);
    const length = v.getUint16(i + 2);
    if (marker === 0xe1 && v.getUint32(i + 4) === 0x45786966) {
      const tiff = i + 10;
      const little = v.getUint16(tiff) === 0x4949;
      const ifd = tiff + v.getUint32(tiff + 4, little);
      const count = v.getUint16(ifd, little);
      for (let e = 0; e < count; e++) {
        const entry = ifd + 2 + e * 12;
        if (v.getUint16(entry, little) === 0x0112) orientation = v.getUint16(entry + 8, little);
      }
    }
    if (marker >= 0xc0 && marker <= 0xc3) {
      height = v.getUint16(i + 5);
      width = v.getUint16(i + 7);
      break;
    }
    i += 2 + length;
  }
  const swap = orientation >= 5 && orientation <= 8;
  return { width: swap ? height : width, height: swap ? width : height, orientation };
}

function fit(width, height, longSide) {
  const scale = Math.min(1, longSide / Math.max(width, height));
  return { w: Math.round(width * scale), h: Math.round(height * scale) };
}

async function encode(source, w, h, quality) {
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality });
  return { canvas, blob };
}

async function hasExif(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  for (let i = 12; i < bytes.length - 4; i++) {
    if (
      bytes[i] === 0x45 &&
      bytes[i + 1] === 0x58 &&
      bytes[i + 2] === 0x49 &&
      bytes[i + 3] === 0x46
    )
      return true;
  }
  return false;
}

self.onmessage = async ({ data }) => {
  const { id, blob, variant, checkExif } = data;
  try {
    const t0 = performance.now();
    let bitmap;
    let info;
    if (variant === 'resize') {
      info = jpegInfo(await blob.slice(0, 256 * 1024).arrayBuffer());
      const { w, h } = fit(info.width, info.height, SIZES[0]);
      bitmap = await createImageBitmap(blob, {
        resizeWidth: w,
        resizeHeight: h,
        resizeQuality: 'high',
      });
    } else {
      bitmap = await createImageBitmap(blob);
      info = { width: bitmap.width, height: bitmap.height };
    }
    const tDecode = performance.now();
    const big = fit(bitmap.width, bitmap.height, SIZES[0]);
    const large = await encode(bitmap, big.w, big.h, 0.82);
    bitmap.close();
    const small = fit(big.w, big.h, SIZES[1]);
    const thumb = await encode(large.canvas, small.w, small.h, 0.75);
    const t1 = performance.now();
    const result = {
      id,
      ok: true,
      ms: t1 - t0,
      decodeMs: tDecode - t0,
      source: `${info.width}x${info.height}`,
      large: { w: big.w, h: big.h, bytes: large.blob.size, type: large.blob.type },
      thumb: { w: small.w, h: small.h, bytes: thumb.blob.size, type: thumb.blob.type },
    };
    if (checkExif) result.exif = (await hasExif(large.blob)) || (await hasExif(thumb.blob));
    self.postMessage(result);
  } catch (error) {
    self.postMessage({ id, ok: false, error: String(error) });
  }
};
