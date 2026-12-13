'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');
var crypto = require('crypto');
var assert = require('assert');

var rootDir = path.resolve(__dirname, '..');

function loadScript(ctx, relPath) {
  var fullPath = path.join(rootDir, relPath);
  var code = fs.readFileSync(fullPath, 'utf8');
  vm.runInContext(code, ctx, { filename: fullPath });
}

function makeAppsScriptContext(mocks) {
  var logs = [];
  var sandbox = {
    console: console,
    Intl: Intl,
    Date: Date,
    JSON: JSON,
    Math: Math,
    Object: Object,
    Array: Array,
    String: String,
    Number: Number,
    Boolean: Boolean,
    RegExp: RegExp,
    Error: Error,
    encodeURIComponent: encodeURIComponent,
    decodeURIComponent: decodeURIComponent,
    Logger: {
      log: function (msg) { logs.push(String(msg)); }
    },
    Utilities: {
      Charset: { UTF_8: 'UTF_8' },
      DigestAlgorithm: { SHA_256: 'sha256', SHA_1: 'sha1' },
      computeDigest: function (alg, input) {
        var buf = typeof input === 'string'
          ? Buffer.from(input, 'utf8')
          : Buffer.from(input.map(function (b) { return b & 0xff; }));
        var digest = crypto.createHash(alg).update(buf).digest();
        return Array.prototype.map.call(digest, function (b) { return b > 127 ? b - 256 : b; });
      },
      newBlob: function (data, contentType, name) {
        var buf = Buffer.isBuffer(data)
          ? data
          : Array.isArray(data)
            ? Buffer.from(data.map(function (b) { return b & 0xff; }))
            : Buffer.from(String(data || ''), 'utf8');
        return {
          _buf: buf,
          _type: contentType || 'application/octet-stream',
          setDataFromString: function (str) {
            this._buf = Buffer.from(String(str || ''), 'utf8');
            return this;
          },
          getBytes: function () {
            return Array.prototype.map.call(this._buf, function (b) { return b > 127 ? b - 256 : b; });
          },
          getDataAsString: function () {
            return this._buf.toString('utf8');
          },
          getContentType: function () {
            return this._type;
          }
        };
      },
      base64Encode: function (bytes) {
        var buf = Buffer.from(bytes.map(function (b) { return b & 0xff; }));
        return buf.toString('base64');
      },
      base64Decode: function (b64) {
        var buf = Buffer.from(String(b64), 'base64');
        return Array.prototype.map.call(buf, function (b) { return b > 127 ? b - 256 : b; });
      }
    },
    MimeType: {
      GOOGLE_DOCS: 'application/vnd.google-apps.document'
    },
    DocumentApp: {
      ElementType: {
        PARAGRAPH: 'PARAGRAPH',
        LIST_ITEM: 'LIST_ITEM',
        TABLE: 'TABLE',
        HORIZONTAL_RULE: 'HORIZONTAL_RULE',
        TEXT: 'TEXT',
        INLINE_IMAGE: 'INLINE_IMAGE',
        EQUATION: 'EQUATION'
      },
      ParagraphHeading: {
        NORMAL: 'NORMAL',
        TITLE: 'TITLE',
        SUBTITLE: 'SUBTITLE',
        HEADING1: 'HEADING1',
        HEADING2: 'HEADING2',
        HEADING3: 'HEADING3',
        HEADING4: 'HEADING4',
        HEADING5: 'HEADING5',
        HEADING6: 'HEADING6'
      },
      openById: function (id) {
        return mocks.openDoc(id);
      }
    },
    DriveApp: {
      getFolderById: function (id) {
        return mocks.getFolder(id);
      }
    },
    PropertiesService: {
      getScriptProperties: function () {
        return {
          getProperty: function (k) { return mocks.props[k] || null; }
        };
      }
    },
    LockService: {
      getScriptLock: function () {
        return {
          tryLock: function () { return true; },
          releaseLock: function () {}
        };
      }
    },
    ScriptApp: {
      getProjectTriggers: function () { return mocks.triggers || []; },
      deleteTrigger: function () {},
      newTrigger: function () {
        return {
          timeBased: function () {
            return {
              everyMinutes: function () { return { create: function () {} }; }
            };
          }
        };
      }
    },
    UrlFetchApp: {
      fetch: function (url, options) {
        return mocks.fetch(url, options);
      }
    },
    _logs: logs
  };

  var ctx = vm.createContext(sandbox);
  loadScript(ctx, 'apps-script/Hash.gs');
  loadScript(ctx, 'apps-script/Util.gs');
  loadScript(ctx, 'apps-script/Render.gs');
  loadScript(ctx, 'apps-script/Docs.gs');
  loadScript(ctx, 'apps-script/GitHub.gs');
  loadScript(ctx, 'apps-script/Sync.gs');
  return ctx;
}

