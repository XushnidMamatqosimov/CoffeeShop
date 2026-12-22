const {test} = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const ProductModel = require('../src/schema/Product.model').default;
const OrderModel = require('../src/schema/Order.model').default;
const OrderItemModel = require('../src/schema/OrderItem.model').default;
const ProductService = require('../src/model/Product.service').default;
const OrderService = require('../src/model/Order.service').default;
const id = new mongoose.Types.ObjectId();
const variantId = new mongoose.Types.ObjectId();
const basic = { productName:'Latte', productCollection:'COFFEE' };
const variant = { _id:variantId, variantName:'Small Hot', variantSize:'SMALL', variantType:'Hot', variantPrice:3.5, variantCount:5, variantAvailable:true };

test('predefined options derive product stock without multiplying it', async t => {
  let saved;
  t.mock.method(ProductModel,'create',async payload => { saved=payload; return payload; });
  const service = new ProductService();
  await service.createNewProduct({...basic,productPrice:3.5,productCount:8,availableSizes:['SMALL','LARGE'],availableTypes:['HOT','ICE']});
  assert.equal(saved.productVariants.length,4); assert.equal(saved.productPrice,3.5); assert.equal(saved.productCount,8);
  assert.ok(saved.productVariants.every(v => v.variantCount === undefined));
  await assert.rejects(service.createNewProduct({...basic,productPrice:3.5,productCount:8,availableSizes:['SMALL','SMALL'],availableTypes:['HOT']}));
  await assert.rejects(service.createNewProduct({...basic,productPrice:3.5,productCount:8,productVariants:[variant]}));
});

test('order uses stored price and captures snapshot; ambiguous and excessive orders fail', async t => {
  const product={_id:id,productName:'Latte',productStatus:'PROSSESS',productPrice:3.5,productCount:5,productVariants:[variant]};
  t.mock.method(ProductModel,'findOne',()=>({lean:()=>({exec:async()=>product})}));
  t.mock.method(OrderModel,'findById',()=>({lean:()=>({exec:async()=>null})}));
  t.mock.method(mongoose,'startSession',async()=>({withTransaction:async fn=>fn(),endSession:async()=>{}}));
  let recorded, orderData;
  t.mock.method(OrderModel,'create',async ([value])=>{orderData=value;return [{...value,_id:new mongoose.Types.ObjectId()}]});
  t.mock.method(OrderItemModel,'insertMany',async items=>{recorded=items});
  const service=new OrderService(); const member={_id:new mongoose.Types.ObjectId()};
  await service.createOrder(member,{idempotencyKey:"checkout_test",orderType:"DINE_IN",items:[{productId:id,variantId,itemQuantity:2,itemPrice:0.01}]});
  assert.equal(orderData.orderTotal,7); assert.equal(recorded[0].itemPrice,3.5); assert.equal(recorded[0].variantName,'Small Hot'); assert.equal(recorded[0].productName,'Latte');
  await assert.rejects(service.createOrder(member,{idempotencyKey:"checkout_test",orderType:"DINE_IN",items:[{productId:id,variantId,itemQuantity:6}]}));
  product.productVariants.push({...variant,_id:new mongoose.Types.ObjectId(),variantSize:'LARGE'});
  await assert.rejects(service.createOrder(member,{idempotencyKey:"checkout_test",orderType:"DINE_IN",items:[{productId:id,itemQuantity:1}]}));
});

test('dine in and takeaway require an order type and have no delivery fee', async t => {
  const product={_id:id,productName:'Latte',productStatus:'PROSSESS',productPrice:3.5,productCount:5,productVariants:[variant]};
  t.mock.method(ProductModel,'findOne',()=>({lean:()=>({exec:async()=>product})}));
  t.mock.method(OrderModel,'findById',()=>({lean:()=>({exec:async()=>null})}));
  t.mock.method(mongoose,'startSession',async()=>({withTransaction:async fn=>fn(),endSession:async()=>{}}));
  let saved;
  t.mock.method(OrderModel,'create',async ([value])=>{saved=value;return [{...value,_id:new mongoose.Types.ObjectId()}]});
  t.mock.method(OrderItemModel,'insertMany',async()=>{});
  const service=new OrderService(), member={_id:new mongoose.Types.ObjectId()}, items=[{productId:id,variantId,itemQuantity:2}];
  for (const orderType of ['DINE_IN','TAKEAWAY']) {
    await service.createOrder(member,{idempotencyKey:"checkout_test",orderType,items});
    assert.equal(saved.orderType,orderType); assert.equal(saved.orderDelivery,0); assert.equal(saved.orderTotal,7);
  }
  await assert.rejects(service.createOrder(member,{items}));
  await assert.rejects(service.createOrder(member,{orderType:'DELIVERY',items}));
});
