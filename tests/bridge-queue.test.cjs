// Run with node --test tests/bridge-queue.test.cjs (no browser, provider or game needed).
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const html = readFileSync(join(__dirname, '../web/index.html'), 'utf8').replace(/\r\n/g, '\n');

// Exercise the bridge's actual top-level functions without starting its UI.
function load(names, globals) {
  for (const name of names) {
    const match = new RegExp('^(?:async )?function ' + name + '\\(', 'm').exec(html);
    assert.ok(match, name);
    const body = html.slice(match.index, html.indexOf('\n}', match.index) + 2);
    vm.runInNewContext(body, globals, { filename: name });
  }
  return globals;
}

function fixture() {
  let seq = 0, slot = 0;
  const stats = { executedByMonth: {} };
  const fields = { planGroups: [], planPending: [], planQueue: [], planSeq: 'plan_0' };
  const ctx = load([
    'planGroupActionSig', 'isDuplicateControlPlanGroup', 'isNationalPlanGroup', 'planGroupActorKey',
    'isPlayerDraftPlanGroup', 'planGroupPriority', 'planPendingInsert', 'recordPlanSeqSnapshot',
    'planEnqueue', 'onPlanDone'
  ], {
    dynamicFields: fields, gameState: { tag: 'SAR' }, PLAN_TAG_INDEX: { SAR: 3, SWI: 4, FRA: 5 },
    PLAN_SLOTS: 30, PLAN_PENDING_MAX: 90, planSeqLedger: {}, planSeqLen: {},
    _planGroupIdCounter: 0, executedGroupIds: new Set(), nextGidSlot: () => ++slot,
    nextPlanSeq: () => 'plan_' + (++seq), ensureCouncilStats: () => stats, gmNow: () => 12,
    isStoryCmdGroup: () => false, hasStoryInPlanQueue: () => false,
    sguiName: cmd => cmd, findMindActionRecord() {}, planMarkDropped() {}, councilSave() {},
    writeDynamicYml() {}, renderLiveDashboard() {}, pruneObsoletePlanQueue() {},
    ponteLogAppend: async () => {}
  });
  return { ctx, fields, stats };
}

function draft(quantity = 10, target = 3) {
  return ['event ai_sel.4', 'event ai_selo.' + target, 'sgui ai_sg_xqa_' + quantity, 'event ai_txch.11'];
}

test('pending offers keep the published sequence and promote player drafts first', () => {
  const { ctx, fields } = fixture();
  const full = Array.from({ length: 29 }, (_, n) => 'sgui action_' + n);
  const seq = ctx.planEnqueue(full);
  assert.equal(fields.planQueue.length, 30);
  const other = draft(10, 5), first = draft(), second = draft(20);
  for (const group of [other, first, draft(), second]) ctx.planEnqueue(group);
  assert.equal(fields.planSeq, seq);
  assert.deepEqual(fields.planPending, [first, second, other]);
  ctx.onPlanDone(seq);
  assert.deepEqual(Array.from(fields.planGroups), [first, second, other]);
  ctx.onPlanDone(seq);
  assert.equal(fields.planGroups.length, 3);
});

test('repeated domestic actions retain their in-flight game ID', () => {
  const { ctx, fields } = fixture();
  const order = ['event ai_sel.5', 'event ai_gov.7'];
  const seq = ctx.planEnqueue(order.slice());
  const group = fields.planGroups[0];
  ctx.planEnqueue(order.slice());
  assert.equal(fields.planSeq, seq);
  assert.equal(fields.planGroups[0], group);
  assert.equal(fields.planPending.length, 0);
});

test('late acknowledgements remove only the groups present in that publication', () => {
  const { ctx, fields, stats } = fixture();
  const a = draft(), b = draft(20);
  const seqA = ctx.planEnqueue(a);
  const seqAB = ctx.planEnqueue(b);
  ctx.planSeqLen.expired = a.length;
  ctx.onPlanDone('expired');
  assert.equal(fields.planGroups.length, 2);
  ctx.onPlanDone(seqA);
  assert.deepEqual(Array.from(fields.planGroups), [b]);
  ctx.onPlanDone(seqAB);
  assert.equal(stats.executedActions, 2);
});

test('a live snapshot survives ledger pruning and keeps its own group IDs', () => {
  const { ctx } = fixture();
  for (let i = 0; i < 40; i++) ctx.recordPlanSeqSnapshot('old_' + i);
  const gids = [5, 8];
  ctx.recordPlanSeqSnapshot('live_1', { len: 10, gids });
  gids.push(9);
  ctx.recordPlanSeqSnapshot('next');
  assert.deepEqual(ctx.planSeqLedger.live_1.gids, [5, 8]);
  assert.equal(ctx.planSeqLen.live_1, 10);
  assert.equal(Object.keys(ctx.planSeqLedger).length, 40);
});

test('a slow heartbeat cannot overwrite a newer notification', async () => {
  const delivered = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const dir = { getFileHandle: async () => ({
    createWritable: async () => ({
      async write(width) { this.width = width; if (width === 16) await gate; },
      async close() { delivered.push(this.width); }
    })
  }) };
  const ctx = load(['enqueueLiveGuiWrite', 'sigWriteImage'], {
    sigDirHandle: dir, sigN: 1, sigB: 0, councilSessionEpoch: 1,
    _liveGuiWriteQueue: Promise.resolve(), sigDdsBytes: width => width
  });
  const heartbeat = ctx.sigWriteImage();
  await new Promise(resolve => setImmediate(resolve));
  ctx.sigN = 2;
  const notification = ctx.sigWriteImage();
  await new Promise(resolve => setImmediate(resolve));
  release();
  assert.deepEqual(await Promise.all([heartbeat, notification]), [true, true]);
  assert.deepEqual(delivered, [16, 32]);
});

test('retrying a signal skips unchanged text and still checks the next language', async () => {
  const writes = [], notifications = [];
  const cached = { text: 'unchanged' };
  const changed = { text: 'old', async writeAtomic(data) {
    this.text = Buffer.from(data).toString();
    writes.push(this.text);
  } };
  const ctx = load(['writeSingleYml', 'sigYmlFlush'], {
    TextEncoder, councilSessionEpoch: 7, sigPausedNow: () => true, ymlWriteRunning: false,
    ymlWriteDirty: false, isYmlWriteBlockedByGame: () => false, userdirYmlTargets: null,
    resolveYmlWriteTargets: async () => [[cached, 'unchanged'], [changed, 'new']],
    buildDynamicYmlContent: text => text, readExistingYmlSafe: async file => file.text,
    mergePreservingUnknownYmlKeys: (_, text) => text, recordBridgeWriteSuccess() {},
    markBubblesSeenOnReload() {}, setTimeout: fn => notifications.push(fn)
  });
  assert.equal(await ctx.sigYmlFlush(7), true);
  assert.equal(await ctx.sigYmlFlush(7), true);
  assert.deepEqual(writes, ['new']);
  assert.equal(notifications.length, 0);
  assert.equal(await ctx.writeSingleYml(cached, 'unchanged', []), false);
  assert.equal(await ctx.sigYmlFlush(6), false);
});
