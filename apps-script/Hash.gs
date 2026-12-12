// Content hashes for sync decisions and stable image filenames.

function bytesToHex(bytes) {
  var out = [];
  for (var i = 0; i < bytes.length; i++) {
    var value = bytes[i];
    if (value < 0) value += 256;
    var hex = value.toString(16);
    out.push(hex.length === 1 ? '0' + hex : hex);
  }
  return out.join('');
}

function sha256Text(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text || ''), Utilities.Charset.UTF_8);
  return bytesToHex(bytes);
}

function sha256Bytes(bytes) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  return bytesToHex(digest);
}
