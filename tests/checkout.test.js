import test from 'node:test';
import assert from 'node:assert/strict';
import checkout from '../api/checkout.js';
import health from '../api/health.js';

function invoke(handler, method, body) {
  const result = { status: 200, headers: {}, body: null };
  const res = {
    setHeader(key, value) { result.headers[key] = value; },
    status(code) { result.status = code; return this; },
    json(value) { result.body = value; return this; },
  };
  handler({ method, body }, res);
  return result;
}
const single = {"id":"single-cucumber","type":"single","flavours":["cucumber","cucumber","cucumber","cucumber","cucumber","cucumber","cucumber","cucumber","cucumber","cucumber","cucumber","cucumber"],"quantity":2};
const mixed = {"id":"mixed-example","type":"mixed","flavours":["rhubarb","passion","indigo","cucumber","rhubarb","passion","indigo","cucumber","rhubarb","passion","indigo","cucumber"],"quantity":1};

test('demo checkout computes 36 cans / EUR 79.40 server-side', () => {
  const result = invoke(checkout, 'POST', { items: [single, mixed] });
  assert.equal(result.status, 200);
  assert.equal(result.body.demo, true);
  assert.equal(result.body.totalCans, 36);
  assert.equal(result.body.subtotalCents, 7400);
  assert.equal(result.body.depositCents, 540);
  assert.equal(result.body.totalCents, 7940);
});
test('single and custom packs retain prices', () => {
  assert.equal(invoke(checkout, 'POST', { items: [{ ...single, quantity: 1 }] }).body.totalCents, 2580);
  assert.equal(invoke(checkout, 'POST', JSON.stringify({ items: [mixed] })).body.totalCents, 2780);
});
test('invalid carts are rejected and GET cannot checkout', () => {
  for (const body of [{items: []}, {items:[{...mixed,quantity:0}]}, {items:[{...mixed,flavours:['rhubarb']}]}, {items:[{...mixed,type:'single'}]}, {items:[{...mixed,flavours:Array(12).fill('invalid')}]}, '{']) {
    assert.equal(invoke(checkout, 'POST', body).status, 400);
  }
  assert.equal(invoke(checkout, 'GET', null).status, 405);
});
test('health endpoint', () => assert.equal(invoke(health, 'GET', null).body.status, 'ok'));
