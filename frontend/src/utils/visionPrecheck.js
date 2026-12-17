let modelPromise = null;
let loadedModel = null;
let modelLoadFailed = false;

const DRY_CLASSES = new Set(['bottle', 'cup', 'wine glass', 'fork', 'knife', 'spoon', 'bowl', 'vase']);
const WET_CLASSES = new Set(['banana', 'apple', 'orange', 'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake', 'sandwich']);
const INDOOR_NON_WASTE = new Set(['laptop', 'tv', 'cell phone', 'keyboard', 'mouse', 'remote', 'book', 'clock', 'bed', 'couch', 'dining table', 'chair']);
const ANIMAL_CLASSES = new Set(['cat', 'dog', 'horse', 'sheep', 'cow', 'bird']);
const VEHICLE_CLASSES = new Set(['car', 'motorcycle', 'bicycle', 'bus', 'truck']);

async function getCocoModel(timeoutMs = 3500) {
  if (loadedModel) return loadedModel;
  if (modelLoadFailed) return null;

  if (!modelPromise) {
    modelPromise = (async () => {
      const tf = await import('@tensorflow/tfjs');
      await tf.ready();
      const cocoSsd = await import('@tensorflow-models/coco-ssd');
      const model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
      loadedModel = model;
      return model;
    })().catch(() => {
      modelLoadFailed = true;
      return null;
    });
  }

  return Promise.race([
    modelPromise,
    new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs)),
  ]);
}

export function warmUpVisionModel() {
  getCocoModel(8000).catch(() => {});
}

function loadImageElementFromFile(file) {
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

/**
 * Runs fast on-device object screening when TFJS COCO-SSD is cached/reachable:
 * - Blocks clear non-garbage subjects (selfie/portrait, laptop, phone, pets, main vehicle)
 * - Emits dry/wet object hints when bottles/cups or organic food/fruit appear
 * Never blocks upload if network/model is unavailable; backend vision/heuristics validate too.
 */
export async function analyzeImageInBrowser(file) {
  if (!file) return { rejected: false, hint: '' };
  try {
    const model = await getCocoModel(3000);
    if (!model) return { rejected: false, hint: '' };

    const img = await loadImageElementFromFile(file);
    const predictions = await model.detect(img, 8, 0.35);
    if (!predictions || predictions.length === 0) {
      return { rejected: false, hint: '' };
    }

    const imgArea = Math.max(1, (img.naturalWidth || img.width) * (img.naturalHeight || img.height));
    const hasDryObj = predictions.some((p) => DRY_CLASSES.has(p.class) && p.score >= 0.42);
    const hasWetObj = predictions.some((p) => WET_CLASSES.has(p.class) && p.score >= 0.42);

    if (hasDryObj || hasWetObj) {
      const hint = hasDryObj && hasWetObj ? 'waste:mixed' : hasDryObj ? 'waste:dry' : 'waste:wet';
      return { rejected: false, hint };
    }

    // Check prominent non-waste subjects
    for (const p of predictions) {
      const areaRatio = ((p.bbox?.[2] || 0) * (p.bbox?.[3] || 0)) / imgArea;
      if (p.class === 'person' && p.score >= 0.62 && areaRatio >= 0.22) {
        return {
          rejected: true,
          hint: 'reject:person',
          reasonEn: 'A person / selfie was detected instead of garbage. Please upload only garbage or waste photos.',
          reasonHi: 'कचरे की जगह व्यक्ति / सेल्फ़ी दिख रही है। कृपया केवल कचरे (सूखा या गीला कचरा) की फोटो ही डालें।',
        };
      }
      if (INDOOR_NON_WASTE.has(p.class) && p.score >= 0.62 && areaRatio >= 0.14) {
        return {
          rejected: true,
          hint: `reject:${p.class}`,
          reasonEn: `Non-garbage item detected (${p.class}). Only garbage/waste photos can be submitted.`,
          reasonHi: `यह कचरा नहीं लग रहा (${p.class} दिख रहा है)। कृपया केवल कचरे की फोटो डालें।`,
        };
      }
      if (ANIMAL_CLASSES.has(p.class) && p.score >= 0.65 && areaRatio >= 0.18) {
        return {
          rejected: true,
          hint: `reject:${p.class}`,
          reasonEn: `Animal detected (${p.class}) instead of garbage. Only waste photos are allowed.`,
          reasonHi: `फोटो में जानवर (${p.class}) दिख रहा है, कचरा नहीं। कृपया केवल कचरे की फोटो डालें।`,
        };
      }
      if (VEHICLE_CLASSES.has(p.class) && p.score >= 0.72 && areaRatio >= 0.45) {
        return {
          rejected: true,
          hint: `reject:${p.class}`,
          reasonEn: `Vehicle detected (${p.class}) without visible waste. Only garbage photos are accepted.`,
          reasonHi: `फोटो में वाहन (${p.class}) दिख रहा है, कचरा नहीं। कृपया केवल कचरे की फोटो डालें।`,
        };
      }
    }

    return { rejected: false, hint: '' };
  } catch {
    return { rejected: false, hint: '' };
  }
}
