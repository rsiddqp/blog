// Pure helpers shared by the Apps Script sync and the local tests.
// Keep this file free of Drive, DocumentApp, and UrlFetch so it can run under Node.

var QUOTE_INDENT_POINTS = 36;

function slugify(title) {
  var text = String(title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  text = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (text.length > 80) text = text.slice(0, 80).replace(/-+$/g, '');
  return text;
}

function safeId(id) {
  var clean = String(id || '').replace(/[^A-Za-z0-9_-]/g, '');
  return clean || 'doc';
}

function sameText(a, b) {
  return String(a || '').replace(/\s+/g, ' ').trim().toLowerCase() === String(b || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function safeUrl(url) {
  var value = String(url || '').trim();
  if (!value) return '';
  if (/^mailto:/i.test(value)) return value;
  if (/^https?:/i.test(value)) {
    if (/^https?:\/\/([^/]+\.)?(docs|drive)\.google\.com(\/|$)/i.test(value)) return '';
    return value;
  }
  return '';
}

function isMonospace(font) {
  return /mono|courier|consolas|menlo|inconsolata|source code/i.test(font || '');
}

function isOrderedGlyphName(name) {
  var value = String(name || '');
  return value === 'NUMBER' || value.indexOf('LATIN') === 0 || value.indexOf('ROMAN') === 0;
}

function extensionFor(mime) {
  var type = String(mime || '').toLowerCase().split(';')[0].trim();
  var map = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/svg+xml': 'svg',
    'image/bmp': 'bmp'
  };
  return map[type] || 'bin';
}

function plainBody(text, title) {
  var normalized = String(text || '').replace(/\r\n/g, '\n').replace(/\u000b/g, '\n').trim();
  if (!normalized) return '';
  var firstBreak = normalized.indexOf('\n');
  var first = firstBreak === -1 ? normalized : normalized.slice(0, firstBreak);
  if (title && sameText(first, title)) {
    normalized = (firstBreak === -1 ? '' : normalized.slice(firstBreak + 1)).trim();
  }
  return normalized;
}

function excerpt(text, max) {
  var clean = String(text || '').replace(/\s+/g, ' ').trim();
  var limit = max || 180;
  if (clean.length <= limit) return clean;
  var cut = clean.slice(0, limit);
  var space = cut.lastIndexOf(' ');
  if (space > Math.min(60, Math.floor(limit / 2))) cut = cut.slice(0, space);
  return cut.replace(/[.,;:\s]+$/g, '') + '…';
}

function readingMinutes(text) {
  var words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 1;
  return Math.max(1, Math.round(words.length / 200));
}

function readingLabel(minutes) {
  return minutes + ' min read';
}

function searchPlain(text) {
  var value = String(text || '');
  if (value.length > 20000) return value.slice(0, 20000);
  return value;
}

function formatDate(iso, timeZone) {
  var date = (iso instanceof Date) ? iso : new Date(iso);
  if (isNaN(date.getTime())) return '';
  var zone = timeZone || 'UTC';
  var options = { day: 'numeric', month: 'long', year: 'numeric', timeZone: zone };
  try {
    return new Intl.DateTimeFormat('en-GB', options).format(date);
  } catch (error) {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
    }).format(date);
  }
}

function updatedLabelFor(publishedIso, updatedIso, timeZone) {
  if (!publishedIso || !updatedIso) return '';
  var publishedLabel = formatDate(publishedIso, timeZone);
  var updatedLabel = formatDate(updatedIso, timeZone);
  if (!publishedLabel || !updatedLabel || publishedLabel === updatedLabel) return '';
  return updatedLabel;
}

function stableIso(date) {
  var value = (date instanceof Date) ? new Date(date.getTime()) : new Date(date);
  if (isNaN(value.getTime())) return '';
  return new Date(Math.floor(value.getTime() / 1000) * 1000).toISOString();
}

function normalizeSite(config) {
  config = config || {};
  var title = String(config.title || 'Field Notes').trim() || 'Field Notes';
  return {
    title: title,
    description: String(config.description || '').trim(),
    author: String(config.author || '').trim(),
    url: String(config.url || '').trim().replace(/\/+$/, ''),
    timeZone: String(config.timeZone || 'UTC').trim() || 'UTC',
    lang: String(config.lang || 'en').trim() || 'en',
    voiceApiUrl: String(config.voiceApiUrl || '').trim().replace(/\/+$/, '')
  };
}

