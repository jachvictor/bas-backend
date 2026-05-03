import * as faceapi from "face-api.js";
import canvas from "canvas";
import path from "path";
import { fileURLToPath } from "url";

// 1. Recreate __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 2. Adjust the path to go up to the root
// Use ".." to go from 'config' to 'src', and another ".." to go from 'src' to 'root'
const MODELS_PATH = path.join(__dirname, "..", "..", "models");

const { Canvas, Image, ImageData } = canvas;
faceapi.env.monkeyPatch({ Canvas, Image, ImageData });

async function loadFaceModels() {
  try {
    console.log("Looking for models at:", MODELS_PATH); // Useful for debugging
    await faceapi.nets.ssdMobilenetv1.loadFromDisk(MODELS_PATH);
    await faceapi.nets.faceLandmark68Net.loadFromDisk(MODELS_PATH);
    await faceapi.nets.faceRecognitionNet.loadFromDisk(MODELS_PATH);
    console.log("✅ Face models loaded successfully");
  } catch (error) {
    console.error(
      "❌ Error loading face models. Check if the path is correct!",
    );
    console.error(error.message);
  }
}

export { loadFaceModels, faceapi };