function makeTextEl(runs) {
  var fullText = runs.map(function (r) { return r.text; }).join('');
  var indices = [];
  var byOffset = {};
  var offset = 0;
  runs.forEach(function (r) {
    indices.push(offset);
    byOffset[offset] = r;
    offset += r.text.length;
  });
  return {
    getType: function () { return 'TEXT'; },
    asText: function () { return this; },
    getText: function () { return fullText; },
    getTextAttributeIndices: function () { return indices; },
    getFontFamily: function (i) { return (byOffset[i] && byOffset[i].font) || 'Arial'; },
    getLinkUrl: function (i) { return (byOffset[i] && byOffset[i].link) || null; },
    isBold: function (i) { return Boolean(byOffset[i] && byOffset[i].bold); },
    isItalic: function (i) { return Boolean(byOffset[i] && byOffset[i].italic); },
    isStrikethrough: function (i) { return Boolean(byOffset[i] && byOffset[i].strike); }
  };
}

function makeImageEl(bytesArr, mime, alt) {
  return {
    getType: function () { return 'INLINE_IMAGE'; },
    asInlineImage: function () { return this; },
    getBlob: function () {
      return {
        getBytes: function () { return bytesArr.slice(); },
        getContentType: function () { return mime; }
      };
    },
    getAltDescription: function () { return alt || ''; },
    getAltTitle: function () { return ''; }
  };
}

function makeParagraph(heading, indent, children) {
  return {
    getType: function () { return 'PARAGRAPH'; },
    asParagraph: function () { return this; },
    getHeading: function () { return heading || 'NORMAL'; },
    getIndentStart: function () { return indent || 0; },
    getNumChildren: function () { return children.length; },
    getChild: function (i) { return children[i]; }
  };
}

function makeListItem(level, glyph, children) {
  return {
    getType: function () { return 'LIST_ITEM'; },
    asListItem: function () { return this; },
    getNestingLevel: function () { return level; },
    getGlyphType: function () { return glyph; },
    getNumChildren: function () { return children.length; },
    getChild: function (i) { return children[i]; }
  };
}

function makeDocBody(elements) {
  function textOf(el) {
    if (el.getType() === 'PARAGRAPH' || el.getType() === 'LIST_ITEM') {
      var s = [];
      for (var i = 0; i < el.getNumChildren(); i++) {
        var c = el.getChild(i);
        if (c.getType() === 'TEXT') s.push(c.getText());
      }
      return s.join('');
    }
    return '';
  }
  return {
    getText: function () { return elements.map(textOf).filter(Boolean).join('\n'); },
    getNumChildren: function () { return elements.length; },
    getChild: function (i) { return elements[i]; }
  };
}

