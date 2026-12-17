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
  t.mock.method(mongoose,'startSession',async()=>({withTransaction:async fn=>fn(),endSession:async()=>{}}));
  let recorded, orderData;
  t.mock.method(OrderModel,'create',async ([value])=>{orderData=value;return [{...value,_id:new mongoose.Types.ObjectId()}]});
  t.mock.method(OrderItemModel,'insertMany',async items=>{recorded=items});
  const service=new OrderService(); const member={_id:new mongoose.Types.ObjectId()};
  await service.createOrder(member,[{productId:id,variantId,itemQuantity:2,itemPrice:0.01}]);
  assert.equal(orderData.orderTotal,12); assert.equal(recorded[0].itemPrice,3.5); assert.equal(recorded[0].variantName,'Small Hot'); assert.equal(recorded[0].productName,'Latte');
  await assert.rejects(service.createOrder(member,[{productId:id,variantId,itemQuantity:6}]));
  product.productVariants.push({...variant,_id:new mongoose.Types.ObjectId(),variantSize:'LARGE'});
  await assert.rejects(service.createOrder(member,[{productId:id,itemQuantity:1}]));
});