function absUrl(site, path) {
  if (!site || !site.url) return '';
  var base = String(site.url).replace(/\/+$/, '');
  if (!path) return base + '/';
  return base + '/' + String(path).replace(/^\/+/, '');
}

function articleCount(count) {
  if (count === 0) return 'No articles';
  if (count === 1) return '1 article';
  return count + ' articles';
}

function sortPosts(posts) {
  return (posts || []).slice().sort(function (a, b) {
    if (a.published !== b.published) return a.published < b.published ? 1 : -1;
    if (a.title !== b.title) return a.title < b.title ? -1 : 1;
    return a.slug < b.slug ? -1 : 1;
  });
}

function presentPost(raw, site) {
  var plain = raw.plain || '';
  var minutes = raw.minutes || readingMinutes(plain);
  return {
    slug: raw.slug,
    title: raw.title,
    excerpt: raw.excerpt || excerpt(plain),
    plain: plain,
    published: raw.published,
    publishedLabel: formatDate(raw.published, site.timeZone),
    updated: raw.updated || '',
    updatedLabel: updatedLabelFor(raw.published, raw.updated, site.timeZone),
    minutes: minutes,
    minutesLabel: readingLabel(minutes),
    thumbnail: raw.thumbnail || '',
    html: raw.html || '',
    imageHashes: raw.imageHashes || []
  };
}

function articleImageSrc(html) {
  return String(html || '').replace(/src="media\//g, 'src="../../media/');
}

function assignSlugs(docs, previous) {
  previous = previous || {};
  var ranked = (docs || []).slice().sort(function (a, b) {
    var aKept = previous[a.id] && previous[a.id].title === a.title && previous[a.id].slug ? 0 : 1;
    var bKept = previous[b.id] && previous[b.id].title === b.title && previous[b.id].slug ? 0 : 1;
    if (aKept !== bKept) return aKept - bKept;
    if (a.created !== b.created) return a.created < b.created ? -1 : 1;
    return a.id < b.id ? -1 : 1;
  });
  var taken = {};
  var assigned = {};
  ranked.forEach(function (doc) {
    var prev = previous[doc.id];
    var base = (prev && prev.title === doc.title && prev.slug) ? prev.slug : (slugify(doc.title) || safeId(doc.id).slice(0, 8));
    var slug = base;
    var n = 2;
    while (taken[slug]) {
      slug = base + '-' + n;
      n++;
    }
    taken[slug] = true;
    assigned[doc.id] = slug;
  });
  return assigned;
}

function planRedirects(docs, slugs, previous, oldRedirects) {
  previous = previous || {};
  var live = {};
  Object.keys(slugs || {}).forEach(function (id) { live[slugs[id]] = true; });
  var candidate = {};
  Object.keys(oldRedirects || {}).forEach(function (from) {
    if (!live[from]) candidate[from] = oldRedirects[from];
  });
  (docs || []).forEach(function (doc) {
    var prev = previous[doc.id];
    var next = slugs[doc.id];
    if (prev && prev.slug && prev.slug !== next && !live[prev.slug]) candidate[prev.slug] = next;
  });
  var redirects = {};
  Object.keys(candidate).forEach(function (from) {
    var to = candidate[from];
    var guard = 0;
    while (candidate[to] && guard < 10) {
      to = candidate[to];
      guard++;
    }
    if (live[to] && !live[from]) redirects[from] = to;
  });
  return redirects;
}

function signatureSource(docs, configText) {
  var lines = (docs || []).slice().sort(function (a, b) {
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }).map(function (doc) {
    return [doc.id, doc.title, doc.updated].join('\u001f');
  });
  lines.push(String(configText || ''));
  return lines.join('\n');
}

function redirectsSignature(redirects) {
  return Object.keys(redirects || {}).sort().map(function (key) {
    return key + '>' + redirects[key];
  }).join('\n');
}

function pagesSignatureSource(posts, redirects, configText, version) {
  var lines = [String(version || ''), String(configText || ''), redirectsSignature(redirects)];
  var ordered = (posts || []).slice().sort(function (a, b) {
    return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
  });
  ordered.forEach(function (post) {
    lines.push([
      post.slug,
      post.title,
      post.published,
      post.updatedLabel || '',
      post.html || '',
      (post.imageHashes || []).join(',')
    ].join('\u001f'));
  });
  return lines.join('\n');
}

function shouldSkipEmptyFolder(docCount, manifestFolderId, folderId) {
  return docCount === 0 && manifestFolderId !== folderId;
}

function isManagedPath(path) {
  return path === 'index.html' ||
    path === 'sitemap.xml' ||
    path === 'data/manifest.json' ||
    path.indexOf('posts/') === 0 ||
    path.indexOf('media/') === 0;
}

function pathsToDelete(existingPaths, nextPaths) {
  var keep = {};
  (nextPaths || []).forEach(function (path) { keep[path] = true; });
  return (existingPaths || []).filter(function (path) {
    return !keep[path] && isManagedPath(path);
  });
}

function commitMessage(postCount, removedTitles) {
  var label = postCount === 1 ? 'article' : 'articles';
  var message = 'Sync blog from Google Drive (' + postCount + ' ' + label + ')';
  if (removedTitles && removedTitles.length) message += '\nRemoved: ' + removedTitles.join(', ');
  return message;
}

function readManifest(text) {
  if (!text) {
    return { folderId: '', signature: '', pagesSig: '', posts: {}, redirects: {} };
  }
  var data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new Error('data/manifest.json is not valid JSON. ' + error.message);
  }
  if (!data || Object.prototype.toString.call(data) !== '[object Object]') {
    throw new Error('data/manifest.json is not an object.');
  }
  if (!data.posts || Object.prototype.toString.call(data.posts) !== '[object Object]') data.posts = {};
  if (!data.redirects || Object.prototype.toString.call(data.redirects) !== '[object Object]') data.redirects = {};
  return data;
}

