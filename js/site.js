(function () {
  var root = document.documentElement;
  var THEME_KEY = 'blog-theme';
  var FONT_KEY = 'blog-font';
  var FONTS = ['sm', 'md', 'lg', 'xl'];

  function systemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function currentTheme() {
    var attr = root.getAttribute('data-theme');
    return attr === 'light' || attr === 'dark' ? attr : systemTheme();
  }

  function updateThemeButton() {
    var btn = document.querySelector('[data-theme-toggle]');
    if (!btn) return;
    var active = currentTheme();
    var next = active === 'dark' ? 'light' : 'dark';
    btn.textContent = next === 'dark' ? 'Dark' : 'Light';
    btn.setAttribute('aria-label', 'Switch to ' + next + ' theme');
  }

  function setTheme(theme) {
    root.setAttribute('data-theme', theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    updateThemeButton();
  }

  function currentFontIndex() {
    var attr = root.getAttribute('data-font');
    var idx = FONTS.indexOf(attr);
    return idx === -1 ? 1 : idx;
  }

  function updateFontButtons() {
    var idx = currentFontIndex();
    var down = document.querySelector('[data-font="down"]');
    var up = document.querySelector('[data-font="up"]');
    if (down) down.disabled = idx <= 0;
    if (up) up.disabled = idx >= FONTS.length - 1;
  }

  function setFontIndex(idx) {
    var clamped = Math.max(0, Math.min(FONTS.length - 1, idx));
    var value = FONTS[clamped];
    root.setAttribute('data-font', value);
    try { localStorage.setItem(FONT_KEY, value); } catch (e) {}
    updateFontButtons();
  }

  function initControls() {
    updateThemeButton();
    updateFontButtons();

    var themeBtn = document.querySelector('[data-theme-toggle]');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
      });
    }

    var downBtn = document.querySelector('[data-font="down"]');
    var upBtn = document.querySelector('[data-font="up"]');
    if (downBtn) {
      downBtn.addEventListener('click', function () {
        setFontIndex(currentFontIndex() - 1);
      });
    }
    if (upBtn) {
      upBtn.addEventListener('click', function () {
        setFontIndex(currentFontIndex() + 1);
      });
    }

    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) {
        mq.addEventListener('change', updateThemeButton);
      }
    }
  }

  function formatCount(n) {
    if (n === 0) return 'No articles';
    if (n === 1) return '1 article';
    return n + ' articles';
  }

  function initSearch() {
    var form = document.getElementById('search-form');
    var input = document.getElementById('q');
    var indexEl = document.getElementById('search-index');
    var listEl = document.getElementById('articles');
    var countEl = document.getElementById('count');
    var emptyEl = document.getElementById('empty-search');
    if (!input || !indexEl || !listEl) return;

    var index;
    try {
      index = JSON.parse(indexEl.textContent || '[]');
    } catch (e) {
      return;
    }

    var bySlug = {};
    index.forEach(function (item) {
      bySlug[item.slug] = item.text || '';
    });

    var entries = Array.prototype.slice.call(listEl.querySelectorAll('.entry'));
    if (!entries.length) return;

    function filter() {
      var raw = input.value.trim().toLowerCase();
      var terms = raw ? raw.split(/\s+/).filter(Boolean) : [];
      var shown = 0;

      entries.forEach(function (entry) {
        var slug = entry.getAttribute('data-slug') || '';
        var haystack = bySlug[slug] || '';
        var match = terms.every(function (term) {
          return haystack.indexOf(term) !== -1;
        });
        entry.hidden = !match;
        if (match) shown++;
      });

      if (countEl) countEl.textContent = formatCount(shown);
      if (emptyEl) emptyEl.hidden = shown > 0;
    }

    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        filter();
      });
    }
    input.addEventListener('input', filter);
  }

  function slugifyHeading(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section';
  }

  function initToc() {
    var toc = document.getElementById('toc');
    var content = document.querySelector('.content');
    if (!toc || !content) return;

    var headings = Array.prototype.slice.call(content.querySelectorAll('h2, h3'));
    var wordCount = (content.textContent || '').trim().split(/\s+/).filter(Boolean).length;
    if (headings.length < 3 && !(headings.length >= 2 && wordCount >= 450)) return;

    var used = {};
    var ul = document.createElement('ul');

    headings.forEach(function (heading) {
      var id = heading.id || slugifyHeading(heading.textContent);
      var unique = id;
      var n = 2;
      while (used[unique] || (document.getElementById(unique) && document.getElementById(unique) !== heading)) {
        unique = id + '-' + n;
        n++;
      }
      used[unique] = true;
      heading.id = unique;

      var li = document.createElement('li');
      if (heading.tagName === 'H3') li.className = 'toc-h3';
      var a = document.createElement('a');
      a.href = '#' + unique;
      a.textContent = heading.textContent;
      li.appendChild(a);
      ul.appendChild(li);
    });

    toc.appendChild(ul);
    toc.hidden = false;
  }

  function initProgress() {
    var bar = document.getElementById('progress');
    var article = document.querySelector('article');
    if (!bar || !article) return;

    var ticking = false;
    function update() {
      ticking = false;
      var rect = article.getBoundingClientRect();
      var total = article.offsetHeight - window.innerHeight * 0.6;
      if (total <= 0) {
        bar.style.width = '100%';
        return;
      }
      var scrolled = -rect.top;
      var pct = Math.max(0, Math.min(100, (scrolled / total) * 100));
      bar.style.width = pct.toFixed(2) + '%';
    }

    function onScroll() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
  }

  function initVoicePlayer() {
    var wrap = document.querySelector('[data-voice-player]');
    if (!wrap) return;
    var btn = wrap.querySelector('[data-voice-btn]');
    var labelEl = wrap.querySelector('.voice-label');
    var statusEl = wrap.querySelector('[data-voice-status]');
    if (!btn || !labelEl) return;

    var rawEndpoint = wrap.getAttribute('data-voice-api') || '';
    var endpoint = '/api/voice';
    if (rawEndpoint) {
      try {
        var parsed = new URL(rawEndpoint, window.location.href);
        if (!parsed.pathname || parsed.pathname === '/') {
          parsed.pathname = '/api/voice';
        }
        endpoint = parsed.toString();
      } catch (e) {
        endpoint = rawEndpoint;
      }
    }
    var audio = null;
    var audioUrl = null;
    var state = 'idle';

    function setState(next, text) {
      state = next;
      btn.setAttribute('data-state', next);
      btn.disabled = next === 'loading';
      labelEl.textContent = text;
      if (next === 'playing') {
        btn.setAttribute('aria-label', 'Pause Top Dawg critique');
      } else if (next === 'loading') {
        btn.setAttribute('aria-label', 'Generating Top Dawg critique');
      } else {
        btn.setAttribute('aria-label', 'Listen to Top Dawg critique');
      }
    }

    function showError(msg) {
      if (!statusEl) return;
      if (!msg) {
        statusEl.textContent = '';
        statusEl.hidden = true;
        return;
      }
      statusEl.textContent = msg;
      statusEl.hidden = false;
    }

    btn.addEventListener('click', function () {
      if (state === 'loading') return;
      showError('');

      if (state === 'playing' && audio) {
        audio.pause();
        setState('paused', 'Resume · Top Dawg');
        return;
      }

      if (state === 'paused' && audio) {
        audio.play().then(function () {
          setState('playing', 'Pause');
        }).catch(function () {
          setState('idle', 'Listen · Top Dawg');
          showError('Could not play audio.');
        });
        return;
      }

      if (state === 'idle' && audio && audioUrl) {
        audio.currentTime = 0;
        audio.play().then(function () {
          setState('playing', 'Pause');
        }).catch(function () {
          showError('Could not play audio.');
        });
        return;
      }

      var titleEl = document.querySelector('.article-head h1');
      var contentEl = document.querySelector('.content');
      var title = titleEl ? (titleEl.textContent || '').trim() : document.title;
      var content = contentEl ? ((contentEl.innerText || contentEl.textContent) || '').trim() : '';

      if (!content) {
        showError('No article text found.');
        return;
      }

      setState('loading', 'Generating…');

      fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title, content: content })
      }).then(function (res) {
        if (!res.ok) {
          return res.json().catch(function () { return {}; }).then(function (err) {
            throw new Error(err.error || ('Request failed (' + res.status + ')'));
          });
        }
        return res.blob();
      }).then(function (blob) {
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        audioUrl = URL.createObjectURL(blob);
        audio = new Audio(audioUrl);
        audio.addEventListener('ended', function () {
          setState('idle', 'Listen · Top Dawg');
        });
        audio.addEventListener('error', function () {
          setState('idle', 'Listen · Top Dawg');
          showError('Audio playback failed.');
        });
        return audio.play().then(function () {
          setState('playing', 'Pause');
        });
      }).catch(function (err) {
        setState('idle', 'Listen · Top Dawg');
        showError(err && err.message ? err.message : 'Could not generate voice note.');
      });
    });
  }

  initControls();
  if (document.body.getAttribute('data-page') === 'home') {
    initSearch();
  } else if (document.body.getAttribute('data-page') === 'article') {
    initToc();
    initProgress();
    initVoicePlayer();
  }
})();
