// Page chrome for the static site.
// Bump RENDERER_VERSION when this markup changes so the next sync republishes pages.

var RENDERER_VERSION = '2';

function themeBootScript() {
  return "(function(){try{var t=localStorage.getItem('blog-theme');var f=localStorage.getItem('blog-font');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t);if(f)document.documentElement.setAttribute('data-font',f);}catch(e){}})();";
}

function renderTop(siteTitle, root) {
  var home = root === '' ? './' : root;
  return [
    '<header class="top">',
    '<div class="top-inner">',
    '<a class="brand" href="' + home + '">' + escapeHtml(siteTitle) + '</a>',
    '<div class="tools">',
    '<button type="button" data-font="down" aria-label="Smaller text">A−</button>',
    '<button type="button" data-font="up" aria-label="Larger text">A+</button>',
    '<button type="button" data-theme-toggle aria-label="Switch to dark theme">Dark</button>',
    '</div>',
    '</div>',
    '</header>'
  ].join('');
}

function renderFooter(siteTitle, author, year) {
  var who = author ? escapeHtml(siteTitle) + ' · ' + escapeHtml(author) : escapeHtml(siteTitle);
  return '<footer class="colophon"><p>© ' + year + ' ' + who + '</p><p>Published from Google Drive.</p></footer>';
}

function renderDocument(options) {
  var root = options.root;
  var year = options.year || new Date().getFullYear();
  var lines = [];
  lines.push('<!DOCTYPE html>');
  lines.push('<html lang="' + escapeHtml(options.lang || 'en') + '">');
  lines.push('<head>');
  lines.push('<meta charset="utf-8">');
  lines.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  lines.push('<title>' + escapeHtml(options.title) + '</title>');
  if (options.description) lines.push('<meta name="description" content="' + escapeHtml(options.description) + '">');
  if (options.canonical) {
    lines.push('<link rel="canonical" href="' + escapeHtml(options.canonical) + '">');
    lines.push('<meta property="og:url" content="' + escapeHtml(options.canonical) + '">');
  }
  lines.push('<meta property="og:title" content="' + escapeHtml(options.ogTitle || options.title) + '">');
  if (options.description) lines.push('<meta property="og:description" content="' + escapeHtml(options.description) + '">');
  lines.push('<meta property="og:type" content="' + escapeHtml(options.ogType || 'website') + '">');
  if (options.image) lines.push('<meta property="og:image" content="' + escapeHtml(options.image) + '">');
  lines.push('<meta name="theme-color" content="#f4efe6" media="(prefers-color-scheme: light)">');
  lines.push('<meta name="theme-color" content="#141311" media="(prefers-color-scheme: dark)">');
  lines.push('<link rel="icon" href="' + root + 'favicon.svg" type="image/svg+xml">');
  lines.push('<link rel="preconnect" href="https://fonts.googleapis.com">');
  lines.push('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>');
  lines.push('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400&family=Outfit:wght@400;500&display=swap">');
  lines.push('<link rel="stylesheet" href="' + root + 'css/site.css">');
  lines.push('<script>' + themeBootScript() + '<' + '/script>');
  if (options.jsonLd) lines.push('<script type="application/ld+json">' + safeJson(options.jsonLd) + '<' + '/script>');
  lines.push('</head>');
  lines.push('<body data-page="' + escapeHtml(options.page) + '">');
  lines.push('<a class="skip" href="#content">Skip to content</a>');
  if (options.page === 'article') lines.push('<div class="progress" id="progress"></div>');
  lines.push(renderTop(options.siteTitle, root));
  lines.push(options.main);
  lines.push(renderFooter(options.siteTitle, options.author, year));
  if (options.searchIndex) {
    lines.push('<script type="application/json" id="search-index">' + safeJson(options.searchIndex) + '<' + '/script>');
  }
  lines.push('<script src="' + root + 'js/site.js" defer><' + '/script>');
  lines.push('</body>');
  lines.push('</html>');
  return lines.join('\n') + '\n';
}