function createInMemoryGitHubRepo(initialFiles) {
  var files = Object.assign({}, initialFiles);
  var blobs = {};
  var commits = 0;
  var headCommit = 'commit-0';
  var headTree = 'tree-0';

  function gitSha(buf) {
    var header = Buffer.from('blob ' + buf.length + '\0', 'utf8');
    return crypto.createHash('sha1').update(Buffer.concat([header, buf])).digest('hex');
  }

  return {
    files: files,
    getCommitCount: function () { return commits; },
    fetch: function (url, options) {
      var method = String((options && options.method) || 'get').toLowerCase();
      var prefix = 'https://api.github.com/repos/owner/repo';
      var rel = url.slice(prefix.length);

      function resp(code, obj) {
        return {
          getResponseCode: function () { return code; },
          getContentText: function () { return obj == null ? '' : JSON.stringify(obj); }
        };
      }

      if (method === 'get' && rel.indexOf('/contents/') === 0) {
        var qIdx = rel.indexOf('?');
        var p = decodeURIComponent(rel.slice('/contents/'.length, qIdx === -1 ? rel.length : qIdx));
        if (!Object.prototype.hasOwnProperty.call(files, p)) return resp(404, { message: 'Not Found' });
        return resp(200, { content: files[p].toString('base64') });
      }
      if (method === 'get' && rel.indexOf('/git/ref/heads/') === 0) {
        return resp(200, { object: { sha: headCommit } });
      }
      if (method === 'get' && rel.indexOf('/git/commits/') === 0) {
        return resp(200, { tree: { sha: headTree } });
      }
      if (method === 'get' && rel.indexOf('/git/trees/') === 0) {
        var tree = Object.keys(files).map(function (p) {
          return { path: p, type: 'blob', sha: gitSha(files[p]) };
        });
        return resp(200, { tree: tree });
      }
      if (method === 'post' && rel === '/git/blobs') {
        var body = JSON.parse(options.payload);
        var buf = body.encoding === 'base64'
          ? Buffer.from(body.content, 'base64')
          : Buffer.from(body.content, 'utf8');
        var sha = gitSha(buf);
        blobs[sha] = buf;
        return resp(201, { sha: sha });
      }
      if (method === 'post' && rel === '/git/trees') {
        var treeReq = JSON.parse(options.payload);
        treeReq.tree.forEach(function (entry) {
          if (entry.sha === null) {
            delete files[entry.path];
          } else {
            files[entry.path] = blobs[entry.sha];
          }
        });
        headTree = 'tree-' + (++commits);
        return resp(201, { sha: headTree });
      }
      if (method === 'post' && rel === '/git/commits') {
        headCommit = 'commit-' + commits;
        return resp(201, { sha: headCommit });
      }
      if (method === 'patch' && rel.indexOf('/git/refs/heads/') === 0) {
        return resp(200, { object: { sha: headCommit } });
      }
      throw new Error('Unhandled mock GitHub call: ' + method + ' ' + rel);
    }
  };
}

// 1. Run built-in pure tests from Util.gs
var ctx = makeAppsScriptContext({ props: {} });
var pureFailures = ctx.runPureTests();
assert.strictEqual(pureFailures.length, 0, 'Pure tests failed:\n' + pureFailures.join('\n'));
console.log('PASS: Util.gs runPureTests()');

// 2. Verify static assets referenced by Render.gs exist on disk
['css/site.css', 'js/site.js', 'favicon.svg', '.nojekyll', 'data/site.json', 'data/manifest.json', 'api/voice.js', 'server.js', 'vercel.json', '.env.example', '.gitignore'].forEach(function (rel) {
  assert.ok(fs.existsSync(path.join(rootDir, rel)), 'Missing expected asset: ' + rel);
});
console.log('PASS: Static assets present');

// 3. Test Docs.gs + Sync.gs full reconciliation lifecycle
var docsStore = [];
var docBodies = {};
var repo = createInMemoryGitHubRepo({
  'css/site.css': fs.readFileSync(path.join(rootDir, 'css/site.css')),
  'js/site.js': fs.readFileSync(path.join(rootDir, 'js/site.js')),
  'data/site.json': Buffer.from(JSON.stringify({
    title: 'Test Blog',
    description: 'Drive-powered test blog.',
    author: 'Tester',
    url: 'https://example.com',
    timeZone: 'UTC',
    lang: 'en'
  }), 'utf8'),
  'data/manifest.json': fs.readFileSync(path.join(rootDir, 'data/manifest.json')),
  'index.html': Buffer.from('<html>sample</html>', 'utf8')
});

