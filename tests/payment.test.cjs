const {test}=require('node:test');
const assert=require('node:assert/strict');
const mongoose=require('mongoose');
const PaymentService=require('../src/model/Payment.service').default;
const {simulatePayment}=require('../src/libs/utils/demoPayment');
const Member=require('../src/schema/Member.model').default;
const Order=require('../src/schema/Order.model').default;
const Payment=require('../src/schema/Payment.model').default;
const Card=require('../src/schema/SavedPaymentMethod.model').default;
const member=new mongoose.Types.ObjectId(), order=new mongoose.Types.ObjectId();
const query=value=>({session(){return this},lean(){return this},exec:async()=>value});

test('all demo providers simulate success and failure',()=>{
  for(const method of ['CARD','PAYCO','KAKAO_PAY']) { assert.equal(simulatePayment(method,'SUCCESS'),'PAID');assert.equal(simulatePayment(method,'FAILURE'),'FAILED'); }
});
test('payment replays an existing attempt and rejects conflicting or unsafe input',async t=>{
  const {createHash}=require('crypto'), attemptHash=createHash('sha256').update(JSON.stringify({paymentMethod:'PAYCO',outcome:'SUCCESS',savedCardId:null,confirmedTotal:null})).digest('hex');
  const existing={_id:new mongoose.Types.ObjectId(),memberId:member,orderId:order,attemptHash,paymentAmount:12.34,paymentStatus:'PAID',paymentMode:'DEMO'};
  t.mock.method(mongoose,'startSession',async()=>({withTransaction:async f=>f(),endSession:async()=>{}}));
  t.mock.method(Member,'exists',()=>query({_id:member}));
  t.mock.method(Order,'findOne',()=>query({_id:order,memberId:member,orderStatus:'PROCESS',orderTotal:12.34,paymentId:existing._id}));
  let lookups=0; t.mock.method(Payment,'findById',()=>query(++lookups % 2 ? existing : null));
  const service=new PaymentService();
  const result=await service.confirm(String(member),String(order),{idempotencyKey:'attempt_001',paymentMethod:'PAYCO',outcome:'SUCCESS'});
  assert.equal(result.payment.paymentAmount,12.34);assert.equal(result.payment.paymentStatus,'PAID');
  await assert.rejects(service.confirm(String(member),String(order),{idempotencyKey:'attempt_001',paymentMethod:'CARD',outcome:'SUCCESS'}));
  await assert.rejects(service.confirm(String(member),String(order),{idempotencyKey:'attempt_001',paymentMethod:'PAYCO',outcome:'SUCCESS',paymentAmount:1}));
  await assert.rejects(service.confirm(String(member),String(order),{idempotencyKey:'attempt_001',paymentMethod:'OTHER',outcome:'SUCCESS'}));
});
test('card creation rejects card numbers and CVC before any write',async t=>{
  t.mock.method(Member,'exists',()=>query({_id:member}));
  let writes=0;t.mock.method(Card,'create',async()=>{writes++;});
  const service=new PaymentService(), safe={cardholderName:'Demo User',cardBrand:'VISA',cardLast4:'4242',expiryMonth:12,expiryYear:2030};
  await assert.rejects(service.save(String(member),{...safe,cardNumber:'4242424242424242'}));
  await assert.rejects(service.save(String(member),{...safe,cvv:'123'}));
  await assert.rejects(service.save(String(member),{...safe,cardLast4:'4242424242424242'}));
  assert.equal(writes,0);
});

test('normal confirmation defaults to success and failure injection requires explicit test mode', t=>{
  const service=new PaymentService();
  const oldMode=process.env.NODE_ENV, oldFlag=process.env.DEMO_PAYMENT_FAILURE_TESTS;
  t.after(()=>{if(oldMode===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldMode;if(oldFlag===undefined)delete process.env.DEMO_PAYMENT_FAILURE_TESTS;else process.env.DEMO_PAYMENT_FAILURE_TESTS=oldFlag;});
  process.env.NODE_ENV='production';process.env.DEMO_PAYMENT_FAILURE_TESTS='true';
  assert.doesNotThrow(()=>service.validateInput({paymentMethod:'PAYCO',idempotencyKey:'attempt_001'}));
  assert.throws(()=>service.validateInput({paymentMethod:'PAYCO',idempotencyKey:'attempt_001',outcome:'FAILURE'}));
  assert.throws(()=>service.validateInput({paymentMethod:'PAYCO',idempotencyKey:'attempt_001',paymentStatus:'PAID'}));
  process.env.NODE_ENV='test';delete process.env.DEMO_PAYMENT_FAILURE_TESTS;
  assert.throws(()=>service.validateInput({paymentMethod:'KAKAO_PAY',idempotencyKey:'attempt_002',outcome:'FAILURE'}));
  process.env.DEMO_PAYMENT_FAILURE_TESTS='true';
  assert.doesNotThrow(()=>service.validateInput({paymentMethod:'KAKAO_PAY',idempotencyKey:'attempt_002',outcome:'FAILURE'}));
});
