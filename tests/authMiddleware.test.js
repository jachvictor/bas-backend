import jwt from "jsonwebtoken";
import assert from "node:assert/strict";
import { test } from "node:test";
import { protect } from "../src/middlewares/authMiddleware.js";
import Admin from "../src/models/admin.js";
import User from "../src/models/user.js";
import generateToken from "../src/utils/generateToken.js";
import { mockRes } from "./helpers.js";

process.env.JWT_SECRET = "test-secret";

// Stand-in for the Mongoose query chain: Model.findById(id).select("-password")
const query = (doc) => ({ select: async () => doc });
const withBearer = (token) => ({
  headers: { authorization: `Bearer ${token}` },
});

test("protect: 401 when there is no Authorization header", async (t) => {
  const res = mockRes();
  const next = t.mock.fn();
  await protect({ headers: {} }, res, next);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.message, "No token provided");
  assert.equal(next.mock.callCount(), 0);
});

test("protect: 401 for a garbage token", async (t) => {
  t.mock.method(console, "error", () => {});
  const res = mockRes();
  const next = t.mock.fn();
  await protect(withBearer("not-a-real-token"), res, next);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.message, "Invalid token");
  assert.equal(next.mock.callCount(), 0);
});

test("protect: 401 for a token signed with the wrong secret", async (t) => {
  t.mock.method(console, "error", () => {});
  const token = jwt.sign({ id: "1" }, "some-other-secret");
  const res = mockRes();
  const next = t.mock.fn();
  await protect(withBearer(token), res, next);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.message, "Invalid token");
});

test("protect: 401 for an expired token", async (t) => {
  t.mock.method(console, "error", () => {});
  const token = jwt.sign({ id: "1" }, process.env.JWT_SECRET, {
    expiresIn: -10,
  });
  const res = mockRes();
  const next = t.mock.fn();
  await protect(withBearer(token), res, next);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.message, "Invalid token");
});

test("protect: admin found in the Admin collection, User is never queried", async (t) => {
  const admin = { _id: "a1", role: "admin" };
  t.mock.method(Admin, "findById", () => query(admin));
  const userLookup = t.mock.method(User, "findById", () => query(null));
  const req = withBearer(generateToken("a1"));
  const res = mockRes();
  const next = t.mock.fn();
  await protect(req, res, next);
  assert.equal(next.mock.callCount(), 1);
  assert.equal(req.user, admin);
  assert.equal(userLookup.mock.callCount(), 0);
});

test("protect: falls back to the User collection when not an admin", async (t) => {
  const student = { _id: "s1", role: "student", isBlocked: false };
  t.mock.method(Admin, "findById", () => query(null));
  t.mock.method(User, "findById", () => query(student));
  const req = withBearer(generateToken("s1"));
  const res = mockRes();
  const next = t.mock.fn();
  await protect(req, res, next);
  assert.equal(next.mock.callCount(), 1);
  assert.equal(req.user, student);
});

test("protect: 401 when the token is valid but the user no longer exists", async (t) => {
  t.mock.method(Admin, "findById", () => query(null));
  t.mock.method(User, "findById", () => query(null));
  const res = mockRes();
  const next = t.mock.fn();
  await protect(withBearer(generateToken("ghost")), res, next);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.message, "User not found");
  assert.equal(next.mock.callCount(), 0);
});

test("protect: 403 when the user is blocked", async (t) => {
  t.mock.method(Admin, "findById", () => query(null));
  t.mock.method(User, "findById", () =>
    query({ _id: "s2", role: "student", isBlocked: true }),
  );
  const res = mockRes();
  const next = t.mock.fn();
  await protect(withBearer(generateToken("s2")), res, next);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.message, "User is blocked");
  assert.equal(next.mock.callCount(), 0);
});