function renderHome(site, posts, extras) {
  extras = extras || {};
  var sorted = sortPosts(posts);
  var items = sorted.map(function (post) {
    var thumb = post.thumbnail
      ? '<img class="thumb" src="' + escapeHtml(post.thumbnail) + '" alt="">'
      : '';
    return [
      '<li class="entry" data-slug="' + escapeHtml(post.slug) + '">',
      '<a class="entry-link' + (post.thumbnail ? '' : ' no-thumb') + '" href="posts/' + escapeHtml(post.slug) + '/">',
      '<div class="entry-copy">',
      '<h2>' + escapeHtml(post.title) + '</h2>',
      post.excerpt ? '<p class="excerpt">' + escapeHtml(post.excerpt) + '</p>' : '',
      '<p class="meta"><time datetime="' + escapeHtml(post.published) + '">' + escapeHtml(post.publishedLabel) + '</time>',
      '<span class="dot" aria-hidden="true"></span>',
      '<span>' + escapeHtml(post.minutesLabel) + '</span></p>',
      '</div>',
      thumb,
      '</a>',
      '</li>'
    ].join('');
  }).join('\n');
  var list = sorted.length
    ? '<ol class="articles" id="articles">\n' + items + '\n</ol>'
    : '<p class="empty-home" id="articles">No articles yet. Add a Google Doc to the blog folder and it will show up here.</p>';
  var main = [
    '<main class="wrap" id="content" tabindex="-1">',
    '<header class="intro">',
    '<h1>' + escapeHtml(site.title) + '</h1>',
    site.description ? '<p class="lede">' + escapeHtml(site.description) + '</p>' : '',
    extras.notice ? '<p class="notice">' + escapeHtml(extras.notice) + '</p>' : '',
    '</header>',
    '<form class="search" id="search-form" role="search">',
    '<label class="sr-only" for="q">Search articles</label>',
    '<input id="q" name="q" type="search" placeholder="Search articles" autocomplete="off">',
    '</form>',
    '<p class="count" id="count" aria-live="polite">' + articleCount(sorted.length) + '</p>',
    list,
    '<p class="empty-search" id="empty-search" hidden>No articles match that search.</p>',
    '</main>'
  ].join('\n');
  var searchIndex = sorted.map(function (post) {
    return {
      slug: post.slug,
      title: post.title,
      text: (post.title + ' ' + (post.excerpt || '') + ' ' + searchPlain(post.plain)).toLowerCase()
    };
  });
  return renderDocument({
    page: 'home',
    lang: site.lang,
    title: site.title,
    description: site.description,
    ogTitle: site.title,
    ogType: 'website',
    canonical: absUrl(site, ''),
    root: '',
    siteTitle: site.title,
    author: site.author,
    year: new Date().getFullYear(),
    main: main,
    searchIndex: searchIndex
  });
}

