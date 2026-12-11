// Pure face-matching helpers: no TensorFlow, canvas or model loading,
// so they can be imported (and unit-tested) quickly.

export const euclideanDistance = (a, b) =>
  Math.sqrt(a.reduce((sum, value, i) => sum + (value - b[i]) ** 2, 0));

// Keep only well-formed 128-number descriptors from whatever is stored on a user.
export const validDescriptors = (stored) =>
  Array.isArray(stored)
    ? stored.filter(
        (d) => Array.isArray(d) && d.length === 128 && d.every(Number.isFinite),
      )
    : [];

// Smallest distance between a live descriptor and the enrolled ones.
// With nothing enrolled this is Infinity, so it can never match.
export const bestDistance = (live, enrolled) =>
  Math.min(...enrolled.map((d) => euclideanDistance(live, d)));
