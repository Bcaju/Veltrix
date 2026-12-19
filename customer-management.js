"use strict";
const tiers = Object.freeze([
  { name: "VIP Diamond", min: 3000000 },
  { name: "Gold", min: 1000000 },
  { name: "Silver", min: 500000 },
  { name: "Bronze", min: 0 }
]);
function customerTier(total) {
  return tiers.find(tier => Number(total) >= tier.min)?.name || "Bronze";
}
function tierExpression() {
  return { $switch: {
    branches: tiers.slice(0, -1).map(tier => ({
      case: { $gte: ["$totalSpent", tier.min] }, then: tier.name
    })),
    default: "Bronze"
  } };
}
function customerPipeline(filter, orderCollection, tier, page, limit, now = new Date()) {
  const cutoff = new Date(now.getTime() - 30 * 86400000);
  return [
    { $match: filter },
    { $project: { name: 1, phone: 1, createdAt: 1 } },
    { $lookup: { from: orderCollection, localField: "_id", foreignField: "userId",
      pipeline: [{ $group: { _id: null, orderCount: { $sum: 1 },
        completedCount: { $sum: { $cond: [{ $eq: ["$status", "Дууссан"] }, 1, 0] } },
        totalSpent: { $sum: { $cond: [{ $eq: ["$status", "Дууссан"] }, "$total", 0] } },
        lastPurchase: { $max: { $cond: [{ $eq: ["$status", "Дууссан"] }, "$createdAt", null] } }
      } }], as: "stats" } },
    { $set: { stats: { $arrayElemAt: ["$stats", 0] } } },
    { $set: { orderCount: { $ifNull: ["$stats.orderCount", 0] },
      completedCount: { $ifNull: ["$stats.completedCount", 0] },
      totalSpent: { $ifNull: ["$stats.totalSpent", 0] },
      lastPurchase: { $ifNull: ["$stats.lastPurchase", null] } } },
    { $unset: "stats" },
    { $set: { tier: tierExpression() } },
    { $facet: {
      customers: [...(tier ? [{ $match: { tier } }] : []),
        { $sort: { createdAt: -1, _id: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
      count: [...(tier ? [{ $match: { tier } }] : []), { $count: "total" }],
      top: [{ $match: { completedCount: { $gt: 0 } } }, { $sort: { totalSpent: -1, _id: 1 } },
        { $limit: 10 }, { $project: { name: 1, totalSpent: 1, tier: 1 } }],
      summary: [{ $group: { _id: null, registered: { $sum: 1 },
        active: { $sum: { $cond: [{ $gte: ["$lastPurchase", cutoff] }, 1, 0] } },
        repeat: { $sum: { $cond: [{ $gte: ["$completedCount", 2] }, 1, 0] } },
        vip: { $sum: { $cond: [{ $eq: ["$tier", "VIP Diamond"] }, 1, 0] } }
      } }]
    } }
  ];
}
module.exports = { tiers, customerTier, tierExpression, customerPipeline };
