const {test} = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const {ProductSize,ProductType,ProductCollection} = require('../src/libs/enums/productEnum');
const {generateOptions,optionSummary} = require('../src/libs/utils/productOptions');
const ProductModel = require('../src/schema/Product.model').default;
const OrderModel = require('../src/schema/Order.model').default;
const OrderItemModel = require('../src/schema/OrderItem.model').default;
const OrderService = require('../src/model/Order.service').default;
const ProductService = require('../src/model/Product.service').default;
const id = new mongoose.Types.ObjectId();

test('predefined enums and option validation respect category rules', async () => {
  assert.deepEqual(Object.values(ProductSize),['SMALL','REGULAR','LARGE','STANDARD']);
  assert.deepEqual(Object.values(ProductType),['HOT','ICE']);
  const options = generateOptions('COFFEE',['SMALL','REGULAR','LARGE'],['HOT','ICE'],4);
  assert.equal(options.length,6); assert.equal(options[0].variantName,'Small / Hot');
  assert.throws(() => generateOptions('COFFEE',['SMALL','SMALL'],['HOT'],4));
  assert.throws(() => generateOptions('COFFEE',['NORMAL'],['HOT'],4));
  assert.throws(() => generateOptions('COFFEE',['SMALL'],['ICED'],4));
  assert.throws(() => generateOptions('TEA',['SMALL'],[],4));
  assert.throws(() => generateOptions('CAKE',['STANDARD'],['HOT'],4));
  const cake=generateOptions('CAKE',['STANDARD'],[],4); assert.equal(cake[0].variantName,'Standard size'); assert.equal(cake[0].variantType,undefined);
  const invalid = new ProductModel({productName:'Bad',productCollection:'CAKE',productPrice:4,productCount:1,productInventoryMode:'SHARED',productVariants:options});
  await assert.rejects(invalid.validate());
});

test('editing retains identifiers, retires removed options, and applies explicit prices', () => {
  const original=generateOptions('COFFEE',['SMALL','LARGE'],['HOT'],4,[],{'LARGE|HOT':5});
  const updated=generateOptions('COFFEE',['SMALL'],['HOT'],4.5,original);
  assert.equal(String(updated[0]._id),String(original[0]._id)); assert.equal(updated[0].variantPrice,4.5);
  assert.equal(updated[1].variantAvailable,false); assert.equal(String(updated[1]._id),String(original[1]._id)); assert.equal(updated[1].variantPrice,5);
  const restored=generateOptions('COFFEE',['SMALL','LARGE'],['HOT'],4.5,updated);
  assert.equal(restored[1].variantPrice,5); assert.equal(String(restored[1]._id),String(original[1]._id));
  const summary=optionSummary({productCollection:'COFFEE',productVariants:updated});
  assert.deepEqual(summary.availableSizes,['SMALL']); assert.deepEqual(summary.availableTypes,['HOT']);
});

test('existing B19 per-option stock is preserved and new combinations cannot be allocated automatically', async t => {
  const variants=generateOptions('COFFEE',['SMALL','LARGE'],['HOT'],4).map((v,i)=>({...v,variantCount:i+2}));
  const old={_id:id,productCollection:'COFFEE',productPrice:4,productCount:5,productVariants:variants};
  t.mock.method(ProductModel,'findById',()=>({lean:()=>({exec:async()=>old})})); let update;
  t.mock.method(ProductModel,'findOneAndUpdate',(_,value)=>({exec:async()=>{update=value.$set;return {...old,...update}}}));
  const service=new ProductService();
  await service.updateProduct(String(id),{availableSizes:['SMALL'],availableTypes:['HOT']});
  assert.equal(update.productCount,2); assert.equal(update.productVariants[1].variantCount,3); assert.equal(update.productVariants[1].variantAvailable,false);
  await assert.rejects(service.updateProduct(String(id),{availableSizes:['SMALL'],availableTypes:['HOT','ICE']}));
  await assert.rejects(service.updateProduct(String(id),{productCount:10}));
});

test('shared inventory applies across different selected options and price comes from stored option', async t => {
  const variants=generateOptions('COFFEE',['SMALL','LARGE'],['HOT'],4,[],{'LARGE|HOT':5});
  const product={_id:id,productName:'Latte',productStatus:'PROSSESS',productPrice:4,productCount:3,productInventoryMode:'SHARED',productVariants:variants};
  t.mock.method(ProductModel,'findOne',()=>({lean:()=>({exec:async()=>product})}));
  t.mock.method(OrderModel,'findById',()=>({lean:()=>({exec:async()=>null})}));
  t.mock.method(mongoose,'startSession',async()=>({withTransaction:async fn=>fn(),endSession:async()=>{}}));
  let order, items; t.mock.method(OrderModel,'create',async ([value])=>{order=value;return [{...value,_id:new mongoose.Types.ObjectId()}]});
  t.mock.method(OrderItemModel,'insertMany',async value=>{items=value});
  const service=new OrderService(), member={_id:new mongoose.Types.ObjectId()};
  await service.createOrder(member,{idempotencyKey:"checkout_test",orderType:"DINE_IN",items:[{productId:id,variantId:variants[0]._id,itemQuantity:1,itemPrice:0},{productId:id,variantId:variants[1]._id,itemQuantity:2,itemPrice:0}]});
  assert.equal(order.orderTotal,14); assert.equal(items[1].itemPrice,5); assert.equal(items[1].variantSize,'LARGE');
  await assert.rejects(service.createOrder(member,{idempotencyKey:"checkout_test",orderType:"DINE_IN",items:[{productId:id,variantId:variants[0]._id,itemQuantity:2},{productId:id,variantId:variants[1]._id,itemQuantity:2}]}));
});

test('customer product list adds derived options while retaining the response fields', async t => {
  const variants = generateOptions('TEA',['REGULAR','LARGE'],['ICE'],4);
  t.mock.method(ProductModel,'aggregate',()=>({exec:async()=>[{_id:id,productName:'Tea',productCollection:'TEA',productPrice:4,productCount:8,productVariants:variants}]}));
  const [product] = await new ProductService().getProducts({order:'productPrice',page:1,limit:10},null);
  assert.deepEqual(product.availableSizes,['REGULAR','LARGE']); assert.deepEqual(product.availableTypes,['ICE']);
  assert.equal(product.productCount,8); assert.equal(product.isLiked,false);
});

test('shared option edits reuse IDs and keep one inventory value', async t => {
  const variants=generateOptions('COFFEE',['SMALL'],['HOT'],4,[],{'SMALL|HOT':4.5});
  const old={_id:id,productName:'Latte',productCollection:'COFFEE',productInventoryMode:'SHARED',productBasePrice:4,productPrice:4.5,productCount:7,productVariants:variants};
  let update;
  t.mock.method(ProductModel,'findById',()=>({lean:()=>({exec:async()=>old})}));
  t.mock.method(ProductModel,'findOneAndUpdate',(_,value)=>({exec:async()=>{update=value.$set;return {...old,...update}}}));
  await new ProductService().updateProduct(String(id),{productPrice:5,productCount:7,availableSizes:['SMALL','LARGE'],availableTypes:['HOT'],optionPrices:{'SMALL|HOT':4.5}});
  assert.equal(String(update.productVariants[0]._id),String(variants[0]._id)); assert.equal(update.productVariants[0].variantPrice,4.5);
  assert.equal(update.productVariants[1].variantPrice,5); assert.equal(update.productCount,7); assert.ok(update.productVariants.every(v=>v.variantCount===undefined));
});