function encodeFilePath(filePath) {
  return String(filePath).split('/').map(function (part) { return encodeURIComponent(part); }).join('/');
}

function plainFromHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function renderList(items) {
  var index = 0;
  items = items || [];
  function renderAt(level) {
    var html = '';
    while (index < items.length && items[index].level >= level) {
      if (items[index].level > level) {
        html += renderAt(items[index].level);
        continue;
      }
      var ordered = items[index].ordered;
      var buf = '';
      while (
        index < items.length &&
        items[index].level === level &&
        items[index].ordered === ordered
      ) {
        var item = items[index++];
        var children = '';
        if (index < items.length && items[index].level > level) children = renderAt(level + 1);
        buf += '<li>' + item.inner + children + '</li>';
      }
      var tag = ordered ? 'ol' : 'ul';
      html += '<' + tag + '>' + buf + '</' + tag + '>';
    }
    return html;
  }
  if (!items.length) return '';
  return renderAt(items[0].level);
}

function mergeBlocks(items) {
  var out = [];
  var i = 0;
  items = items || [];
  while (i < items.length) {
    if (items[i].type === 'quote') {
      var quotes = [];
      while (i < items.length && items[i].type === 'quote') {
        quotes.push('<p>' + items[i].html + '</p>');
        i++;
      }
      out.push('<blockquote>' + quotes.join('') + '</blockquote>');
      continue;
    }
    if (items[i].type === 'code') {
      var lines = [];
      while (i < items.length && items[i].type === 'code') {
        lines.push(items[i].text);
        i++;
      }
      out.push('<pre><code>' + escapeHtml(lines.join('\n')) + '</code></pre>');
      continue;
    }
    out.push(items[i].html);
    i++;
  }
  return out.join('\n');
}

