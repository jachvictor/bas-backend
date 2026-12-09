import "dotenv/config";
import fs from "fs";
import { loadFaceModels } from "../config/model.js";
import { getFaceDescriptor } from "../services/faceService.js";

await loadFaceModels();
const buf = fs.readFileSync(process.argv[2]);

for (let i = 1; i <= 4; i++) {
  const t = Date.now();
  const r = await getFaceDescriptor(buf);
  console.log(`run ${i}: ${Date.now() - t} ms`, r.ok ? "ok" : r.code);
}
