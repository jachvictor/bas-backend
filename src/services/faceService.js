import canvas from "canvas";
import { faceapi } from "../config/model.js";

export const MIN_DETECTION_SCORE = 0.85;
export const MIN_FACE_BOX_RATIO = 0.25;
export const MATCH_THRESHOLD = Number(
  process.env.FACE_DISTANCE_THRESHOLD || 0.55,
);
export const HF_SERVICE_URL = process.env.HF_SERVICE_URL;

const MAX_SIDE = Number(process.env.FACE_MAX_SIDE || 720);

const MIN_FACE_BRIGHTNESS = 45;
const MAX_FACE_BRIGHTNESS = 215;
const MIN_FACE_CONTRAST = 18;
const MAX_SIDE_DIFF = 0.45;

// CHANGED: decode and shrink with canvas, return a canvas
async function loadScaledCanvas(buffer) {
  const img = await canvas.loadImage(buffer);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const c = canvas.createCanvas(w, h);
  c.getContext("2d").drawImage(img, 0, 0, w, h);
  return c;
}

// NEW: canvas pixels -> RGB tensor, which is what the WASM build expects
function canvasToTensor(c) {
  const { data } = c.getContext("2d").getImageData(0, 0, c.width, c.height); // RGBA
  const rgb = new Int32Array(c.width * c.height * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    rgb[j] = data[i];
    rgb[j + 1] = data[i + 1];
    rgb[j + 2] = data[i + 2];
  }
  return faceapi.tf.tensor3d(rgb, [c.height, c.width, 3], "int32");
}

// one face job at a time, so simultaneous requests queue instead of crashing the server
let queue = Promise.resolve();
const runExclusive = (fn) => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
};

function measureFaceLight(img, box) {
  const x = Math.max(0, Math.floor(box.x));
  const y = Math.max(0, Math.floor(box.y));
  const w = Math.min(img.width - x, Math.floor(box.width));
  const h = Math.min(img.height - y, Math.floor(box.height));

  const SIZE = 64;
  const c = canvas.createCanvas(SIZE, SIZE);
  const ctx = c.getContext("2d");
  ctx.drawImage(img, x, y, w, h, 0, 0, SIZE, SIZE);
  const { data } = ctx.getImageData(0, 0, SIZE, SIZE);

  let sum = 0,
    sumSq = 0,
    left = 0,
    right = 0;
  for (let py = 0; py < SIZE; py++) {
    for (let px = 0; px < SIZE; px++) {
      const i = (py * SIZE + px) * 4;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      sum += lum;
      sumSq += lum * lum;
      if (px < SIZE / 2) left += lum;
      else right += lum;
    }
  }
  const n = SIZE * SIZE;
  const mean = sum / n;
  const std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  const sideDiff = Math.abs(left - right) / (n / 2) / Math.max(mean, 1);
  return { mean, std, sideDiff };
}

async function computeDescriptor(buffer) {
  const img = await loadScaledCanvas(buffer); // canvas, used for size and lighting checks
  const tensor = canvasToTensor(img); // CHANGED: the model gets a tensor

  try {
    const faces = await faceapi
      .detectAllFaces(
        tensor,
        new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 }),
      )
      .withFaceLandmarks()
      .withFaceDescriptors();

    if (faces.length === 0) {
      return {
        ok: false,
        code: "NO_FACE",
        message: "No face detected. Try again in good lighting.",
      };
    }
    if (faces.length > 1) {
      return {
        ok: false,
        code: "MULTIPLE_FACES",
        message: "Only one person should be in the frame.",
      };
    }

    const { detection, descriptor } = faces[0];
    const boxRatio = Math.max(
      detection.box.width / img.width,
      detection.box.height / img.height,
    );

    if (detection.score < MIN_DETECTION_SCORE) {
      return {
        ok: false,
        code: "LOW_QUALITY",
        message: "Face not clear enough. Face the camera in good light.",
      };
    }
    if (boxRatio < MIN_FACE_BOX_RATIO) {
      return {
        ok: false,
        code: "FACE_TOO_SMALL",
        message: "Move closer to the camera.",
      };
    }

    const light = measureFaceLight(img, detection.box);
    console.log("[face] light", light);

    if (light.mean < MIN_FACE_BRIGHTNESS) {
      return {
        ok: false,
        code: "TOO_DARK",
        message: "Too dark. Face a window or light and try again.",
      };
    }
    if (light.mean > MAX_FACE_BRIGHTNESS) {
      return {
        ok: false,
        code: "TOO_BRIGHT",
        message: "Too bright. Avoid direct light on your face.",
      };
    }
    if (light.std < MIN_FACE_CONTRAST) {
      return {
        ok: false,
        code: "LOW_CONTRAST",
        message: "Image looks flat or washed out. Improve the lighting.",
      };
    }
    if (light.sideDiff > MAX_SIDE_DIFF) {
      return {
        ok: false,
        code: "UNEVEN_LIGHT",
        message: "Light is only on one side of your face. Face the light.",
      };
    }

    const arr = Array.from(descriptor);
    if (arr.length !== 128 || arr.some((n) => !Number.isFinite(n))) {
      return {
        ok: false,
        code: "UNREADABLE",
        message: "Could not read this face. Try again.",
      };
    }
    return { ok: true, descriptor: arr };
  } finally {
    faceapi.tf.dispose(tensor); // CHANGED: free the tensor, or memory leaks
    img.width = 0;
    img.height = 0;
    console.log("[face] rss MB", Math.round(process.memoryUsage().rss / 1e6));
  }
}
//
export async function getDescriptorWithMeta(buffer) {
  const form = new FormData();
  form.append("file", buffer, {
    filename: "face.jpg",
    contentType: "image/jpeg",
  });

  const res = await fetch(`${HF_SERVICE_URL}/extract`, {
    method: "POST",
    body: form,
    headers: form.getHeaders(),
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Face extraction failed");
  }

  const data = await res.json();

  return {
    descriptor: data.descriptor, // 512-D array from ArcFace
    score: 1.0, // ArcFace doesn't return a score, default to 1.0
    boxRatio: 1.0, // same — quality gating handled by InsightFace internally
  };
}

export const getFaceDescriptor = (buffer) =>
  runExclusive(() => computeDescriptor(buffer));

export const validDescriptors = (stored) =>
  Array.isArray(stored)
    ? stored.filter(
        (d) => Array.isArray(d) && d.length === 128 && d.every(Number.isFinite),
      )
    : [];

export const bestDistance = (live, enrolled) =>
  Math.min(...enrolled.map((d) => faceapi.euclideanDistance(live, d)));
