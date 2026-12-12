// Full-folder reconciliation and scheduled sync entrypoint.

function sync(options) {
  options = options || {};
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    Logger.log('Skipped sync: another sync is already running.');
    return;
  }

  try {
    var config = getBlogConfig();
    var docs = listDocsInFolder(config.folderId);
    var siteText = githubGetFile(config, 'data/site.json');
    var manifestText = githubGetFile(config, 'data/manifest.json');
    var siteConfig = siteText ? JSON.parse(siteText) : {};
    var site = normalizeSite(siteConfig);
    var manifest = readManifest(manifestText);

    if (shouldSkipEmptyFolder(docs.length, manifest.folderId, config.folderId)) {
      Logger.log('Skipped sync: Drive folder is empty and site has not been initialized for this folder yet.');
      return;
    }

    var signature = sha256Text(signatureSource(docs, siteText));
    if (
      !options.force &&
      manifest.folderId === config.folderId &&
      manifest.signature === signature &&
      manifest.rendererVersion === RENDERER_VERSION
    ) {
      Logger.log('No changes detected.');
      return;
    }

    var branchState = githubGetBranchState(config);
    var slugs = assignSlugs(docs, manifest.posts);
    var redirects = planRedirects(docs, slugs, manifest.posts, manifest.redirects);

    var posts = [];
    var nextManifestPosts = {};
    var newImageFiles = [];
    var keptMediaPaths = [];

    docs.forEach(function (doc) {
      var prev = manifest.posts[doc.id];
      var canReuse = !options.force &&
        prev &&
        prev.updated === doc.updated &&
        prev.title === doc.title &&
        typeof prev.html === 'string' &&
        (prev.mediaPaths || []).every(function (p) { return Boolean(branchState.shaByPath[p]); });

      var extracted;
      if (canReuse) {
        extracted = {
          html: prev.html,
          plain: prev.plain || '',
          excerpt: prev.excerpt || '',
          minutes: prev.minutes || 1,
          thumbnail: prev.thumbnail || '',
          images: [],
          imageHashes: prev.imageHashes || [],
          mediaPaths: prev.mediaPaths || []
        };
      } else {
        extracted = extractDocContent(doc.id, doc.title);
      }

      var published = (prev && prev.published) ? prev.published : doc.created;
      var slug = slugs[doc.id];

      var post = presentPost({
        slug: slug,
        title: doc.title,
        excerpt: extracted.excerpt,
        plain: extracted.plain,
        published: published,
        updated: doc.updated,
        minutes: extracted.minutes,
        thumbnail: extracted.thumbnail,
        html: extracted.html,
        imageHashes: extracted.imageHashes
      }, site);

      posts.push(post);

      nextManifestPosts[doc.id] = {
        id: doc.id,
        slug: slug,
        title: doc.title,
        published: published,
        updated: doc.updated,
        excerpt: post.excerpt,
        plain: post.plain,
        minutes: post.minutes,
        thumbnail: post.thumbnail,
        html: post.html,
        imageHashes: post.imageHashes,
        mediaPaths: extracted.mediaPaths
      };

      extracted.images.forEach(function (img) {
        newImageFiles.push({ path: img.path, bytes: img.bytes });
      });
      extracted.mediaPaths.forEach(function (p) {
        keptMediaPaths.push(p);
      });
    });

    var currentIds = {};
    docs.forEach(function (doc) { currentIds[doc.id] = true; });
    var removedTitles = [];
    Object.keys(manifest.posts || {}).forEach(function (id) {
      if (!currentIds[id] && manifest.posts[id] && manifest.posts[id].title) {
        removedTitles.push(manifest.posts[id].title);
      }
    });

    var pagesSig = sha256Text(pagesSignatureSource(posts, redirects, siteText, RENDERER_VERSION));
    if (
      !options.force &&
      manifest.folderId === config.folderId &&
      manifest.pagesSig === pagesSig &&
      removedTitles.length === 0
    ) {
      Logger.log('Page output unchanged.');
      return;
    }

    var renderedFiles = renderBlogFiles(site, posts, redirects, {});
    var nextManifest = {
      folderId: config.folderId,
      rendererVersion: RENDERER_VERSION,
      signature: signature,
      pagesSig: pagesSig,
      posts: nextManifestPosts,
      redirects: redirects
    };

    var filesToWrite = [];
    var nextPaths = ['data/manifest.json'];

    Object.keys(renderedFiles).forEach(function (path) {
      filesToWrite.push({ path: path, contentText: renderedFiles[path] });
      nextPaths.push(path);
    });

    filesToWrite.push({
      path: 'data/manifest.json',
      contentText: JSON.stringify(nextManifest, null, 2) + '\n'
    });

    newImageFiles.forEach(function (img) {
      filesToWrite.push(img);
    });
    keptMediaPaths.forEach(function (path) {
      if (nextPaths.indexOf(path) === -1) nextPaths.push(path);
    });

    var deletes = pathsToDelete(branchState.paths, nextPaths);
    var message = commitMessage(posts.length, removedTitles);
    var committed = githubCommitChanges(config, branchState, filesToWrite, deletes, message);

    Logger.log(committed ? 'Published update: ' + message : 'No repository file changes needed.');
  } finally {
    lock.releaseLock();
  }
}

function forceFullSync() {
  sync({ force: true });
}

function installTrigger() {
  removeTriggers();
  ScriptApp.newTrigger('sync').timeBased().everyMinutes(15).create();
  Logger.log('Installed 15-minute sync trigger.');
}

function removeTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'sync') {
      ScriptApp.deleteTrigger(trigger);
    }
  });
}

function runSelfTest() {
  var failures = runPureTests();
  if (failures.length) {
    throw new Error('Self-test failed:\n' + failures.join('\n'));
  }
  Logger.log('All pure tests passed.');
}
