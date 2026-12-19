const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { customerTier, tierExpression, customerPipeline } = require("../customer-management");
test("syntax checks for application scripts", () => {
  for (const file of ["server.js", "admin.js", "customer-management.js", "script.js"]) {
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    assert.equal(result.status, 0, file + ": " + result.stderr);
  }
});
test("tier boundaries", () => {
  for (const [total, expected] of [[0,"Bronze"],[499999,"Bronze"],[500000,"Silver"],[999999,"Silver"],[1000000,"Gold"],[2999999,"Gold"],[3000000,"VIP Diamond"]]) {
    assert.equal(customerTier(total), expected);
  }
  assert.deepEqual(tierExpression().$switch.branches.map(x => x.case.$gte[1]), [3000000,1000000,500000]);
});
test("aggregation filters before pagination and counts only completed purchases", () => {
  const pipeline = customerPipeline({ name: "Test" }, "orders", "Gold", 2, 20);
  assert.deepEqual(pipeline[0], { $match: { name: "Test" } });
  const lookup = pipeline.find(x => x.$lookup).$lookup;
  assert.equal(lookup.foreignField, "userId");
  assert.deepEqual(lookup.pipeline[0].$group.totalSpent.$sum.$cond, [{ $eq: ["$status","Дууссан"] }, "$total", 0]);
  const facet = pipeline.at(-1).$facet;
  assert.deepEqual(facet.customers[0], { $match: { tier: "Gold" } });
  assert.deepEqual(facet.count[0], facet.customers[0]);
  assert.deepEqual(facet.customers.at(-2), { $skip: 20 });
  assert.deepEqual(facet.top[2], { $limit: 10 });
  assert.equal(facet.top[3].$project.phone, undefined);
});
test("customer endpoints retain admin middleware", () => {
  const source = require("node:fs").readFileSync("server.js", "utf8");
  for (const route of ["/api/admin/customers", "/api/admin/customers/:id/orders"]) {
    assert.ok(source.includes('app.get("' + route + '", requireAdmin,'));
  }
});
