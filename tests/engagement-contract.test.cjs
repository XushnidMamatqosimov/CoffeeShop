const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Product = require('../src/schema/Product.model').default;
const ProductService = require('../src/model/Product.service').default;
const id = new mongoose.Types.ObjectId();
const product = { _id: id, productName:'Legacy', productStatus:'PROSSESS', productCollection:'COFFEE', productPrice:4, productCount:1 };

test('new products have zero engagement counters', async () => {
  const item = new Product(product);
  await item.validate();
  assert.equal(item.productViews, 0);
  assert.equal(item.productLikes, 0);
});

test('guest list and detail return both counters for old documents with missing fields', async t => {
  t.mock.method(Product, 'findOne', () => ({ lean: () => ({ exec: async () => product }) }));
  t.mock.method(Product, 'aggregate', () => ({ exec: async () => [product] }));
  const service = new ProductService();
  const detail = await service.getProduct(null, String(id));
  const [list] = await service.getProducts({order:'productPrice',page:1,limit:10}, null);
  for (const result of [detail,list]) {
    assert.equal(result.productViews, 0);
    assert.equal(result.productLikes, 0);
    assert.equal(result.isLiked, false);
  }
  assert.equal(Object.hasOwn(product, 'productViews'), false);
  assert.equal(Object.hasOwn(product, 'productLikes'), false);
});

test('invalid stored counters are not silently presented as valid engagement', async t => {
  t.mock.method(Product, 'findOne', () => ({ lean: () => ({ exec: async () => ({ ...product, productViews:-1, productLikes:0 }) }) }));
  t.mock.method(Product, 'aggregate', () => ({ exec: async () => [{ ...product, productViews:0, productLikes:null }] }));
  const service = new ProductService();
  await assert.rejects(service.getProduct(null, String(id)), /reconciliation/);
  await assert.rejects(service.getProducts({order:'productPrice',page:1,limit:10}, null), /reconciliation/);
});
