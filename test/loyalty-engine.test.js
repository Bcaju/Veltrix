const test = require("node:test");
const assert = require("node:assert/strict");
const { earnPoints, quote } = require("../loyalty-engine");
test("earn whole points on net paid amount", () => {
  for (const [amount, points] of [[0,0],[999,0],[1000,1],[1999,1],[100000,100]]) assert.equal(earnPoints(amount), points);
});
test("tier discounts at boundaries", () => {
  for (const [totalSpent, discountPercent] of [[0,1],[499999,1],[500000,3],[999999,3],[1000000,5],[2999999,5],[3000000,10]]) {
    assert.equal(quote({ subtotal:100000, totalSpent, balance:0 }).discountPercent, discountPercent);
  }
});
test("stack discount and redemption before earning", () => {
  assert.deepEqual(quote({ subtotal:100000,totalSpent:3000000,balance:100,redeemPoints:100 }), {
    tier:"VIP Diamond",discountPercent:10,subtotal:100000,discount:10000,redeemPoints:100,redemption:1000,netPaid:89000,earnedPoints:89
  });
});
test("reject invalid values and excessive redemption", () => {
  const base = {subtotal:1000,totalSpent:0,balance:1000};
  for (const patch of [{redeemPoints:100},{redeemPoints:-1},{redeemPoints:0.5},{balance:0,redeemPoints:1},{subtotal:NaN},{totalSpent:-1},{subtotal:"1000"}]) {
    assert.throws(() => quote({...base,...patch}), RangeError);
  }
  assert.equal(quote({...base,redeemPoints:99}).netPaid,0);
});
test("discount rounds down to whole tugrik", () => {
  assert.equal(quote({subtotal:199,totalSpent:0,balance:0}).discount,1);
});
