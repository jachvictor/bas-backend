import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bestDistance,
  euclideanDistance,
  validDescriptors,
} from "../src/services/faceMath.js";

const vec = (fill) => Array(128).fill(fill);

test("euclideanDistance: 3-4-5 triangle", () => {
  assert.equal(euclideanDistance([0, 0], [3, 4]), 5);
});

test("euclideanDistance: identical vectors are 0 apart", () => {
  assert.equal(euclideanDistance(vec(0.2), vec(0.2)), 0);
});

test("validDescriptors: returns [] when the stored value is not an array", () => {
  for (const bad of [undefined, null, "abc", 42, {}]) {
    assert.deepEqual(validDescriptors(bad), []);
  }
});

test("validDescriptors: keeps well-formed 128-number descriptors", () => {
  const good = [vec(0.1), vec(0.2)];
  assert.deepEqual(validDescriptors(good), good);
});

test("validDescriptors: drops wrong lengths (e.g. 127 or a 512-d vector)", () => {
  const good = vec(0.1);
  assert.deepEqual(
    validDescriptors([Array(127).fill(0.1), Array(512).fill(0.1), good]),
    [good],
  );
});

test("validDescriptors: drops descriptors containing NaN or Infinity", () => {
  const withNaN = vec(0.1);
  withNaN[5] = NaN;
  const withInf = vec(0.1);
  withInf[9] = Infinity;
  assert.deepEqual(validDescriptors([withNaN, withInf]), []);
});

test("validDescriptors: drops entries that are not arrays", () => {
  assert.deepEqual(validDescriptors([null, "abc", 7, vec(0)]), [vec(0)]);
});

test("bestDistance: identical descriptor gives 0", () => {
  assert.equal(bestDistance(vec(0.3), [vec(0.3)]), 0);
});

test("bestDistance: returns the distance to the closest enrolled descriptor", () => {
  const live = vec(0);
  const far = vec(0);
  far[0] = 3;
  far[1] = 4; // distance 5
  const near = vec(0);
  near[0] = 0.1; // distance 0.1
  const d = bestDistance(live, [far, near]);
  assert.ok(Math.abs(d - 0.1) < 1e-9);
});

test("bestDistance: nothing enrolled gives Infinity, so it can never match", () => {
  assert.equal(bestDistance(vec(0), []), Infinity);
});
