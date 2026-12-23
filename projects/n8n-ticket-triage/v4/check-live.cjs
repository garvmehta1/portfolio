'use strict';
// Run alongside Ticket Studio, published n8n and Ollama. Only our own synthetic
// ticket may be approved. Nothing is sent to an external recipient.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const policy = require('./policy.js');
const base = 'http://127.0.0.1:4173';
async function request(path, body) {
  const response = await fetch(base + '/api/tickets' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Origin: base, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(110000)
  });
  if (!response.ok) throw Error('Ticket Studio HTTP ' + response.status);
  return response.json();
}
async function check() {
  const message = '[V4 test ' + randomUUID() + '] I was charged twice for my subscription.';
  console.log('Checking Ticket Studio on port 4173...');
  const before = await request('');
  assert.equal(before.local, true);
  assert.ok(Array.isArray(before.tickets));
  console.log('Submitting one synthetic ticket through the live workflow...');
  const t = await request('', {message, mode:'live'});
  assert.match(t.id, /^[0-9a-f-]{36}$/);
  assert.ok(!before.tickets.some(row => row.id === t.id));
  assert.equal(t.message, message);
  console.log('Test ticket', t.id, t.mode, t.category, t.priority, t.status);
  if (t.mode !== 'local-ai' || !t.model) {
    throw Error((t.notice || 'Missing live model result.') + ' Check the published n8n webhook and ollama list. No approval performed.');
  }
  assert.ok(policy.categories.includes(t.model.category));
  assert.ok(['normal','high'].includes(t.model.priority));
  assert.equal(t.category,'billing');
  assert.equal(t.priority,'high');
  assert.equal(t.risk,'duplicate');
  assert.equal(t.status,'pending');
  assert.equal(t.requiresHumanReview,true);
  const expected = policy.classify(message).draft;
  assert.equal(t.draft,expected);
  console.log('Verified local model response and controlled duplicate-payment draft.');
  const reviewed = await request('/' + t.id + '/review', {status:'approved'});
  assert.equal(reviewed.id,t.id);
  assert.equal(reviewed.status,'approved');
  const saved = (await request('')).tickets.find(row => row.id === t.id);
  assert.equal(saved?.status,'approved');
  assert.equal(saved.draft,expected);
  assert.ok(saved.reviewedAt);
  console.log('PASS — live workflow, policy checks and recorded test approval. No message sent.');
}
check().catch(error => {
  console.error('FAIL —', error.message, error.cause?.code || '');
  if (error.cause?.code === 'ECONNREFUSED') console.error('Start node server.cjs in another Terminal tab.');
  process.exitCode = 1;
});