var syncCtx = makeAppsScriptContext({
  props: {
    DRIVE_FOLDER_ID: 'folder-1',
    GITHUB_TOKEN: 'secret',
    GITHUB_REPO: 'owner/repo',
    GITHUB_BRANCH: 'main'
  },
  getFolder: function () {
    var idx = 0;
    return {
      getFilesByType: function () {
        return {
          hasNext: function () { return idx < docsStore.length; },
          next: function () {
            var d = docsStore[idx++];
            return {
              isTrashed: function () { return false; },
              getId: function () { return d.id; },
              getName: function () { return d.title; },
              getDateCreated: function () { return new Date(d.created); },
              getLastUpdated: function () { return new Date(d.updated); }
            };
          }
        };
      }
    };
  },
  openDoc: function (id) {
    return {
      getBody: function () { return docBodies[id]; }
    };
  },
  fetch: repo.fetch
});

// 3a. Empty folder skips overwriting sample index.html
syncCtx.sync();
assert.strictEqual(repo.getCommitCount(), 0, 'Should skip empty uninitialized folder');
assert.strictEqual(repo.files['index.html'].toString('utf8'), '<html>sample</html>');
console.log('PASS: Empty folder protection');

// 3b. Add two docs (one with rich formatting + image + private drive link)
docsStore.push({
  id: 'doc-1',
  title: 'First Post',
  created: '2026-11-01T10:00:00.000Z',
  updated: '2026-11-01T10:00:00.000Z'
});
docBodies['doc-1'] = makeDocBody([
  makeParagraph('HEADING1', 0, [makeTextEl([{ text: 'First Post' }])]),
  makeParagraph('HEADING2', 0, [makeTextEl([{ text: 'Section One' }])]),
  makeParagraph('NORMAL', 0, [
    makeTextEl([
      { text: 'Hello ' },
      { text: 'bold', bold: true },
      { text: ' and ' },
      { text: 'site', link: 'https://example.org' },
      { text: ' and ' },
      { text: 'private', link: 'https://docs.google.com/document/d/xyz' }
    ])
  ]),
  makeParagraph('NORMAL', 36, [makeTextEl([{ text: 'Quoted wisdom.' }])]),
  makeParagraph('NORMAL', 0, [makeTextEl([{ text: 'const x = 1;', font: 'Courier New' }])]),
  makeListItem(0, 'BULLET', [makeTextEl([{ text: 'Item A' }])]),
  makeListItem(1, 'NUMBER', [makeTextEl([{ text: 'Sub 1' }])]),
  makeParagraph('NORMAL', 0, [makeImageEl([1, 2, 3, 4], 'image/png', 'Diagram')])
]);

docsStore.push({
  id: 'doc-2',
  title: 'Second Post',
  created: '2026-11-02T10:00:00.000Z',
  updated: '2026-11-02T10:00:00.000Z'
});
docBodies['doc-2'] = makeDocBody([
  makeParagraph('NORMAL', 0, [makeTextEl([{ text: 'Second article body.' }])])
]);

syncCtx.sync();
assert.strictEqual(repo.getCommitCount(), 1, 'First publish commits once');
assert.ok(repo.files['posts/first-post/index.html'], 'First post published');
assert.ok(repo.files['posts/second-post/index.html'], 'Second post published');
assert.ok(repo.files['sitemap.xml'], 'Sitemap generated');
var firstHtml = repo.files['posts/first-post/index.html'].toString('utf8');
assert.ok(firstHtml.indexOf('<h2>Section One</h2>') !== -1, 'Heading preserved');
assert.ok(firstHtml.indexOf('<strong>bold</strong>') !== -1, 'Bold preserved');
assert.ok(firstHtml.indexOf('href="https://example.org"') !== -1, 'External link preserved');
assert.ok(firstHtml.indexOf('docs.google.com') === -1, 'Private doc link stripped');
assert.ok(firstHtml.indexOf('<blockquote><p>Quoted wisdom.</p></blockquote>') !== -1, 'Blockquote preserved');
assert.ok(firstHtml.indexOf('<pre><code>const x = 1;</code></pre>') !== -1, 'Code block preserved');
assert.ok(firstHtml.indexOf('<ul><li>Item A<ol><li>Sub 1</li></ol></li></ul>') !== -1, 'Nested lists preserved');
var mediaKeys = Object.keys(repo.files).filter(function (k) { return k.indexOf('media/doc-1/') === 0; });
assert.strictEqual(mediaKeys.length, 1, 'Image uploaded to media/doc-1/');
assert.ok(firstHtml.indexOf('src="../../' + mediaKeys[0] + '"') !== -1, 'Image path rewritten');
console.log('PASS: Doc creation, Docs->HTML conversion, and image upload');

