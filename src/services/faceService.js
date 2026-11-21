import canvas from "canvas";
import { faceapi } from "../config/model.js"; // adjust to your real path

export const MIN_DETECTION_SCORE = 0.85;
export const MIN_FACE_BOX_RATIO = 0.25;
export const MATCH_THRESHOLD = Number(
  process.env.FACE_DISTANCE_THRESHOLD || 0.55,
);

// NEW: largest allowed image side in pixels. Bigger photos are shrunk before detection.
// Set FACE_MAX_SIDE=4000 to effectively turn it off when comparing accuracy.
const MAX_SIDE = Number(process.env.FACE_MAX_SIDE || 720);

// Starting guesses. Tune them from the logged values after real tests.
const MIN_FACE_BRIGHTNESS = 45;
const MAX_FACE_BRIGHTNESS = 215;
const MIN_FACE_CONTRAST = 18;
const MAX_SIDE_DIFF = 0.45; // left vs right half of the face

// NEW: shrink big photos before the models see them
async function loadScaledImage(buffer) {
  const img = await canvas.loadImage(buffer);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  if (scale === 1) return img;

  const c = canvas.createCanvas(
    Math.round(img.width * scale),
    Math.round(img.height * scale),
  );
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c;
}

// NEW: one face job at a time, so simultaneous requests queue instead of
// using memory together and crashing the server
let queue = Promise.resolve();
const runExclusive = (fn) => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
};

function measureFaceLight(img, box) {
  // clamp the face box to the image so drawImage never reads outside it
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

// CHANGED: was exported as getFaceDescriptor, now internal
async function computeDescriptor(buffer) {
  const img = await loadScaledImage(buffer); // CHANGED: was canvas.loadImage(buffer)

  try {
    const faces = await faceapi
      .detectAllFaces(
        img,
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
    console.log("[face] light", light); // keep this while tuning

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
    // NEW: release the scaled canvas's memory right away, and log memory use
    if (typeof img.getContext === "function") {
      img.width = 0;
      img.height = 0;
    }
    console.log("[face] rss MB", Math.round(process.memoryUsage().rss / 1e6));
  }
}

// NEW: the function the rest of your app already imports, now queued
export const getFaceDescriptor = (buffer) =>
  runExclusive(() => computeDescriptor(buffer));

// Keeps only well-formed 128-number descriptors (drops the 512-number leftovers)
export const validDescriptors = (stored) =>
  Array.isArray(stored)
    ? stored.filter(
        (d) => Array.isArray(d) && d.length === 128 && d.every(Number.isFinite),
      )
    : [];

export const bestDistance = (live, enrolled) =>
  Math.min(...enrolled.map((d) => faceapi.euclideanDistance(live, d)));
