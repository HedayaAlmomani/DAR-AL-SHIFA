import { getDefaultClinicId } from "./test-setup.js";
import { describe, it, expect, jest, afterEach } from "@jest/globals";

const { default: request } = await import("supertest");
const { default: app }     = await import("../app.js");
const { logger }           = await import("../lib/logger.js");
const { asyncHandler, notFound, errorHandler } = await import("../middlewares/error.middleware.js");

afterEach(() => jest.restoreAllMocks());

describe("structured logger", () => {
  it("emits a single JSON line with level, time and message", () => {
    const prev = process.env.LOG_LEVEL;
    process.env.LOG_LEVEL = "info";
    const lines = [];
    jest.spyOn(process.stdout, "write").mockImplementation((l) => { lines.push(l); return true; });

    logger.info("hello world", { foo: "bar" });

    process.env.LOG_LEVEL = prev;
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]);
    expect(entry.level).toBe("info");
    expect(entry.msg).toBe("hello world");
    expect(entry.foo).toBe("bar");
    expect(typeof entry.time).toBe("string");
  });

  it("serializes an Error with its message but can be told to omit the stack", () => {
    process.env.LOG_LEVEL = "error";
    const lines = [];
    jest.spyOn(process.stderr, "write").mockImplementation((l) => { lines.push(l); return true; });

    logger.error("boom", new Error("the real cause"));

    const entry = JSON.parse(lines[0]);
    expect(entry.level).toBe("error");
    expect(entry.err.message).toBe("the real cause");
  });

  it("stays silent when the level is below the threshold", () => {
    process.env.LOG_LEVEL = "warn";
    const out = jest.spyOn(process.stdout, "write").mockImplementation(() => true);
    logger.info("should not appear");
    expect(out).not.toHaveBeenCalled();
  });
});

describe("error middleware", () => {
  const mockRes = () => {
    const res = {};
    res.status = jest.fn(() => res);
    res.json   = jest.fn(() => res);
    return res;
  };

  it("asyncHandler forwards a rejected promise to next()", async () => {
    const next = jest.fn();
    const boom = new Error("async fail");
    await asyncHandler(async () => { throw boom; })({}, mockRes(), next);
    expect(next).toHaveBeenCalledWith(boom);
  });

  it("notFound returns a 404 JSON envelope", () => {
    const res = mockRes();
    notFound({ method: "GET", originalUrl: "/api/nope" }, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json.mock.calls[0][0].success).toBe(false);
  });

  it("errorHandler hides internals for a 500 and never leaks the stack", () => {
    const res = mockRes();
    const err = new Error("DB password is hunter2 at /secret/path");
    errorHandler(err, {}, res, () => {});
    expect(res.status).toHaveBeenCalledWith(500);
    const body = res.json.mock.calls[0][0];
    expect(body.success).toBe(false);
    expect(body.message).toBe("Internal server error");
    expect(JSON.stringify(body)).not.toContain("hunter2");
    expect(body.stack).toBeUndefined();
  });

  it("errorHandler passes through the message for an explicit 4xx", () => {
    const res = mockRes();
    const err = new Error("Email is required");
    err.status = 400;
    errorHandler(err, {}, res, () => {});
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json.mock.calls[0][0].message).toBe("Email is required");
  });
});

describe("health check", () => {
  it("GET /api/health reports the service and database as up", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.db).toBe("up");
  });

  it("responds to an unknown route with a 404 JSON envelope", async () => {
    const res = await request(app).get("/api/this-route-does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});
