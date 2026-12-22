const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PassThrough, Readable } = require('node:stream');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function harness(post, enabled) {
    class TextPart {
        constructor(value) { this.value = value; }
    }
    class ToolCallPart {
        constructor(callId, name, input) { Object.assign(this, { callId, name, input }); }
    }
    class CancellationError extends Error {}
    const vscode = {
        LanguageModelTextPart: TextPart,
        LanguageModelToolCallPart: ToolCallPart,
        LanguageModelToolResultPart: class {},
        LanguageModelChatMessageRole: { Assistant: 2 },
        CancellationError
    };
    const modules = {};
    function load(name) {
        if (modules[name]) return modules[name];
        const source = fs.readFileSync(path.join(__dirname, '..', 'src', `${name}.ts`), 'utf8');
        const output = ts.transpileModule(source, {
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
        }).outputText;
        const exports = {};
        modules[name] = exports;
        vm.runInNewContext(output, {
            exports, Buffer, AbortController,
            require: id => {
                if (id === 'vscode') return vscode;
                if (id === 'axios') return { __esModule: true, default: { post, isAxiosError: () => false } };
                if (id === './chatStreaming') return load('chatStreaming');
                if (id === './authManager') return {
                    AuthManager: class { async getIdToken() { return 'token'; } }
                };
                return require(id);
            }
        });
        return exports;
    }
    let callback;
    let disposed = false;
    const token = {
        isCancellationRequested: false,
        onCancellationRequested(fn) {
            callback = fn;
            return { dispose() { disposed = true; } };
        }
    };
    return {
        provider: new (load('modelProvider').CustomModelProvider)({}, 'tenant', 'client', 262144, enabled, 7000),
        token, vscode,
        cancel() { token.isCancellationRequested = true; callback(); },
        disposed: () => disposed
    };
}

const event = value => `data: ${JSON.stringify(value)}\r\n\r\n`;
const done = 'data: [DONE]\r\n\r\n';
const delta = (content, finish_reason = null) => ({ choices: [{ index: 0, delta: { content }, finish_reason }] });

test('streams text incrementally, including split UTF-8 bytes and the final stop chunk', async () => {
    const stream = new PassThrough();
    let request;
    const h = harness(async (_url, body, config) => {
        request = { body, config };
        return { headers: { 'content-type': 'text/event-stream; charset=utf-8' }, data: stream };
    }, true);
    const parts = [];
    let first;
    const firstReport = new Promise(resolve => { first = resolve; });
    const response = h.provider.provideLanguageModelChatResponse({}, [], {}, {
        report(part) { parts.push(part.value); first(); }
    }, h.token);
    const bytes = Buffer.from(event(delta('')) + event(delta('は')));
    for (const byte of bytes) stream.write(Buffer.from([byte]));
    await firstReport;
    assert.deepEqual(parts, ['は']);
    stream.end(event(delta('じめまして！', 'stop')) + done);
    assert.equal(await response, undefined);
    assert.deepEqual(parts, ['は', 'じめまして！']);
    assert.equal(request.body.stream, true);
    assert.equal(request.body.max_tokens, 7000);
    assert.equal(request.config.responseType, 'stream');
    assert.equal(h.disposed(), true);
});

test('preserves the non-streaming response path', async () => {
    let request;
    const h = harness(async (_url, body, config) => {
        request = { body, config };
        return { data: { choices: [{ message: { content: 'complete' } }] } };
    }, false);
    const parts = [];
    const response = await h.provider.provideLanguageModelChatResponse({}, [], {}, {
        report(part) { parts.push(part.value); }
    }, h.token);
    assert.equal(response.text, 'complete');
    assert.deepEqual(parts, ['complete']);
    assert.equal(request.body.stream, false);
    assert.equal(request.body.max_tokens, 7000);
    assert.equal(request.config.responseType, undefined);
});

test('reports tool calls assembled from streaming deltas', async () => {
    const body = event({ choices: [{ index: 0, delta: {
        tool_calls: [{ index: 0, id: 'call', function: { name: 'lookup', arguments: '{"key":' } }]
    } }] }) + event({ choices: [{ index: 0, delta: {
        tool_calls: [{ index: 0, function: { arguments: '"value"}' } }]
    } }] }) + done;
    const h = harness(async () => ({
        headers: { 'content-type': 'text/event-stream' }, data: Readable.from([Buffer.from(body)])
    }), true);
    const parts = [];
    await h.provider.provideLanguageModelChatResponse({}, [], {}, { report: part => parts.push(part) }, h.token);
    assert.equal(parts.length, 1);
    assert.equal(parts[0].callId, 'call');
    assert.equal(parts[0].name, 'lookup');
    assert.equal(parts[0].input.key, 'value');
});

test('surfaces invalid and truncated streaming responses', async () => {
    for (const [body, contentType, message] of [
        ['{}', 'application/json', /Expected an OpenAI-compatible event stream/],
        [event(delta('partial')), 'text/event-stream', /before \[DONE\]/]
    ]) {
        const h = harness(async () => ({
            headers: { 'content-type': contentType }, data: Readable.from([Buffer.from(body)])
        }), true);
        await assert.rejects(h.provider.provideLanguageModelChatResponse({}, [], {}, { report() {} }, h.token), message);
        assert.equal(h.disposed(), true);
    }
});

test('cancellation aborts an active stream and disposes its listener', async () => {
    const stream = new PassThrough();
    let started;
    const ready = new Promise(resolve => { started = resolve; });
    const h = harness(async (_url, _body, config) => {
        config.signal.addEventListener('abort', () => stream.destroy(new Error('aborted')));
        started();
        return { headers: { 'content-type': 'text/event-stream' }, data: stream };
    }, true);
    const response = h.provider.provideLanguageModelChatResponse({}, [], {}, { report() {} }, h.token);
    await ready;
    h.cancel();
    await assert.rejects(response, h.vscode.CancellationError);
    assert.equal(h.disposed(), true);
});