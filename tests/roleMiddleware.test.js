import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isAdmin,
  isLecturer,
  isStudent,
} from "../src/middlewares/roleMiddleware.js";
import { mockRes } from "./helpers.js";

// Note: isAdmin intentionally lets class reps (role "course_rep") through too.
const cases = [
  {
    name: "isAdmin",
    mw: isAdmin,
    allowed: ["admin", "course_rep"],
    denied: ["student", "lecturer"],
  },
  {
    name: "isStudent",
    mw: isStudent,
    allowed: ["student"],
    denied: ["admin", "lecturer", "course_rep"],
  },
  {
    name: "isLecturer",
    mw: isLecturer,
    allowed: ["lecturer"],
    denied: ["student", "admin", "course_rep"],
  },
];

for (const { name, mw, allowed, denied } of cases) {
  test(`${name}: 401 when req.user is missing`, (t) => {
    const res = mockRes();
    const next = t.mock.fn();
    mw({}, res, next);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.message, "Not authenticated");
    assert.equal(next.mock.callCount(), 0);
  });

  for (const role of allowed) {
    test(`${name}: allows role "${role}"`, (t) => {
      const res = mockRes();
      const next = t.mock.fn();
      mw({ user: { role } }, res, next);
      assert.equal(next.mock.callCount(), 1);
      assert.equal(res.statusCode, undefined);
    });
  }

  for (const role of denied) {
    test(`${name}: denies role "${role}" with 403`, (t) => {
      const res = mockRes();
      const next = t.mock.fn();
      mw({ user: { role } }, res, next);
      assert.equal(res.statusCode, 403);
      assert.equal(next.mock.callCount(), 0);
    });
  }
}