// 3c. Re-run with no changes -> no commit
syncCtx.sync();
assert.strictEqual(repo.getCommitCount(), 1, 'No-op when nothing changed');
console.log('PASS: No-op on unchanged folder');

// 3d. Edit doc-1 (later day, remove image) -> published preserved, updated shown, image deleted
docsStore[0].updated = '2026-11-05T12:00:00.000Z';
docBodies['doc-1'] = makeDocBody([
  makeParagraph('NORMAL', 0, [makeTextEl([{ text: 'Updated body without image.' }])])
]);
syncCtx.sync();
assert.strictEqual(repo.getCommitCount(), 2, 'Edit commits');
var editedHtml = repo.files['posts/first-post/index.html'].toString('utf8');
assert.ok(editedHtml.indexOf('Published 1 November 2026') !== -1, 'Original published date preserved');
assert.ok(editedHtml.indexOf('Updated 5 November 2026') !== -1, 'Updated date shown');
assert.strictEqual(
  Object.keys(repo.files).filter(function (k) { return k.indexOf('media/doc-1/') === 0; }).length,
  0,
  'Removed image deleted from repo'
);
console.log('PASS: Edit updates content, preserves published date, removes obsolete image');

// 3e. Rename doc-1 -> slug updates and redirect created
docsStore[0].title = 'Renamed Post';
docsStore[0].updated = '2026-11-06T12:00:00.000Z';
syncCtx.sync();
assert.ok(repo.files['posts/renamed-post/index.html'], 'New slug created');
assert.ok(repo.files['posts/first-post/index.html'].toString('utf8').indexOf('../renamed-post/') !== -1, 'Redirect created at old slug');
console.log('PASS: Rename updates slug and creates redirect');

// 3f. Delete doc-2 -> removed from repo
docsStore.splice(1, 1);
syncCtx.sync();
assert.ok(!repo.files['posts/second-post/index.html'], 'Deleted doc page removed');
assert.ok(repo.files['css/site.css'], 'Unmanaged site CSS preserved');
console.log('PASS: Deleted doc removed without touching site assets');

// 4. Test Top Dawg voice API handler & server helpers
var voiceMod = require(path.join(rootDir, 'api/voice.js'));
var serverMod = require(path.join(rootDir, 'server.js'));

assert.strictEqual(voiceMod.DEFAULT_VOICE_ID, 'PGLYevK2rmO3PkjQJZ8N', 'Default voice ID matches Top Dawg');
assert.ok(voiceMod.TOP_DAWG_SYSTEM_PROMPT.indexOf('Top Dawg') !== -1, 'System prompt uses Top Dawg persona');
assert.strictEqual(serverMod.isBlockedPath('.env'), true, 'Blocks .env from static serving');
assert.strictEqual(serverMod.isBlockedPath('api/voice.js'), true, 'Blocks api/ from static serving');
assert.strictEqual(serverMod.isBlockedPath('css/site.css'), false, 'Allows css/site.css');

var parsedEnv = serverMod.parseEnvContent('# comment\nOPENAI_API_KEY="sk-test"\nELEVENLABS_API_KEY=el-test\n');
assert.strictEqual(parsedEnv.OPENAI_API_KEY, 'sk-test');
assert.strictEqual(parsedEnv.ELEVENLABS_API_KEY, 'el-test');

