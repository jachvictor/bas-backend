import { createRequire } from "module";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const tf = require("@tensorflow/tfjs");
const wasm = require("@tensorflow/tfjs-backend-wasm");
const faceapi = require("@vladmandic/face-api/dist/face-api.node-wasm.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODELS_PATH = path.join(__dirname, "..", "..", "models");

async function loadFaceModels() {
  try {
    // the WASM engine files are fetched from a CDN at startup (small files, needs internet)
    wasm.setWasmPaths(
      `https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-backend-wasm@${tf.version_core}/dist/`,
      true,
    );
    await tf.setBackend("wasm");
    await tf.ready();
    console.log("TF backend:", faceapi.tf.getBackend());

    console.log("Looking for models at:", MODELS_PATH);
    await faceapi.nets.ssdMobilenetv1.loadFromDisk(MODELS_PATH);
    await faceapi.nets.faceLandmark68Net.loadFromDisk(MODELS_PATH);
    await faceapi.nets.faceRecognitionNet.loadFromDisk(MODELS_PATH);
    console.log("✅ Face models loaded successfully");
  } catch (error) {
    console.error("❌ Error loading face models:", error.message);
  }
}

export { faceapi, loadFaceModels };
