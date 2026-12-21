const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

// This opt-in suite uses only a hard-coded temporary localhost replica set and database.
test('likes survive restarting an isolated HTTP server process', {skip: process.env.B18_ISOLATED_TEST !== 'true', timeout: 240000}, async t => {
  const mongoose = require('mongoose');
  const jwt = require('jsonwebtoken');
  const Product = require('../src/schema/Product.model').default;
  const Member = require('../src/schema/Member.model').default;
  const Like = require('../src/schema/Like.model').default;
  const View = require('../src/schema/Viwe.model').default;
  const uri = 'mongodb://127.0.0.1:27091/b18_isolated_restart?replicaSet=b18isolated';
  await mongoose.connect(uri, {serverSelectionTimeoutMS:5000, autoIndex:false, autoCreate:false});
  let child;
  t.after(async () => {
    if (child && child.exitCode === null) { child.kill('SIGTERM'); await once(child, 'exit'); }
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await mongoose.connection.dropDatabase();
  for (const model of [Product, Member, Like, View]) await model.createCollection();
  await Like.createIndexes(); await View.createIndexes();
  const memberId = new mongoose.Types.ObjectId(), productId = new mongoose.Types.ObjectId();
  await Member.collection.insertOne({_id:memberId, memberStatus:'ACTIVE'});
  await Product.collection.insertOne({_id:productId, productName:'Restart test', productCollection:'COFFEE', productStatus:'PROSSESS', productPrice:1, productCount:1, productViews:0, productLikes:0});
  const secret = 'isolated-restart-secret';
  const script = `
    const mongoose = require('mongoose');
    (async () => {
      await mongoose.connect(${JSON.stringify(uri)}, {serverSelectionTimeoutMS:5000, autoIndex:false, autoCreate:false});
      const app = require('./src/app').default;
      const server = app.listen(0, '127.0.0.1', () => process.send({port:server.address().port}));
      process.on('SIGTERM', () => server.close(async () => { await mongoose.disconnect(); process.exit(0); }));
    })().catch(error => { console.error(error); process.exit(1); });
  `;
  async function start() {
    child = spawn(process.execPath, ['-r','ts-node/register','-e',script], {
      cwd:process.cwd(), env:{...process.env, TS_NODE_COMPILER:'typescript6', B18_ENGAGEMENT_READY:'true', SECRET_TOKEN:secret, SESSION_SECRET:'isolated-session-secret', MONGO_URL:uri, NODE_ENV:'test', ALLOWED_ORIGINS:'http://localhost:5002'},
      stdio:['ignore','ignore','pipe','ipc']
    });
    let errorText = ''; child.stderr.on('data', chunk => { errorText += chunk; });
    return await new Promise((resolve,reject) => {
      child.once('message', message => resolve(message.port));
      child.once('error', reject);
      child.once('exit', code => reject(new Error(`Isolated server exited before startup (${code}): ${errorText}`)));
    });
  }
  async function stop() { const running = child; const exited = once(running, 'exit'); running.kill('SIGTERM'); await exited; child = undefined; }
  const cookie = `accessToken=${jwt.sign({_id:String(memberId)}, secret)}`;
  const port1 = await start();
  const endpoint = `http://127.0.0.1:${port1}/product/${productId}`;
  assert.equal((await fetch(`${endpoint}/like`, {method:'POST'})).status,403);
  assert.equal((await fetch(`${endpoint}/like`, {method:'POST', headers:{origin:'http://localhost:5002'}})).status,401);
  assert.equal((await fetch(endpoint, {headers:{cookie}})).status,403);
  assert.equal((await fetch(endpoint, {headers:{cookie,origin:'https://untrusted.example'}})).status,403);
  const liked = await fetch(`${endpoint}/like`, {method:'POST', headers:{cookie,origin:'http://localhost:5002'}});
  assert.equal(liked.status,200); assert.equal((await liked.json()).result.productLikes,1);
  assert.match(liked.headers.get('set-cookie'), /HttpOnly/i);

  await stop();
  const port2 = await start();
  const detail = await fetch(`http://127.0.0.1:${port2}/product/${productId}`, {headers:{cookie,origin:'http://localhost:5002'}});
  assert.equal(detail.status,200);
  const body = await detail.json(); assert.equal(body.result.isLiked,true); assert.equal(body.result.productLikes,1);
  assert.equal(await Like.countDocuments({memberId,likeRefId:productId}),1);
  await stop();
});
