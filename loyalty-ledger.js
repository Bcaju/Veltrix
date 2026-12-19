"use strict";
const { earnPoints } = require("./loyalty-engine");
const { ObjectId } = require("mongodb");
function id(value) {
  if (!/^[a-f0-9]{24}$/i.test(String(value))) throw new TypeError("Invalid id");
  return new ObjectId(String(value));
}
function positive(n) {
  if (!Number.isSafeInteger(n) || n <= 0) throw new RangeError("Invalid points");
  return n;
}
function createLedger(client, db) {
  const accounts = db.collection("loyalty_accounts");
  const events = db.collection("loyalty_events");
  const orders = db.collection("loyalty_order_guards");
  async function init() {
    await accounts.createIndex({ userId: 1 }, { unique: true });
    await events.createIndex({ orderId: 1, kind: 1 }, { unique: true });
    await events.createIndex({ userId: 1, createdAt: -1 });
  }
  async function apply(user, order, kind, amount, externalSession) {
    const userId = id(user), orderId = id(order);
    const key = { orderId, kind };
    // Standalone calls initialize outside their transaction.
    if (!externalSession) try {
      await accounts.updateOne({ userId }, { $setOnInsert: { balance: 0 } }, { upsert: true });
    } catch (e) { if (e.code !== 11000) throw e; }
    const session = externalSession || client.startSession();
    const work = async () => {
        if (externalSession) await accounts.updateOne({ userId }, { $setOnInsert: { balance: 0 } }, { upsert: true, session });
        const guard = await orders.findOneAndUpdate({ _id: orderId }, { $setOnInsert: { userId }, $inc: { version: 1 } }, { upsert: true, session, returnDocument: "after" });
        if (!guard.userId.equals(userId)) throw new Error("Order ownership mismatch");
        const prior = await events.findOne(key, { session });
        if (prior) {
          if (!prior.userId.equals(userId) || (kind !== "reverse" && prior.delta !== amount)) throw new Error("Conflicting replay");
          return prior;
        }
        const related = await events.find({ orderId }, { session }).toArray();
        if (related.some(e => !e.userId.equals(userId))) throw new Error("Order ownership mismatch");
        // A cancellation is terminal, including cancellation before earning.
        if (kind !== "reverse" && related.some(e => e.kind === "reverse")) throw new Error("Order reversed");
        let delta = amount;
        if (kind === "reverse") {
          delta = -related.reduce((sum, e) => sum + e.delta, 0);
        }
        // Reversal may create debt if earned points were already spent.
        // New redemption cannot increase debt; later earnings repay it.
        const filter = { userId };
        if (kind === "redeem") filter.balance = { $gte: -delta };
        const account = await accounts.findOneAndUpdate(filter, { $inc: { balance: delta } }, { session, returnDocument: "after" });
        if (!account) throw new Error("Insufficient points");
        if (!Number.isSafeInteger(account.balance)) throw new RangeError("Balance overflow");
        const event = { ...key, userId, delta, balanceAfter: account.balance, createdAt: new Date() };
        await events.insertOne(event, { session });
        return event;
    };
    if (externalSession) return work();
    try { return await session.withTransaction(work, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } }); }
    finally { await session.endSession(); }
  }
  return {
    init,
    earn: (user, order, netPaid, session) => apply(user, order, "earn", earnPoints(netPaid), session),
    redeem: (user, order, points, session) => apply(user, order, "redeem", -positive(points), session),
    reverse: (user, order, session) => apply(user, order, "reverse", 0, session),
    balance: async (user, session) => (await accounts.findOne({ userId: id(user) }, { session }))?.balance ?? 0
  };
}
module.exports = { createLedger };