function renderArticle(site, post, newer, older) {
  var meta = '<p class="meta"><time datetime="' + escapeHtml(post.published) + '">Published ' + escapeHtml(post.publishedLabel) + '</time>';
  if (post.updatedLabel) {
    meta += '<span class="dot" aria-hidden="true"></span><time datetime="' + escapeHtml(post.updated) + '">Updated ' + escapeHtml(post.updatedLabel) + '</time>';
  }
  meta += '<span class="dot" aria-hidden="true"></span><span>' + escapeHtml(post.minutesLabel) + '</span></p>';

  var pager = '';
  if (newer || older) {
    pager = '<nav class="pager" aria-label="More articles">';
    if (older) {
      pager += '<a class="older" rel="prev" href="../' + escapeHtml(older.slug) + '/"><span>Older</span><strong>' + escapeHtml(older.title) + '</strong></a>';
    } else {
      pager += '<span></span>';
    }
    if (newer) {
      pager += '<a class="newer" rel="next" href="../' + escapeHtml(newer.slug) + '/"><span>Newer</span><strong>' + escapeHtml(newer.title) + '</strong></a>';
    }
    pager += '</nav>';
  }

  var voiceApi = site.voiceApiUrl ? ' data-voice-api="' + escapeHtml(site.voiceApiUrl) + '"' : '';
  var voicePlayer = [
    '<div class="voice-wrap" data-voice-player' + voiceApi + '>',
    '<button type="button" class="voice-btn" data-voice-btn data-state="idle" aria-label="Listen to Top Dawg critique">',
    '<span class="voice-icon" aria-hidden="true"></span>',
    '<span class="voice-label">Listen · Top Dawg</span>',
    '</button>',
    '<span class="voice-status" data-voice-status role="status" aria-live="polite" hidden></span>',
    '</div>'
  ].join('');

  var main = [
    '<main class="article-wrap" id="content" tabindex="-1">',
    '<p class="back"><a href="../../">All articles</a></p>',
    '<article>',
    '<header class="article-head">',
    '<h1>' + escapeHtml(post.title) + '</h1>',
    meta,
    voicePlayer,
    '</header>',
    '<nav class="toc" id="toc" hidden aria-label="Contents"><p class="toc-label">Contents</p></nav>',
    '<div class="content">',
    articleImageSrc(post.html),
    '</div>',
    '</article>',
    pager,
    '</main>'
  ].join('\n');

  var image = post.thumbnail ? absUrl(site, post.thumbnail) : '';
  var jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    datePublished: post.published,
    description: post.excerpt || site.description
  };
  if (post.updated) jsonLd.dateModified = post.updated;
  if (image) jsonLd.image = image;
  if (site.author) jsonLd.author = { '@type': 'Person', name: site.author };
  var canonical = absUrl(site, 'posts/' + post.slug + '/');

  return renderDocument({
    page: 'article',
    lang: site.lang,
    title: post.title + ' · ' + site.title,
    description: post.excerpt || site.description,
    ogTitle: post.title,
    ogType: 'article',
    canonical: canonical,
    image: image,
    root: '../../',
    siteTitle: site.title,
    author: site.author,
    year: new Date().getFullYear(),
    main: main,
    jsonLd: jsonLd
  });
}

function renderRedirect(toSlug) {
  var href = '../' + toSlug + '/';
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<title>Moved</title>',
    '<link rel="canonical" href="' + escapeHtml(href) + '">',
    '<meta http-equiv="refresh" content="0; url=' + escapeHtml(href) + '">',
    '<script>location.replace(' + JSON.stringify(href) + ')</' + 'script>',
    '</head>',
    '<body>',
    '<p class="redirect-note"><a href="' + escapeHtml(href) + '">This article has moved.</a></p>',
    '</body>',
    '</html>',
    ''
  ].join('\n');
}

function renderSitemap(site, posts) {
  if (!site.url) return '';
  var urls = ['<url><loc>' + escapeHtml(absUrl(site, '')) + '</loc></url>'];
  sortPosts(posts).forEach(function (post) {
    var last = (post.updated || post.published || '').slice(0, 10);
    urls.push('<url><loc>' + escapeHtml(absUrl(site, 'posts/' + post.slug + '/')) + '</loc>' + (last ? '<lastmod>' + escapeHtml(last) + '</lastmod>' : '') + '</url>');
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.join('\n') + '\n</urlset>\n';
}

function renderBlogFiles(site, posts, redirects, extras) {
  var sorted = sortPosts(posts);
  var files = {};
  files['index.html'] = renderHome(site, sorted, extras || {});
  for (var i = 0; i < sorted.length; i++) {
    var newer = i > 0 ? sorted[i - 1] : null;
    var older = i < sorted.length - 1 ? sorted[i + 1] : null;
    files['posts/' + sorted[i].slug + '/index.html'] = renderArticle(site, sorted[i], newer, older);
  }
  var live = {};
  sorted.forEach(function (post) { live[post.slug] = true; });
  Object.keys(redirects || {}).forEach(function (from) {
    if (live[from]) return;
    files['posts/' + from + '/index.html'] = renderRedirect(redirects[from]);
  });
  var sitemap = renderSitemap(site, sorted);
  if (sitemap) files['sitemap.xml'] = sitemap;
  return files;
}
