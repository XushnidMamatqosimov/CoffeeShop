// Read-only report. Never builds indexes or changes records.
require('dotenv').config({ quiet: true });
const { MongoClient, ObjectId } = require('mongodb');

async function main() {
  if (!process.env.MONGO_URL) throw new Error('MONGO_URL is required');
  const client = new MongoClient(process.env.MONGO_URL, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const db = client.db();
    const products = await db.collection('products').find({}, { projection: { productViews: 1, productLikes: 1 } }).toArray();
    const productIds = new Set(products.map(p => String(p._id)));
    const memberIds = new Set();
    for await (const member of db.collection('members').find({}, { projection: { _id: 1 } })) memberIds.add(String(member._id));
    const report = { collections: {}, products: { total: products.length, missingViews: 0, missingLikes: 0, mismatchedViews: 0, mismatchedLikes: 0, proposed: [] } };
    const countMaps = {};
    for (const [collection, group, ref] of [['views', 'viewGroup', 'viewRefId'], ['likes', 'likeGroup', 'likeRefId']]) {
      const present = (await db.listCollections({ name: collection }, { nameOnly: true }).toArray()).length > 0;
      const item = { present, total: 0, malformed: 0, orphanProduct: 0, orphanMember: 0, duplicateGroups: 0, duplicateRecords: 0, indexes: [] };
      report.collections[collection] = item;
      const groups = new Map(), counts = new Map();
      countMaps[collection] = counts;
      if (!present) continue;
      item.indexes = (await db.collection(collection).indexes()).map(i => ({ key: i.key, unique: !!i.unique, sparse: !!i.sparse, partial: !!i.partialFilterExpression }));
      for await (const doc of db.collection(collection).find({}, { projection: { memberId: 1, [group]: 1, [ref]: 1 } })) {
        item.total++;
        const wellFormed = doc.memberId instanceof ObjectId && doc[ref] instanceof ObjectId && doc[group] === 'PRODUCT';
        if (!wellFormed) { item.malformed++; continue; }
        const member = String(doc.memberId), product = String(doc[ref]);
        const key = `${member}:${doc[group]}:${product}`;
        const prior = groups.get(key) || 0;
        groups.set(key, prior + 1);
        if (prior === 1) item.duplicateGroups++;
        if (prior >= 1) item.duplicateRecords++;
        if (!productIds.has(product)) item.orphanProduct++;
        if (!memberIds.has(member)) item.orphanMember++;
        if (!prior && productIds.has(product) && memberIds.has(member)) counts.set(product, (counts.get(product) || 0) + 1);
      }
    }
    for (const product of products) {
      const id = String(product._id), expectedViews = countMaps.views.get(id) || 0, expectedLikes = countMaps.likes.get(id) || 0;
      if (product.productViews === undefined) report.products.missingViews++;
      if (product.productLikes === undefined) report.products.missingLikes++;
      const viewsMismatch = product.productViews !== expectedViews;
      const likesMismatch = product.productLikes !== expectedLikes;
      if (viewsMismatch) report.products.mismatchedViews++;
      if (likesMismatch) report.products.mismatchedLikes++;
      if (viewsMismatch || likesMismatch) report.products.proposed.push({ productId: id, currentViews: product.productViews ?? null, expectedViews, currentLikes: product.productLikes ?? null, expectedLikes });
    }
    console.log(JSON.stringify(report, null, 2));
  } finally { await client.close(); }
}
main().catch(error => { console.error(`Read-only audit failed (${error.name})`); process.exitCode = 1; });
