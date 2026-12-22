const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
test('isolated checkout, retry, atomic stock and points', {skip:process.env.B211_ISOLATED_TEST !== 'true' && process.env.B212_ISOLATED_TEST !== 'true',timeout:240000}, async t=>{
  const uri=process.env.B212_ISOLATED_TEST === 'true' ? 'mongodb://127.0.0.1:27123/b212_isolated?replicaSet=b212isolated' : 'mongodb://127.0.0.1:27122/b211_isolated?replicaSet=b211isolated';
  await mongoose.connect(uri,{serverSelectionTimeoutMS:5000,autoIndex:false,autoCreate:false});
  t.after(async()=>{await mongoose.connection.dropDatabase();await mongoose.disconnect()});
  await mongoose.connection.dropDatabase();
  const Member=require('../src/schema/Member.model').default,Product=require('../src/schema/Product.model').default,Order=require('../src/schema/Order.model').default,Item=require('../src/schema/OrderItem.model').default,Payment=require('../src/schema/Payment.model').default,Card=require('../src/schema/SavedPaymentMethod.model').default;
  const OrderService=require('../src/model/Order.service').default,PaymentService=require('../src/model/Payment.service').default;
  for(const model of [Member,Product,Order,Item,Payment,Card]) await model.createCollection();
  const member=new mongoose.Types.ObjectId(), other=new mongoose.Types.ObjectId(), product=new mongoose.Types.ObjectId(), variant=new mongoose.Types.ObjectId();
  await Member.collection.insertMany([{_id:member,memberStatus:'ACTIVE',memberType:'USER',memberPoints:0},{_id:other,memberStatus:'ACTIVE',memberType:'USER',memberPoints:0}]);
  await Product.collection.insertOne({_id:product,productName:'Demo',productStatus:'PROSSESS',productCollection:'COFFEE',productPrice:4,productCount:10,productInventoryMode:'SHARED',productVariants:[{_id:variant,variantName:'Small / Hot',variantSize:'SMALL',variantType:'HOT',variantPrice:4,variantAvailable:true}]});
  process.env.NODE_ENV='test'; process.env.DEMO_PAYMENT_FAILURE_TESTS='true';
  const orders=new OrderService(), payments=new PaymentService(), user={_id:member}, input={idempotencyKey:'checkout_001',orderType:'DINE_IN',items:[{productId:product,variantId:variant,itemQuantity:2}]};
  const original=await orders.createOrder(user,input), duplicate=await orders.createOrder(user,{...input,items:[{itemQuantity:2,variantId:variant,productId:product}]});
  assert.equal(String(original._id),String(duplicate._id)); assert.equal(await Order.countDocuments({memberId:member}),1);
  await assert.rejects(orders.createOrder(user,{...input,orderType:'TAKEAWAY'}),e=>e.code===409);
  const checkoutRace={...input,idempotencyKey:'checkout_race'};
  const [raceA,raceB]=await Promise.all([orders.createOrder(user,checkoutRace),orders.createOrder(user,checkoutRace)]);
  assert.equal(String(raceA._id),String(raceB._id)); assert.equal(await Order.countDocuments({_id:raceA._id}),1);
  const failed=await payments.confirm(String(member),String(original._id),{idempotencyKey:'attempt_001',paymentMethod:'PAYCO',outcome:'FAILURE'});
  assert.equal(failed.payment.paymentStatus,'FAILED');assert.equal(failed.order.orderStatus,'PAUSE');assert.equal((await Product.collection.findOne({_id:product})).productCount,10);
  const data={idempotencyKey:'attempt_002',paymentMethod:'KAKAO_PAY',outcome:'SUCCESS'};
  const results=await Promise.all([payments.confirm(String(member),String(original._id),data),payments.confirm(String(member),String(original._id),data)]);
  assert.equal(String(results[0].payment._id),String(results[1].payment._id));assert.equal(results[0].order.orderStatus,'PROCESS');
  assert.equal((await Product.collection.findOne({_id:product})).productCount,8);assert.equal((await Member.collection.findOne({_id:member})).memberPoints,1);assert.equal(await Payment.countDocuments({orderId:original._id}),2);
  assert.equal((await payments.get(String(member),String(original._id))).payment.paymentStatus,'PAID');
  await assert.rejects(payments.confirm(String(member),String(original._id),{...data,paymentMethod:'CARD'}),e=>e.code===409);
  await assert.rejects(payments.confirm(String(other),String(original._id),data));
  await assert.rejects(orders.updateOrder(user,{orderId:String(original._id),orderStatus:'PROCESS'}));
  assert.equal((await orders.updateOrder(user,{orderId:String(original._id),orderStatus:'FINISH'})).orderStatus,'FINISH');
  assert.equal((await payments.confirm(String(member),String(original._id),data)).payment.paymentStatus,'PAID');
  await assert.rejects(payments.confirm(String(member),String(original._id),{...data,idempotencyKey:'another_attempt'}));
  const next=await orders.createOrder(user,{...input,idempotencyKey:'checkout_002',orderType:'TAKEAWAY'});
  await assert.rejects(payments.confirm(String(member),String(next._id),data),e=>e.code===409);
  await Product.collection.updateOne({_id:product},{$set:{'productVariants.0.variantPrice':5,productPrice:5}});
  await assert.rejects(payments.confirm(String(member),String(next._id),{idempotencyKey:'attempt_003',paymentMethod:'CARD',outcome:'SUCCESS'}),e=>e.code===409&&e.currentTotal===10);
  const confirmed=await payments.confirm(String(member),String(next._id),{idempotencyKey:'attempt_003',paymentMethod:'CARD',outcome:'SUCCESS',confirmedTotal:10});
  assert.equal(confirmed.payment.paymentAmount,10);assert.equal((await Product.collection.findOne({_id:product})).productCount,6);assert.equal((await Member.collection.findOne({_id:member})).memberPoints,2);
  const rollbackOrder=await orders.createOrder(user,{...input,idempotencyKey:'checkout_003'});
  const originalUpdate=Product.updateOne;
  Product.updateOne=function(){throw new Error('injected inventory failure')};
  try { await assert.rejects(payments.confirm(String(member),String(rollbackOrder._id),{idempotencyKey:'attempt_004',paymentMethod:'CARD',outcome:'SUCCESS'}),/injected inventory failure/); }
  finally { Product.updateOne=originalUpdate; }
  assert.equal((await Order.collection.findOne({_id:rollbackOrder._id})).orderStatus,'PAUSE'); assert.equal(await Payment.countDocuments({orderId:rollbackOrder._id}),0);
  assert.equal((await Product.collection.findOne({_id:product})).productCount,6);assert.equal((await Member.collection.findOne({_id:member})).memberPoints,2);
  await assert.rejects(orders.updateOrder(user,{orderId:String(rollbackOrder._id),orderStatus:'PROCESS'}));
  const foreignCard=await payments.save(String(other),{cardholderName:'Demo User',cardBrand:'VISA',cardLast4:'4242',expiryMonth:12,expiryYear:2030});
  await assert.rejects(payments.confirm(String(member),String(rollbackOrder._id),{idempotencyKey:'attempt_005',paymentMethod:'CARD',outcome:'SUCCESS',savedCardId:String(foreignCard._id)}));
  await payments.setDefault(String(other),String(foreignCard._id)); assert.equal((await payments.list(String(other)))[0].isDefault,true);
  await payments.remove(String(other),String(foreignCard._id)); assert.equal((await payments.list(String(other))).length,0);
  for(const method of ['CARD','PAYCO','KAKAO_PAY']) for(const outcome of ['SUCCESS','FAILURE']) {
    const current=await orders.createOrder(user,{idempotencyKey:`checkout_${method}_${outcome}`,orderType:'DINE_IN',items:[{productId:product,variantId:variant,itemQuantity:1}]});
    const result=await payments.confirm(String(member),String(current._id),{idempotencyKey:`attempt_${method}_${outcome}`,paymentMethod:method,...(outcome==='FAILURE'?{outcome}: {})});
    assert.equal(result.payment.paymentStatus,outcome==='SUCCESS'?'PAID':'FAILED');assert.equal(result.order.orderStatus,outcome==='SUCCESS'?'PROCESS':'PAUSE');
  }
  const legacyProduct=new mongoose.Types.ObjectId(), legacyVariant=new mongoose.Types.ObjectId(), legacyOther=new mongoose.Types.ObjectId();
  await Product.collection.insertOne({_id:legacyProduct,productName:'Legacy demo',productStatus:'PROSSESS',productCollection:'COFFEE',productPrice:2,productCount:7,productVariants:[{_id:legacyVariant,variantName:'Small',variantSize:'SMALL',variantType:'HOT',variantPrice:2,variantCount:4,variantAvailable:true},{_id:legacyOther,variantName:'Large',variantSize:'LARGE',variantType:'HOT',variantPrice:3,variantCount:3,variantAvailable:true}]});
  const legacyOrder=await orders.createOrder(user,{idempotencyKey:'legacy_order_1',orderType:'DINE_IN',items:[{productId:legacyProduct,variantId:legacyVariant,itemQuantity:2}]});
  await payments.confirm(String(member),String(legacyOrder._id),{idempotencyKey:'legacy_payment_1',paymentMethod:'CARD',outcome:'SUCCESS'});
  const remaining=await Product.collection.findOne({_id:legacyProduct});assert.equal(remaining.productCount,5);assert.equal(remaining.productVariants[0].variantCount,2);assert.equal(remaining.productVariants[1].variantCount,3);
  const pendingOrder=await orders.createOrder(user,{idempotencyKey:'checkout_pending',orderType:'DINE_IN',items:[{productId:product,variantId:variant,itemQuantity:1}]});
  const {createHash}=require('crypto'), pendingKey='attempt_pending', pendingId=new mongoose.Types.ObjectId(createHash('sha256').update(`payment:${pendingOrder._id}:${pendingKey}`).digest('hex').slice(0,24));
  const pendingHash=createHash('sha256').update(JSON.stringify({paymentMethod:'CARD',outcome:'SUCCESS',savedCardId:null,confirmedTotal:null})).digest('hex');
  await Payment.collection.insertOne({_id:pendingId,attemptHash:pendingHash,memberId:member,orderId:pendingOrder._id,paymentMethod:'CARD',paymentStatus:'PENDING',paymentAmount:5,paymentCurrency:'USD',paymentReference:'DEMO-pending',paymentMode:'DEMO'});
  await Order.collection.updateOne({_id:pendingOrder._id},{$set:{paymentId:pendingId}});
  const recovered=await payments.confirm(String(member),String(pendingOrder._id),{idempotencyKey:pendingKey,paymentMethod:'CARD',outcome:'SUCCESS'});
  assert.equal(recovered.payment.paymentStatus,'PAID');assert.equal(recovered.payment.paymentReference,'DEMO-pending');assert.equal(recovered.order.orderStatus,'PROCESS');
  assert.equal(await Payment.countDocuments({orderId:pendingOrder._id}),1);
  process.env.SECRET_TOKEN='isolated-checkout-secret';
  const express=require('express'),jwt=require('jsonwebtoken'); const app=express();app.use(express.json());app.use(require('cookie-parser')());app.use(require('../src/router').default);
  const server=await new Promise(resolve=>{const instance=app.listen(0,'127.0.0.1',()=>resolve(instance))});
  try {
    const token=jwt.sign({_id:String(member)},process.env.SECRET_TOKEN), checkout={idempotencyKey:'checkout_http_1',orderType:'TAKEAWAY',items:[{productId:String(product),variantId:String(variant),itemQuantity:1}],payment:{paymentMethod:'PAYCO',outcome:'SUCCESS'}};
    const response=await fetch(`http://127.0.0.1:${server.address().port}/order/checkout`,{method:'POST',headers:{'content-type':'application/json',cookie:`accessToken=${token}`},body:JSON.stringify(checkout)});
    assert.equal(response.status,200);const body=await response.json();assert.equal(body.payment.paymentStatus,'PAID');assert.equal(body.order.orderStatus,'PROCESS');
    const replay=await fetch(`http://127.0.0.1:${server.address().port}/order/checkout`,{method:'POST',headers:{'content-type':'application/json',cookie:`accessToken=${token}`},body:JSON.stringify(checkout)});
    assert.equal(replay.status,200);assert.equal(String((await replay.json()).order._id),String(body.order._id));
  } finally { await new Promise(resolve=>server.close(resolve)); }
  await mongoose.disconnect(); await mongoose.connect(uri,{serverSelectionTimeoutMS:5000,autoIndex:false,autoCreate:false});
  assert.equal((await new PaymentService().get(String(member),String(original._id))).payment.paymentStatus,'PAID');

});
