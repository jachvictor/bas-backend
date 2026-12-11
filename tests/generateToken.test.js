import jwt from "jsonwebtoken";
import assert from "node:assert/strict";
import { test } from "node:test";
import generateToken from "../src/utils/generateToken.js";

process.env.JWT_SECRET = "test-secret";

test("generateToken: the token carries the user id", () => {
  const payload = jwt.verify(generateToken("abc123"), process.env.JWT_SECRET);
  assert.equal(payload.id, "abc123");
});

test("generateToken: the token expires after 7 days", () => {
  const { iat, exp } = jwt.verify(
    generateToken("abc123"),
    process.env.JWT_SECRET,
  );
  assert.equal(exp - iat, 7 * 24 * 60 * 60);
});

test("generateToken: the token does not verify with a different secret", () => {
  const token = generateToken("abc123");
  assert.throws(() => jwt.verify(token, "wrong-secret"));
});
