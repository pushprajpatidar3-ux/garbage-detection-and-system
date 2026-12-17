const DEFAULT_MAX_DIM = 1280;
const TARGET_MAX_BYTES = 2.5 * 1024 * 1024; // Keep well under Vercel's 4.5 MB body limit

function drawScaledToBlob(source, width, height, maxDim, quality) {
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const targetW = Math.max(1, Math.round(width * scale));
  const targetH = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(source, 0, 0, targetW, targetH);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

function loadViaImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function buildJpegName(originalName) {
  const base = (originalName || `garbage_${Date.now()}`).replace(/\.[^/.]+$/, '');
  return `${base}.jpg`;
}

/**
 * Resize and JPEG-compress a captured or gallery image so mobile high-resolution
 * photos stay fast and comfortably under serverless payload limits.
 */
export async function compressImageForUpload(file) {
  if (!file) return null;

  let source = null;
  let width = 0;
  let height = 0;
  let shouldCloseBitmap = false;

  try {
    if (typeof createImageBitmap === 'function') {
      source = await createImageBitmap(file);
      width = source.width;
      height = source.height;
      shouldCloseBitmap = true;
    } else {
      source = await loadViaImageElement(file);
      width = source.naturalWidth || source.width;
      height = source.naturalHeight || source.height;
    }

    if (!width || !height) {
      return file;
    }

    // Fast path for already compact JPEGs
    if (file.type === 'image/jpeg' && file.size <= 750 * 1024 && Math.max(width, height) <= DEFAULT_MAX_DIM) {
      return file;
    }

    let blob = await drawScaledToBlob(source, width, height, DEFAULT_MAX_DIM, 0.82);
    if (blob && blob.size > TARGET_MAX_BYTES) {
      blob = await drawScaledToBlob(source, width, height, 960, 0.65);
    }

    if (!blob) {
      return file;
    }

    return new File([blob], buildJpegName(file.name), {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  } catch {
    // Fallback to raw file if browser cannot decode format (e.g. unsupported codec)
    return file;
  } finally {
    if (shouldCloseBitmap && source && typeof source.close === 'function') {
      source.close();
    }
  }
}
