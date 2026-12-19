const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { randomBytes } = require("node:crypto");
const { MongoClient, ObjectId } = require("mongodb");
const jwt = require("jsonwebtoken");

test("customer API against isolated MongoDB", { timeout: 90000 }, async t => {
  const dbName = "phoenix_ci_" + randomBytes(8).toString("hex");
  const uri = "mongodb://127.0.0.1:27017/" + dbName;
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  let child;
  t.after(async () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
    try { await client.db(dbName).dropDatabase(); } finally { await client.close(); }
  });
  await client.connect();
  const db = client.db(dbName);
  const users = Array.from({ length: 24 }, (_, i) => ({
    _id: new ObjectId(), name: "Fixture " + i, phone: String(90000000 + i),
    passwordHash: "fixture-not-a-real-password", createdAt: new Date(Date.now() - i * 1000)
  }));
  await db.collection("users").insertMany(users);
  const recent = new Date(Date.now() - 86400000);
  const old = new Date(Date.now() - 40 * 86400000);
  const orders = [];
  function order(i, total, status, createdAt) {
    orders.push({ userId: users[i]._id, orderNumber: "CI-" + orders.length,
      customerName: users[i].name, phone: users[i].phone, total, status, createdAt, items: [] });
  }
  order(1, 500000, "Дууссан", recent);
  order(2, 1000000, "Дууссан", old);
  order(23, 2000000, "Дууссан", old);
  order(23, 1000000, "Дууссан", recent);
  order(23, 9000000, "Цуцалсан", new Date());
  order(0, 9000000, "Шинэ", recent);
  for (let i = 3; i < 14; i++) order(i, 1000, "Дууссан", old);
  await db.collection("orders").insertMany(orders);
  const secret = randomBytes(32).toString("hex");
  const password = randomBytes(24).toString("hex");
  child = spawn(process.execPath, ["server.js"], { env: {
    ...process.env, NODE_ENV: "test", PORT: "18321", MONGODB_URI: uri,
    ADMIN_PATH: "/ci-admin-panel", JWT_SECRET: secret, ADMIN_PASSWORD: password
  }, stdio: ["ignore", "pipe", "pipe"] });
  let logs = "";
  child.stdout.on("data", x => { logs += x; });
  child.stderr.on("data", x => { logs += x; });
  const base = "http://127.0.0.1:18321";
  const request = (path, options = {}) => fetch(base + path, { ...options, signal: AbortSignal.timeout(5000) });
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null || child.signalCode !== null) break;
    try { const r = await request("/api/health"); if (r.ok && (await r.json()).database === "connected" && logs.includes("PHOENIX API running")) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.ok(ready, logs);
  const list = "/api/admin/customers";
  const history = list + "/" + users[23]._id + "/orders";
  const cookie = token => ({ headers: { cookie: "veltrix_admin=" + token } });
  for (const path of [list, history]) {
    assert.equal((await request(path)).status, 401);
    assert.equal((await request(path, cookie("invalid"))).status, 401);
    assert.equal((await request(path, cookie(jwt.sign({ role: "user", userId: String(users[0]._id) }, secret)))).status, 403);
    assert.equal((await request(path, cookie(jwt.sign({ role: "admin" }, secret, { expiresIn: -1 })))).status, 401);
  }
  const login = p => request("/api/admin/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: p }) });
  assert.equal((await login("wrong")).status, 401);
  const logged = await login(password);
  assert.equal(logged.status, 200);
  const setCookie = logged.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/i);
  const auth = { headers: { cookie: setCookie.split(";")[0] } };
  async function get(path) {
    const r = await request(path, auth);
    assert.equal(r.status, 200, path);
    assert.equal(r.headers.get("cache-control"), "no-store");
    return r.json();
  }
  const data = await get(list);
  assert.equal(data.total, 24);
  assert.equal(data.customers.length, 20);
  assert.equal(data.customers[0].tier, "Bronze");
  assert.equal(data.customers[0].totalSpent, 0);
  assert.equal(data.customers[0].lastPurchase, null);
  assert.equal(data.customers[1].tier, "Silver");
  assert.equal(data.customers[2].tier, "Gold");
  assert.equal(data.top.length, 10);
  assert.equal(data.top[0].tier, "VIP Diamond");
  assert.equal(data.top[0].totalSpent, 3000000);
  assert.equal(data.top[0].phone, undefined);
  assert.equal(data.customers[0].passwordHash, undefined);
  assert.deepEqual({ ...data.summary, _id: null }, { _id: null, registered: 24, active: 2, repeat: 1, vip: 1 });
  const vip = await get(list + "?tier=VIP%20Diamond");
  assert.equal(vip.total, 1);
  assert.equal(vip.customers[0].orderCount, 3);
  assert.equal(vip.customers[0].lastPurchase, recent.toISOString());
  assert.equal((await get(list + "?page=2")).customers.length, 4);
  assert.equal((await get(list + "?q=90000023")).total, 1);
  assert.equal((await get(list + "?q=%5B")).total, 0);
  assert.equal((await request(list + "?tier=invalid", auth)).status, 400);
  assert.equal((await get(history)).total, 3);
  assert.equal((await request(list + "/invalid/orders", auth)).status, 400);
  assert.equal((await request(list + "/" + new ObjectId() + "/orders", auth)).status, 404);
});
