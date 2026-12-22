const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function activate(settings = {}) {
    const errors = [];
    let provider;
    const vscode = {
        workspace: { getConfiguration: () => ({ get: (key, fallback) => settings[key] === undefined ? fallback : settings[key] }) },
        window: {
            showErrorMessage: message => errors.push(message),
            showWarningMessage() {}
        },
        lm: { registerLanguageModelChatProvider: (_id, value) => { provider = value; return {}; } }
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
            exports,
            console,
            require: id => {
                if (id === 'vscode') return vscode;
                if (id === './modelProvider') return load('modelProvider');
                if (id === './authManager') return { AuthManager: class {} };
                if (id === './chatStreaming') return {};
                return require(id);
            }
        });
        return exports;
    }
    load('extension').activate({ subscriptions: [] });
    return { provider, errors };
}

test('default context size reserves output tokens and ignores the former input setting', async () => {
    const config = require('../package.json').contributes.configuration.properties;
    const h = activate({ maxInputTokens: 123456 });
    const [info] = await h.provider.provideLanguageModelChatInformation({}, {});
    assert.equal(config['fujitsuGap.contextSize'].default, 131072);
    assert.equal(config['fujitsuGap.maxOutputTokens'].default, 4096);
    assert.equal(info.maxInputTokens, 126976);
    assert.equal(info.maxOutputTokens, 4096);
    assert.equal(h.errors.length, 0);
});

test('settings are individually editable in the intended order', () => {
    const properties = require('../package.json').contributes.configuration.properties;
    const expected = [
        ['fujitsuGap.tenantName', 'string'],
        ['fujitsuGap.clientId', 'string'],
        ['fujitsuGap.contextSize', 'integer'],
        ['fujitsuGap.maxOutputTokens', 'integer'],
        ['fujitsuGap.enableStreaming', 'boolean'],
        ['fujitsuGap.verboseLogging', 'boolean']
    ];
    assert.deepEqual(Object.keys(properties).sort(), expected.map(([key]) => key).sort());
    for (const [index, [key, type]] of expected.entries()) {
        assert.equal(properties[key].type, type);
        assert.equal(properties[key].order, index + 1);
    }
});

test('configured context and output sizes determine advertised limits', async () => {
    for (const [contextSize, maxOutputTokens, expectedInput] of [[32001, 32000, 1], [100000, 7000, 93000], [2, 1, 1]]) {
        const h = activate({ contextSize, maxOutputTokens });
        const [info] = await h.provider.provideLanguageModelChatInformation({}, {});
        assert.equal(info.maxInputTokens, expectedInput);
        assert.equal(info.maxOutputTokens, maxOutputTokens);
        assert.equal(h.errors.length, 0);
    }
});

test('invalid context or output sizes produce an error and do not register a provider', () => {
    for (const settings of [
        { contextSize: 0 }, { contextSize: 4096 }, { contextSize: 32000.5 },
        { contextSize: Number.MAX_SAFE_INTEGER + 1 }, { contextSize: '262144' }, { contextSize: null },
        { maxOutputTokens: 0 }, { maxOutputTokens: -1 }, { maxOutputTokens: 1.5 },
        { maxOutputTokens: 262144 }, { maxOutputTokens: Number.MAX_SAFE_INTEGER + 1 }
    ]) {
        const h = activate(settings);
        assert.equal(h.provider, undefined);
        assert.equal(h.errors.length, 1);
        assert.match(h.errors[0], /Context Size/);
    }
});
