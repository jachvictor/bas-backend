// scripts/checkDescriptors.js
import dotenv from "dotenv";
import "dotenv/config";
import mongoose from "mongoose";
import dns from "node:dns/promises";
import { faceapi } from "../../src/config/model.js"; // adjust to your path
import User from "../../src/models/user.js";

dotenv.config();
dns.setServers(["8.8.8.8", "8.8.4.4"]);

await mongoose.connect(process.env.MONGODB_URI);

const users = await User.find({
  role: "student",
  faceDescriptor: { $ne: null },
});

for (const u of users) {
  const d = u.faceDescriptor;
  console.log(
    u.email,
    "| type:",
    Array.isArray(d) ? "array" : typeof d,
    "| length:",
    d?.length ?? Object.keys(d || {}).length,
  );
}

for (const u of users) {
  const first = u.faceDescriptor[0];
  console.log(u.email, {
    firstType: typeof first,
    isArray: Array.isArray(first),
    innerLength: Array.isArray(first) ? first.length : undefined,
    preview:
      typeof first === "string"
        ? first.slice(0, 40) + "... (" + first.length + " chars)"
        : JSON.stringify(first)?.slice(0, 80),
  });
}
await mongoose.disconnect();

// distance between every pair of students; anything under 0.5 is suspicious
for (let i = 0; i < users.length; i++) {
  for (let j = i + 1; j < users.length; j++) {
    const a = new Float32Array(Object.values(users[i].faceDescriptor));
    const b = new Float32Array(Object.values(users[j].faceDescriptor));
    const dist = faceapi.euclideanDistance(a, b);
    if (dist < 0.55)
      console.log("CLOSE:", users[i].email, users[j].email, dist.toFixed(3));
  }
}
await mongoose.disconnect();