var longText = new Array(200).join('This sentence is a test critique. ');
var clamped = voiceMod.clampScriptForTts(longText);
assert.ok(clamped.length <= 4500, 'Clamped TTS script stays within 5-minute char cap');
assert.ok(clamped.endsWith('.'), 'Clamped script ends cleanly at sentence boundary');

function makeMockRes() {
  var headers = {};
  return {
    statusCode: 0,
    headers: headers,
    body: null,
    setHeader: function (k, v) { headers[k.toLowerCase()] = v; },
    end: function (chunk) { this.body = chunk; }
  };
}

(async function runVoiceTests() {
  var calls = [];
  var handler = voiceMod.createVoiceHandler({
    env: {
      OPENAI_API_KEY: 'test-openai',
      ELEVENLABS_API_KEY: 'test-eleven',
      ELEVENLABS_VOICE_ID: 'PGLYevK2rmO3PkjQJZ8N'
    },
    fetch: async function (url, opts) {
      calls.push({ url: url, opts: opts });
      if (url === 'https://api.openai.com/v1/chat/completions') {
        return {
          ok: true,
          status: 200,
          json: async function () {
            return {
              choices: [{ message: { content: 'Yo, Top Dawg here. You wrote a lot of words to say drink water. Verdict: hydrated but humbled.' } }]
            };
          }
        };
      }
      if (url === 'https://api.elevenlabs.io/v1/text-to-speech/PGLYevK2rmO3PkjQJZ8N') {
        return {
          ok: true,
          status: 200,
          arrayBuffer: async function () {
            return Uint8Array.from([73, 68, 51, 3]).buffer;
          }
        };
      }
      throw new Error('Unexpected URL: ' + url);
    }
  });

  // OPTIONS preflight with multi-origin allowlist
  var corsHandler = voiceMod.createVoiceHandler({
    env: { ALLOWED_ORIGIN: 'https://rsiddqp.github.io,http://localhost:3000' },
    fetch: async function () {}
  });
  var corsRes = makeMockRes();
  await corsHandler({ method: 'OPTIONS', headers: { origin: 'https://rsiddqp.github.io' } }, corsRes);
  assert.strictEqual(corsRes.statusCode, 204, 'OPTIONS returns 204');
  assert.strictEqual(corsRes.headers['access-control-allow-origin'], 'https://rsiddqp.github.io', 'Reflects allowed origin');

  // Missing keys
  var noKeyHandler = voiceMod.createVoiceHandler({ env: {}, fetch: async function () {} });
  var noKeyRes = makeMockRes();
  await noKeyHandler({ method: 'POST', body: { title: 'T', content: 'C' } }, noKeyRes);
  assert.strictEqual(noKeyRes.statusCode, 500, 'Missing API keys returns 500');

  // Successful OpenAI -> ElevenLabs flow
  var okRes = makeMockRes();
  await handler({
    method: 'POST',
    body: { title: 'Hydration', content: 'Drinking water helps focus and energy.' }
  }, okRes);

  assert.strictEqual(okRes.statusCode, 200, 'Voice endpoint returns 200');
  assert.strictEqual(okRes.headers['content-type'], 'audio/mpeg', 'Returns audio/mpeg');
  assert.ok(Buffer.isBuffer(okRes.body) && okRes.body.length === 4, 'Returns audio buffer');
  assert.strictEqual(calls.length, 2, 'Makes OpenAI and ElevenLabs calls');
  assert.strictEqual(calls[1].opts.headers['xi-api-key'], 'test-eleven', 'Passes ElevenLabs API key');
  var ttsPayload = JSON.parse(calls[1].opts.body);
  assert.ok(ttsPayload.text.indexOf('Top Dawg') !== -1, 'Passes OpenAI critique text to ElevenLabs');

  console.log('PASS: Top Dawg OpenAI -> ElevenLabs voice pipeline & server security');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