function runPureTests() {
  var failures = [];
  function eq(actual, expected, label) {
    var left = JSON.stringify(actual);
    var right = JSON.stringify(expected);
    if (left !== right) failures.push(label + '\n  expected ' + right + '\n  actual   ' + left);
  }

  eq(slugify('Understanding Artificial Intelligence'), 'understanding-artificial-intelligence', 'slug words');
  eq(slugify('  Hello, World! '), 'hello-world', 'slug punctuation');
  eq(slugify('Café déjà vu'), 'cafe-deja-vu', 'slug accents');
  eq(slugify('Notes & Extracts'), 'notes-extracts', 'slug ampersand');
  eq(slugify('---'), '', 'slug empty');
  eq(slugify(new Array(30).join('word ')).length <= 80, true, 'slug max length');

  eq(excerpt('Short note.'), 'Short note.', 'excerpt short');
  eq(excerpt('one two three four', 10), 'one two…', 'excerpt cuts on a word');
  eq(readingMinutes(''), 1, 'reading empty');
  eq(readingMinutes(new Array(401).join('word ')), 2, 'reading 400 words');
  eq(escapeHtml('Fish & <script>'), 'Fish &amp; &lt;script&gt;', 'escape');
  eq(safeUrl('https://example.com/a'), 'https://example.com/a', 'safe https');
  eq(safeUrl('mailto:a@b.c'), 'mailto:a@b.c', 'safe mailto');
  eq(safeUrl('javascript:alert(1)'), '', 'block javascript');
  eq(safeUrl('https://docs.google.com/document/d/abc/edit'), '', 'drop private doc links');
  eq(safeUrl('https://drive.google.com/file/d/abc'), '', 'drop drive links');

  eq(formatDate('2026-11-02T12:00:00.000Z', 'UTC'), '2 November 2026', 'format utc');
  eq(formatDate('2026-11-02T14:00:00.000Z', 'Australia/Melbourne'), '3 November 2026', 'format melbourne');
  eq(updatedLabelFor('2026-11-02T12:00:00.000Z', '2026-11-02T18:00:00.000Z', 'UTC'), '', 'same day update hidden');
  eq(updatedLabelFor('2026-11-02T12:00:00.000Z', '2026-12-04T12:00:00.000Z', 'UTC'), '4 December 2026', 'later day update shown');
  eq(stableIso('2026-11-02T12:00:00.123Z'), '2026-11-02T12:00:00.000Z', 'stable iso');
  eq(plainBody('Title\nBody text', 'Title'), 'Body text', 'strip duplicate title');
  eq(sameText('  Hello   World ', 'hello world'), true, 'same text');

  eq(renderList([
    { level: 0, ordered: false, inner: 'A' },
    { level: 1, ordered: false, inner: 'A1' },
    { level: 0, ordered: false, inner: 'B' },
    { level: 0, ordered: true, inner: 'C' }
  ]), '<ul><li>A<ul><li>A1</li></ul></li><li>B</li></ul><ol><li>C</li></ol>', 'lists');

  eq(mergeBlocks([
    { type: 'quote', html: 'A' },
    { type: 'quote', html: 'B' },
    { type: 'html', html: '<hr>' },
    { type: 'code', text: 'one <two>' },
    { type: 'code', text: 'two' }
  ]), '<blockquote><p>A</p><p>B</p></blockquote>\n<hr>\n<pre><code>one &lt;two&gt;\ntwo</code></pre>', 'merge blocks');

  var previous = { a: { title: 'Alpha', slug: 'alpha' } };
  eq(assignSlugs([
    { id: 'b', title: 'Alpha', created: '2026-01-02T00:00:00.000Z' },
    { id: 'a', title: 'Alpha', created: '2026-01-01T00:00:00.000Z' }
  ], previous), { a: 'alpha', b: 'alpha-2' }, 'keep existing slug');

  eq(assignSlugs([
    { id: 'a', title: 'New Name', created: '2026-01-01T00:00:00.000Z' }
  ], previous).a, 'new-name', 'rename slug');

  eq(planRedirects(
    [{ id: 'a', title: 'New Name' }],
    { a: 'new-name' },
    previous,
    { older: 'alpha' }
  ), { older: 'new-name', alpha: 'new-name' }, 'redirect chain');

  eq(shouldSkipEmptyFolder(0, 'sample', 'folder-1'), true, 'protect sample site');
  eq(shouldSkipEmptyFolder(0, 'folder-1', 'folder-1'), false, 'allow real empty folder');
  eq(shouldSkipEmptyFolder(1, 'sample', 'folder-1'), false, 'publish when docs exist');

  var sourceA = signatureSource([
    { id: 'b', title: 'B', updated: '2' },
    { id: 'a', title: 'A', updated: '1' }
  ], '{"title":"Field Notes"}');
  var sourceB = signatureSource([
    { id: 'a', title: 'A', updated: '1' },
    { id: 'b', title: 'B', updated: '2' }
  ], '{"title":"Field Notes"}');
  eq(sourceA, sourceB, 'signature order');

  eq(pathsToDelete(
    ['css/site.css', 'posts/old/index.html', 'media/old/a.jpg', 'sitemap.xml', 'index.html', 'README.md'],
    ['index.html', 'posts/new/index.html']
  ), ['posts/old/index.html', 'media/old/a.jpg', 'sitemap.xml'], 'delete managed orphans');

  eq(commitMessage(1, []), 'Sync blog from Google Drive (1 article)', 'commit one');
  eq(commitMessage(2, ['Old']), 'Sync blog from Google Drive (2 articles)\nRemoved: Old', 'commit removed');

  var parsed = readManifest('{"posts":{"a":{"slug":"a"}},"redirects":{}}');
  eq(parsed.posts.a.slug, 'a', 'read manifest');
  var bad = false;
  try { readManifest('{'); } catch (error) { bad = true; }
  eq(bad, true, 'reject bad manifest');
  eq(readManifest('').folderId, '', 'empty manifest');

  var site = normalizeSite({ title: 'Field Notes', url: 'https://example.com/blog/', timeZone: 'UTC', description: 'Notes.', voiceApiUrl: 'https://voice.example.com/api/voice/' });
  eq(absUrl(site, ''), 'https://example.com/blog/', 'absolute home');
  eq(absUrl(site, 'posts/fish/'), 'https://example.com/blog/posts/fish/', 'absolute post');
  eq(site.voiceApiUrl, 'https://voice.example.com/api/voice', 'voiceApiUrl trims trailing slash');

  var evil = presentPost({
    slug: 'fish',
    title: '<script>alert(1)</script>',
    excerpt: 'Fish & chips',
    plain: '</script><script>alert(1)</script>',
    published: '2026-11-02T12:00:00.000Z',
    updated: '2026-11-02T12:00:00.000Z',
    minutes: 2,
    thumbnail: 'media/fish/a.jpg',
    html: '<p>Hello</p><figure><img src="media/fish/a.jpg" alt=""></figure>',
    imageHashes: ['abc']
  }, site);
  var page = renderArticle(site, evil, { slug: 'newer', title: 'Newer & Next' }, null);
  eq(page.indexOf('<script>alert') === -1, true, 'title is not raw script');
  eq(page.indexOf('Fish &amp; chips') !== -1, true, 'excerpt escaped');
  eq(page.indexOf('src="../../media/fish/a.jpg"') !== -1, true, 'image path rewritten');
  eq(page.indexOf('Newer &amp; Next') !== -1, true, 'pager escaped');
  eq(page.indexOf('</script><script>') === -1, true, 'json island cannot break out');
  eq(page.indexOf('data-voice-player') !== -1, true, 'voice player rendered on article');
  eq(page.indexOf('data-voice-api="https://voice.example.com/api/voice"') !== -1, true, 'voice api url set on article');

  var home = renderHome(site, [evil], { notice: 'Preview only' });
  eq(home.indexOf('Preview only') !== -1, true, 'sample notice');
  eq(home.indexOf('id="search-index"') !== -1, true, 'search index');
  eq(home.indexOf('<script>alert') === -1, true, 'home title escaped');

  var files = renderBlogFiles(site, [evil], { old: 'fish' }, {});
  eq(typeof files['index.html'], 'string', 'home file');
  eq(typeof files['posts/fish/index.html'], 'string', 'article file');
  eq(files['posts/old/index.html'].indexOf('../fish/') !== -1, true, 'redirect target');
  eq(typeof files['sitemap.xml'], 'string', 'sitemap when url set');
  var noUrl = renderBlogFiles(normalizeSite({ title: 'Field Notes' }), [evil], {}, {});
  eq(noUrl['sitemap.xml'], undefined, 'no sitemap without url');

  eq(articleCount(0), 'No articles', 'count zero');
  eq(articleCount(1), '1 article', 'count one');
  eq(extensionFor('image/jpeg; charset=binary'), 'jpg', 'jpeg extension');
  eq(isMonospace('Courier New'), true, 'courier');
  eq(isOrderedGlyphName('NUMBER'), true, 'ordered number');
  eq(isOrderedGlyphName('BULLET'), false, 'bullet unordered');

  return failures;
}
