// Minimal GitHub REST API client for reading config/manifest and committing static site changes.

function getBlogConfig() {
  var props = PropertiesService.getScriptProperties();
  var folderId = String(props.getProperty('DRIVE_FOLDER_ID') || '').trim();
  var token = String(props.getProperty('GITHUB_TOKEN') || '').trim();
  var repo = String(props.getProperty('GITHUB_REPO') || '').trim();
  var branch = String(props.getProperty('GITHUB_BRANCH') || 'main').trim() || 'main';

  if (!folderId) throw new Error('Missing Script Property: DRIVE_FOLDER_ID');
  if (!token) throw new Error('Missing Script Property: GITHUB_TOKEN');
  if (!repo || repo.indexOf('/') === -1) throw new Error('Missing or invalid Script Property: GITHUB_REPO (expected owner/repo)');

  return {
    folderId: folderId,
    token: token,
    repo: repo,
    branch: branch
  };
}

function githubRequest(config, method, path, payload, allow404) {
  var url = 'https://api.github.com/repos/' + config.repo + path;
  var options = {
    method: method,
    muteHttpExceptions: true,
    headers: {
      Authorization: 'Bearer ' + config.token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'blogbaker-apps-script'
    }
  };
  if (payload !== undefined) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(payload);
  }

  var response = UrlFetchApp.fetch(url, options);
  var code = response.getResponseCode();
  var body = response.getContentText();

  if (allow404 && code === 404) return null;
  if (code < 200 || code >= 300) {
    throw new Error('GitHub API ' + method + ' ' + path + ' failed (' + code + '): ' + body);
  }
  return body ? JSON.parse(body) : {};
}

function githubGetFile(config, filePath) {
  var encoded = encodeFilePath(filePath);
  var ref = encodeURIComponent(config.branch);
  var res = githubRequest(config, 'get', '/contents/' + encoded + '?ref=' + ref, undefined, true);
  if (!res || !res.content) return '';
  var clean = String(res.content).replace(/\s+/g, '');
  return Utilities.newBlob(Utilities.base64Decode(clean)).getDataAsString('UTF-8');
}

function githubGetBranchState(config) {
  var refPath = '/git/ref/heads/' + encodeFilePath(config.branch);
  var refData = githubRequest(config, 'get', refPath);
  var commitSha = refData.object.sha;
  var commitData = githubRequest(config, 'get', '/git/commits/' + commitSha);
  var treeSha = commitData.tree.sha;
  var treeData = githubRequest(config, 'get', '/git/trees/' + treeSha + '?recursive=1');

  var shaByPath = {};
  var paths = [];
  (treeData.tree || []).forEach(function (entry) {
    if (entry.type === 'blob') {
      shaByPath[entry.path] = entry.sha;
      paths.push(entry.path);
    }
  });

  return {
    commitSha: commitSha,
    treeSha: treeSha,
    shaByPath: shaByPath,
    paths: paths
  };
}

function gitBlobShaForBytes(bytes) {
  var header = Utilities.newBlob('', 'text/plain').setDataFromString('blob ' + bytes.length + '\u0000', 'UTF-8').getBytes();
  var combined = new Array(header.length + bytes.length);
  for (var i = 0; i < header.length; i++) combined[i] = header[i];
  for (var j = 0; j < bytes.length; j++) combined[header.length + j] = bytes[j];
  return bytesToHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_1, combined));
}

function githubCreateBlob(config, content, encoding) {
  var res = githubRequest(config, 'post', '/git/blobs', {
    content: content,
    encoding: encoding
  });
  return res.sha;
}

function githubCommitChanges(config, state, filesToWrite, pathsToRemove, message) {
  var treeEntries = [];

  (filesToWrite || []).forEach(function (file) {
    var bytes = file.bytes !== undefined
      ? file.bytes
      : Utilities.newBlob('', 'text/plain').setDataFromString(String(file.contentText || ''), 'UTF-8').getBytes();
    var expectedSha = gitBlobShaForBytes(bytes);
    if (state.shaByPath[file.path] === expectedSha) return;

    var sha = file.bytes !== undefined
      ? githubCreateBlob(config, Utilities.base64Encode(bytes), 'base64')
      : githubCreateBlob(config, String(file.contentText || ''), 'utf-8');

    treeEntries.push({
      path: file.path,
      mode: '100644',
      type: 'blob',
      sha: sha
    });
  });

  (pathsToRemove || []).forEach(function (path) {
    treeEntries.push({
      path: path,
      mode: '100644',
      type: 'blob',
      sha: null
    });
  });

  if (!treeEntries.length) return false;

  var newTree = githubRequest(config, 'post', '/git/trees', {
    base_tree: state.treeSha,
    tree: treeEntries
  });

  var newCommit = githubRequest(config, 'post', '/git/commits', {
    message: message,
    tree: newTree.sha,
    parents: [state.commitSha]
  });

  githubRequest(config, 'patch', '/git/refs/heads/' + encodeFilePath(config.branch), {
    sha: newCommit.sha
  });

  return true;
}
