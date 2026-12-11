// Run with: node scripts/test-chat-navigation.cjs (no additional test dependency).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTypeScript(relativePath) {
  const filename = path.resolve(__dirname, '..', relativePath);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
  }).outputText;
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = module.paths;
  loaded._compile(compiled, filename);
  return loaded.exports;
}

async function main() {
  const { createRetainedStateStore } = loadTypeScript('lib/retained-state.ts');
  const { apiPostStream } = loadTypeScript('lib/api.ts');
  const runtime = createRetainedStateStore();
  const messages = runtime.cell('messages', []);
  const loading = runtime.cell('loading', false);
  const conversation = runtime.cell('selectedConversationId', 'conversation-b');
  const controller = runtime.ref('streamAbort', new AbortController());
  let updates = 0;
  const unsubscribe = messages.subscribe(() => { updates += 1; });
  let stream;
  const originalFetch = global.fetch;
  global.fetch = async (_url, options) => {
    assert.equal(JSON.parse(options.body).conversation_id, 'conversation-b');
    assert.equal(options.signal, controller.current.signal);
    return new Response(new ReadableStream({ start(value) { stream = value; } }));
  };
  const emit = (event, data) => stream.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
  try {
    loading.setState(true);
    const running = apiPostStream('/api/chat/stream', { conversation_id: conversation.getSnapshot() }, (event, data) => {
      if (event === 'delta') messages.setState((items) => [...items, data.content]);
      if (event === 'final') messages.setState([data.answer]);
    }, { signal: controller.current.signal }).finally(() => loading.setState(false));
    await Promise.resolve();
    emit('delta', { content: '1. 查看 CI 失败日志。' });
    await new Promise(setImmediate);
    assert.equal(updates, 1);

    // Route unmount removes its subscription; the request still delivers events.
    unsubscribe();
    emit('delta', { content: '2. 定位失败测试。' });
    await new Promise(setImmediate);
    assert.equal(updates, 1);

    // A new route instance uses the same scope, pending text and abort handle.
    const returned = runtime.cell('messages', []);
    assert.deepEqual(returned.getSnapshot(), ['1. 查看 CI 失败日志。', '2. 定位失败测试。']);
    assert.equal(runtime.cell('loading', false).getSnapshot(), true);
    assert.equal(runtime.cell('selectedConversationId', '').getSnapshot(), 'conversation-b');
    assert.equal(runtime.ref('streamAbort', null), controller);
    const unsubscribeReturned = returned.subscribe(() => { updates += 1; });
    emit('final', { answer: '修复步骤：定位测试、修复断言、重新运行 CI。' });
    stream.close();
    await running;
    assert.deepEqual(returned.getSnapshot(), ['修复步骤：定位测试、修复断言、重新运行 CI。']);
    assert.equal(loading.getSnapshot(), false);
    assert.equal(updates, 2);
    unsubscribeReturned();

    // Independent root layouts/tabs do not share repository state or transcripts.
    assert.deepEqual(createRetainedStateStore().cell('messages', []).getSnapshot(), []);
    console.log('PASS: SSE continues without subscribers; remount restores text, scope, loading and abort control; independent roots remain isolated.');
  } finally {
    global.fetch = originalFetch;
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
