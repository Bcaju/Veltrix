"use strict";
const { customerTier } = require("./customer-management");
const discounts = Object.freeze({ Bronze: 1, Silver: 3, Gold: 5, "VIP Diamond": 10 });
function integer(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(name + " must be a nonnegative safe integer");
  return value;
}
function earnPoints(netPaid) {
  return Math.floor(integer(netPaid, "netPaid") / 1000);
}
function quote({ subtotal, totalSpent, balance, redeemPoints = 0 }) {
  integer(subtotal, "subtotal");
  integer(totalSpent, "totalSpent");
  integer(balance, "balance");
  integer(redeemPoints, "redeemPoints");
  const tier = customerTier(totalSpent);
  const discountPercent = discounts[tier];
  const discount = Number(BigInt(subtotal) * BigInt(discountPercent) / 100n);
  const afterDiscount = subtotal - discount;
  if (redeemPoints > balance || redeemPoints > Math.floor(afterDiscount / 10)) {
    throw new RangeError("Insufficient points or redemption exceeds payable amount");
  }
  const redemption = redeemPoints * 10;
  const netPaid = afterDiscount - redemption;
  return { tier, discountPercent, subtotal, discount, redeemPoints, redemption, netPaid, earnedPoints: earnPoints(netPaid) };
}
module.exports = { discounts, earnPoints, quote };
