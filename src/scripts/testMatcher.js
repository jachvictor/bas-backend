// Run: node src/scripts/testMatcher.js ./test-photos
import "dotenv/config";
import fs from "fs";
import path from "path";
import { loadFaceModels } from "../config/model.js"; // adjust to your real path
import { bestDistance, getFaceDescriptor } from "../services/faceService.js";

const dir = process.argv[2] || "./test-photos";
const pct = (n, d) => (d ? ((n / d) * 100).toFixed(1) + "%" : "n/a");

await loadFaceModels();

// ── 1. Read every student's photos ──
const students = [];
for (const name of fs.readdirSync(dir)) {
  const folder = path.join(dir, name);
  if (!fs.statSync(folder).isDirectory()) continue;

  const files = fs
    .readdirSync(folder)
    .filter((f) => /\.(jpe?g|png)$/i.test(f))
    .sort();
  const descriptors = [];
  for (const f of files) {
    const res = await getFaceDescriptor(fs.readFileSync(path.join(folder, f)));
    if (res.ok) descriptors.push({ file: f, d: res.descriptor });
    else console.log(`  skipped ${name}/${f}: ${res.code}`);
  }
  // First 2 photos = "enrollment", the rest = "live check-ins" (1 enrollment photo if only 2 usable)
  const enrollCount = descriptors.length >= 3 ? 2 : 1;
  students.push({
    name,
    enrolled: descriptors.slice(0, enrollCount).map((x) => x.d),
    probes: descriptors.slice(enrollCount),
  });
}

const usable = students.filter(
  (s) => s.enrolled.length > 0 && s.probes.length > 0,
);
console.log(
  `\nStudents with usable photos: ${usable.length} of ${students.length}`,
);
if (usable.length < 2) {
  console.log(
    "Need at least 2 students with usable photos. Check the skipped list above.",
  );
  process.exit(1);
}

// ── 2. Compare every probe against every student's enrollment ──
const genuine = []; // probe vs the SAME student
const worstGenuine = [];
const impostor = []; // probe vs a DIFFERENT student
let nearestRight = 0,
  probeTotal = 0;
const worstPairs = [];

for (const s of usable) {
  for (const probe of s.probes) {
    probeTotal++;
    let nearest = { name: null, dist: Infinity };

    for (const other of usable) {
      const dist = bestDistance(probe.d, other.enrolled);
      // if (other.name === s.name) genuine.push(dist);
      if (other.name === s.name) {
        genuine.push(dist);
        worstGenuine.push({ name: s.name, file: probe.file, dist });
      } else {
        impostor.push(dist);
        worstPairs.push({ probeOf: s.name, against: other.name, dist });
      }
      if (dist < nearest.dist) nearest = { name: other.name, dist };
    }
    if (nearest.name === s.name) nearestRight++;
    else
      console.log(
        `  WRONG NEAREST: ${s.name}'s photo is closest to ${nearest.name} (${nearest.dist.toFixed(3)})`,
      );
  }
}

// ── 3. Report ──
const stats = (a) => ({
  min: Math.min(...a).toFixed(3),
  mean: (a.reduce((x, y) => x + y, 0) / a.length).toFixed(3),
  max: Math.max(...a).toFixed(3),
});
console.log(
  "\nSame person (want LOW):  ",
  stats(genuine),
  `n=${genuine.length}`,
);
console.log(
  "Different people (want HIGH):",
  stats(impostor),
  `n=${impostor.length}`,
);
console.log(
  `Closest enrolled student was the right one: ${nearestRight}/${probeTotal} (${pct(nearestRight, probeTotal)})`,
);

console.log("\nClosest impostor pairs (the dangerous ones):");
worstPairs
  .sort((a, b) => a.dist - b.dist)
  .slice(0, 5)
  .forEach((p) =>
    console.log(`  ${p.probeOf} vs ${p.against}: ${p.dist.toFixed(3)}`),
  );

console.log("\nThreshold | real students rejected | wrong people accepted");
for (let t = 0.3; t <= 0.651; t += 0.05) {
  const rejected = genuine.filter((d) => !(d < t)).length;
  const accepted = impostor.filter((d) => d < t).length;
  console.log(
    `  ${t.toFixed(2)}    | ${pct(rejected, genuine.length).padEnd(6)} (${rejected}/${genuine.length})`.padEnd(
      40,
    ) +
      `| ${pct(accepted, impostor.length).padEnd(6)} (${accepted}/${impostor.length})`,
  );
}

console.log("\nFarthest same-person pairs (the risky ones):");
worstGenuine
  .sort((a, b) => b.dist - a.dist)
  .slice(0, 5)
  .forEach((p) => console.log(`  ${p.name}/${p.file}: ${p.dist.toFixed(3)}`));

// console.log("\nThreshold | real students rejected | wrong people accepted");
// for (let t = 0.3; t <= 0.651; t += 0.05) {
//   const rejected = genuine.filter((d) => !(d < t)).length;
//   const accepted = impostor.filter((d) => d < t).length;
//   console.log(
//     `  ${t.toFixed(2)}    | ${pct(rejected, genuine.length).padEnd(6)} (${rejected}/${genuine.length})`.padEnd(
//       40,
//     ) +
//       `| ${pct(accepted, impostor.length).padEnd(6)} (${accepted}/${impostor.length})`,
//   );

//   console.log("\nFarthest same-person pairs (the risky ones):");
//   worstGenuine
//     .sort((a, b) => b.dist - a.dist)
//     .slice(0, 5)
//     .forEach((p) => console.log(`  ${p.name}/${p.file}: ${p.dist.toFixed(3)}`));
// }
