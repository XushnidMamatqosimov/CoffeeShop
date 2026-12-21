const { test } = require('node:test');
const assert = require('node:assert/strict');

// Explicit opt-in and a hard-coded loopback database prevent tests touching the app database.
const enabled = process.env.B18_ISOLATED_TEST === 'true';
test('engagement transactions, persistence, and concurrency on an isolated replica set', { skip: !enabled, timeout: 240000 }, async t => {
  process.env.B18_ENGAGEMENT_READY = 'true';
  process.env.SECRET_TOKEN = 'isolated-test-secret';
  const mongoose = require('mongoose');
  const Product = require('../src/schema/Product.model').default;
  const View = require('../src/schema/Viwe.model').default;
  const Like = require('../src/schema/Like.model').default;
  const Member = require('../src/schema/Member.model').default;
  const ProductService = require('../src/model/Product.service').default;
  const { ProductStatus } = require('../src/libs/enums/productEnum');
  const { MemberStatus } = require('../src/libs/enums/memberTypeEnum');
  await mongoose.connect('mongodb://127.0.0.1:27091/b18_isolated_test?replicaSet=b18isolated', { serverSelectionTimeoutMS: 5000 });
  t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await mongoose.connection.dropDatabase();
  await Promise.all([View.createCollection(), Like.createCollection(), Product.createCollection(), Member.createCollection()]);
  await View.createIndexes(); await Like.createIndexes();
  const ids = Array.from({ length: 22 }, () => new mongoose.Types.ObjectId());
  await Member.collection.insertMany(ids.map((id, i) => ({ _id: id, memberStatus: MemberStatus.ACTIVE, memberNick: `test${i}`, memberPhone: `phone${i}` })));
  const productId = new mongoose.Types.ObjectId();
  await Product.collection.insertOne({ _id: productId, productStatus: ProductStatus.PROSSESS, productName: 'Test', productCollection: 'COFFEE', productPrice: 1, productCount: 1, productViews: 0, productLikes: 0 });
  const id = productId.toString();
  let service = new ProductService();
  const product = () => Product.collection.findOne({ _id: productId });
  const counts = async () => ({ views: await View.countDocuments({ viewRefId: productId }), likes: await Like.countDocuments({ likeRefId: productId }), product: await product() });
  await t.test('indexes enforce uniqueness', async () => {
    for (const model of [View, Like]) assert.ok((await model.collection.indexes()).some(i => i.unique && Object.keys(i.key).length === 3));
    const probe = { memberId: new mongoose.Types.ObjectId(), viewGroup: 'PRODUCT', viewRefId: new mongoose.Types.ObjectId() };
    await View.collection.insertOne(probe);
    await assert.rejects(View.collection.insertOne({ ...probe, _id: new mongoose.Types.ObjectId() }), e => e.code === 11000);
    await View.collection.deleteOne({ _id: probe._id });
    const likeProbe = { memberId: new mongoose.Types.ObjectId(), likeGroup: 'PRODUCT', likeRefId: new mongoose.Types.ObjectId() };
    await Like.collection.insertOne(likeProbe);
    await assert.rejects(Like.collection.insertOne({ ...likeProbe, _id: new mongoose.Types.ObjectId() }), e => e.code === 11000);
    await Like.collection.deleteOne({ _id: likeProbe._id });
  });
  await t.test('anonymous and validation behavior', async () => {
    assert.equal((await service.getProduct(null, id)).isLiked, false);
    assert.equal((await counts()).views, 0);
    await assert.rejects(service.getProduct(null, 'invalid'), e => e.code === 400);
    await assert.rejects(service.likeProduct(ids[0], 'invalid'), e => e.code === 400);
    await Member.updateOne({ _id: ids[21] }, { $set: { memberStatus: MemberStatus.BLOCK } });
    await assert.rejects(service.likeProduct(ids[21], id), e => e.code === 403);
  });
  await t.test('product listing does not record views', async () => {
    for (const order of ['productViews', 'createdAt', 'productPrice']) {
      const list = await service.getProducts({ order, page: 1, limit: 10 }, ids[0]);
      assert.equal(list[0].productViews, 0);
      assert.equal(list[0].productLikes, 0);
      assert.equal(list[0].isLiked, false);
    }
    assert.equal((await counts()).views, 0);
  });
  await t.test('20 same member views then 20 independent views', async () => {
    await Promise.all(Array.from({ length: 20 }, () => service.getProduct(ids[0], id)));
    let x = await counts(); assert.equal(x.views, 1); assert.equal(x.product.productViews, 1);
    await Promise.all(ids.slice(1, 21).map(member => service.getProduct(member, id)));
    x = await counts(); assert.equal(x.views, 21); assert.equal(x.product.productViews, 21);
  });
  await t.test('20 same member likes, independent likes, and concurrent unlikes', async () => {
    await Promise.all(Array.from({ length: 20 }, () => service.likeProduct(ids[0], id)));
    let x = await counts(); assert.equal(x.likes, 1); assert.equal(x.product.productLikes, 1);
    await Promise.all(ids.slice(1, 21).map(member => service.likeProduct(member, id)));
    x = await counts(); assert.equal(x.likes, 21); assert.equal(x.product.productLikes, 21); assert.equal(x.views, 21); assert.equal(x.product.productViews, 21);
    assert.equal((await service.getProduct(ids[0], id)).isLiked, true);
    await Promise.all(Array.from({ length: 20 }, () => service.unlikeProduct(ids[0], id)));
    x = await counts(); assert.equal(x.likes, 20); assert.equal(x.product.productLikes, 20);
    assert.equal((await service.unlikeProduct(ids[0], id)).productLikes, 20);
    assert.equal((await service.likeProduct(ids[0], id)).productLikes, 21);
  });
  await t.test('opposing concurrent requests preserve canonical count', async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => i % 2 ? service.likeProduct(ids[0], id) : service.unlikeProduct(ids[0], id)));
    const x = await counts(); assert.equal(x.product.productLikes, x.likes);
  });
  await t.test('counter update failures roll back insertion and deletion', async () => {
    await service.unlikeProduct(ids[0], id);
    const original = Product.findOneAndUpdate;
    Product.findOneAndUpdate = function (...args) { if (args[1]?.$inc) throw new Error('injected failure'); return original.apply(this, args); };
    try {
      await assert.rejects(service.likeProduct(ids[0], id), /injected failure/);
      assert.equal(await Like.countDocuments({ memberId: ids[0], likeRefId: productId }), 0);
      const fresh = new mongoose.Types.ObjectId();
      await Member.collection.insertOne({ _id: fresh, memberStatus: MemberStatus.ACTIVE });
      await assert.rejects(service.getProduct(fresh, id), /injected failure/);
      assert.equal(await View.countDocuments({ memberId: fresh, viewRefId: productId }), 0);
    } finally { Product.findOneAndUpdate = original; }
    await service.likeProduct(ids[0], id);
    Product.findOneAndUpdate = function (...args) { if (args[1]?.$inc) throw new Error('injected failure'); return original.apply(this, args); };
    try {
      await assert.rejects(service.unlikeProduct(ids[0], id), /injected failure/);
      assert.equal(await Like.countDocuments({ memberId: ids[0], likeRefId: productId }), 1);
    } finally { Product.findOneAndUpdate = original; }
  });
  await t.test('HTTP authentication, personalization, and protected request identity', async () => {
    const express = require('express');
    const cookieParser = require('cookie-parser');
    const jwt = require('jsonwebtoken');
    const app = express(); app.use(express.json()); app.use(cookieParser()); app.use(require('../src/router').default);
    const server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
    const base = `http://127.0.0.1:${server.address().port}`;
    const token = jwt.sign({ _id: ids[0].toString(), memberNick: 'isolated' }, process.env.SECRET_TOKEN);
    const auth = { cookie: `accessToken=${token}`, 'content-type': 'application/json' };
    try {
      assert.equal((await fetch(`${base}/product/${id}/like`, { method: 'POST' })).status, 401);
      assert.equal((await fetch(`${base}/product/${id}/like`, { method: 'DELETE' })).status, 401);
      assert.equal((await fetch(`${base}/product/${id}/like`, { method: 'POST', headers: { cookie: 'accessToken=invalid' } })).status, 401);
      assert.equal((await fetch(`${base}/product/bad/like`, { method: 'POST', headers: auth })).status, 400);
      await service.unlikeProduct(ids[0], id);
      const response = await fetch(`${base}/product/${id}/like`, { method: 'POST', headers: auth, body: JSON.stringify({ memberId: ids[1].toString(), productLikes: 999 }) });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).result.isLiked, true);
      assert.equal(await Like.countDocuments({ memberId: ids[0], likeRefId: productId }), 1);
      const list = await fetch(`${base}/product/all?order=productName&limit=10&page=1`, { headers: auth });
      assert.equal(list.status, 200); assert.equal((await list.json()).products[0].isLiked, true);
      const anonymous = await fetch(`${base}/product/${id}`);
      assert.equal(anonymous.status, 200); assert.equal((await anonymous.json()).result.isLiked, false);
      const detail = await fetch(`${base}/product/${id}`, { headers: auth });
      assert.equal(detail.status, 200); assert.equal((await detail.json()).result.isLiked, true);
      const del = await fetch(`${base}/product/${id}/like`, { method: 'DELETE', headers: auth });
      assert.equal(del.status, 200); assert.equal((await del.json()).result.isLiked, false);
      await service.likeProduct(ids[0], id);
    } finally { await new Promise(resolve => server.close(resolve)); }
  });
  await t.test('status and persistence across service instances', async () => {
    service = new ProductService();
    assert.equal((await service.getProduct(ids[0], id)).isLiked, true);
    await Product.updateOne({ _id: productId }, { $set: { productStatus: ProductStatus.PAUSE } });
    await assert.rejects(service.likeProduct(ids[0], id), e => e.code === 404);
    await assert.rejects(service.getProduct(ids[0], id), e => e.code === 404);
    assert.equal((await service.unlikeProduct(ids[0], id)).isLiked, false);
  });
});
