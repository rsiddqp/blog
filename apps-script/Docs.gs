// Google Drive folder scanning and Google Docs -> HTML conversion.

function listDocsInFolder(folderId) {
  var folder = DriveApp.getFolderById(folderId);
  var files = folder.getFilesByType(MimeType.GOOGLE_DOCS);
  var docs = [];
  while (files.hasNext()) {
    var file = files.next();
    if (file.isTrashed()) continue;
    docs.push({
      id: file.getId(),
      title: String(file.getName() || '').trim() || 'Untitled',
      created: stableIso(file.getDateCreated()),
      updated: stableIso(file.getLastUpdated())
    });
  }
  docs.sort(function (a, b) {
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return docs;
}

function headingTagFor(heading) {
  switch (heading) {
    case DocumentApp.ParagraphHeading.TITLE:
    case DocumentApp.ParagraphHeading.HEADING1:
    case DocumentApp.ParagraphHeading.HEADING2:
      return 'h2';
    case DocumentApp.ParagraphHeading.HEADING3:
      return 'h3';
    case DocumentApp.ParagraphHeading.HEADING4:
    case DocumentApp.ParagraphHeading.HEADING5:
    case DocumentApp.ParagraphHeading.HEADING6:
      return 'h4';
    default:
      return 'p';
  }
}

function isHeadingParagraph(heading) {
  return heading === DocumentApp.ParagraphHeading.TITLE ||
    heading === DocumentApp.ParagraphHeading.HEADING1 ||
    heading === DocumentApp.ParagraphHeading.HEADING2 ||
    heading === DocumentApp.ParagraphHeading.HEADING3 ||
    heading === DocumentApp.ParagraphHeading.HEADING4 ||
    heading === DocumentApp.ParagraphHeading.HEADING5 ||
    heading === DocumentApp.ParagraphHeading.HEADING6;
}

function formatTextElement(textEl) {
  var raw = textEl.getText();
  if (!raw) return { html: '', hasText: false, allMono: true };
  var indices = textEl.getTextAttributeIndices();
  var out = [];
  var allMono = true;
  var hasNonSpace = false;

  for (var i = 0; i < indices.length; i++) {
    var start = indices[i];
    var end = i + 1 < indices.length ? indices[i + 1] : raw.length;
    var chunk = raw.slice(start, end);
    if (!chunk) continue;

    if (/\S/.test(chunk)) hasNonSpace = true;

    var mono = isMonospace(textEl.getFontFamily(start));
    if (!mono && /\S/.test(chunk)) allMono = false;

    var link = safeUrl(textEl.getLinkUrl(start));
    var bold = Boolean(textEl.isBold(start));
    var italic = Boolean(textEl.isItalic(start));
    var strike = Boolean(textEl.isStrikethrough(start));

    var rendered = escapeHtml(chunk).replace(/\u000b/g, '<br>');
    if (mono) rendered = '<code>' + rendered + '</code>';
    if (bold) rendered = '<strong>' + rendered + '</strong>';
    if (italic) rendered = '<em>' + rendered + '</em>';
    if (strike) rendered = '<del>' + rendered + '</del>';
    if (link) rendered = '<a href="' + escapeHtml(link) + '">' + rendered + '</a>';

    out.push(rendered);
  }

  return {
    html: out.join(''),
    hasText: hasNonSpace,
    allMono: hasNonSpace && allMono
  };
}

function storeInlineImage(inlineImage, docId, imageMap, state) {
  var blob = inlineImage.getBlob();
  var bytes = blob.getBytes();
  var hash = sha256Bytes(bytes);
  var ext = extensionFor(blob.getContentType());
  var relPath = 'media/' + safeId(docId) + '/' + hash.slice(0, 16) + '.' + ext;

  if (!imageMap[relPath]) {
    imageMap[relPath] = {
      path: relPath,
      hash: hash,
      bytes: bytes,
      contentType: blob.getContentType()
    };
  }
  if (!state.thumbnail) state.thumbnail = relPath;

  var alt = String(inlineImage.getAltDescription() || inlineImage.getAltTitle() || '').trim();
  return '<img src="' + escapeHtml(relPath) + '" alt="' + escapeHtml(alt) + '" loading="lazy">';
}

function extractInlineContent(container, docId, imageMap, state) {
  var parts = [];
  var hasText = false;
  var hasImage = false;
  var onlyImage = true;
  var allMono = true;
  var rawTextParts = [];

  for (var i = 0; i < container.getNumChildren(); i++) {
    var child = container.getChild(i);
    var type = child.getType();

    if (type === DocumentApp.ElementType.TEXT) {
      var textEl = child.asText();
      var textStr = textEl.getText();
      rawTextParts.push(textStr);
      var formatted = formatTextElement(textEl);
      parts.push(formatted.html);
      if (formatted.hasText) {
        hasText = true;
        onlyImage = false;
        if (!formatted.allMono) allMono = false;
      }
    } else if (type === DocumentApp.ElementType.INLINE_IMAGE) {
      var imgHtml = storeInlineImage(child.asInlineImage(), docId, imageMap, state);
      parts.push(imgHtml);
      hasImage = true;
    } else if (type === DocumentApp.ElementType.HORIZONTAL_RULE) {
      parts.push('<hr>');
      onlyImage = false;
      allMono = false;
    } else if (type === DocumentApp.ElementType.EQUATION) {
      var eqText = child.asEquation().getText();
      if (eqText) {
        parts.push('<code>' + escapeHtml(eqText) + '</code>');
        rawTextParts.push(eqText);
        hasText = true;
      }
      onlyImage = false;
      allMono = false;
    }
  }

  return {
    html: parts.join(''),
    text: rawTextParts.join(''),
    hasText: hasText,
    hasImage: hasImage,
    onlyImage: hasImage && onlyImage && !hasText,
    allMono: hasText && !hasImage && allMono
  };
}

function extractTableHtml(table, docId, imageMap, state) {
  var rows = table.getNumRows();
  if (!rows) return '';
  var hasHeader = rows > 1;
  var headHtml = '';
  var bodyRows = [];

  for (var r = 0; r < rows; r++) {
    var row = table.getRow(r);
    var cellTag = hasHeader && r === 0 ? 'th' : 'td';
    var cells = [];
    for (var c = 0; c < row.getNumCells(); c++) {
      var cell = row.getCell(c);
      var cellParts = [];
      for (var k = 0; k < cell.getNumChildren(); k++) {
        var child = cell.getChild(k);
        if (child.getType() === DocumentApp.ElementType.PARAGRAPH) {
          var info = extractInlineContent(child.asParagraph(), docId, imageMap, state);
          if (info.html) cellParts.push(info.html);
        } else if (child.getType() === DocumentApp.ElementType.LIST_ITEM) {
          var listInfo = extractInlineContent(child.asListItem(), docId, imageMap, state);
          if (listInfo.html) cellParts.push(listInfo.html);
        }
      }
      cells.push('<' + cellTag + '>' + cellParts.join('<br>') + '</' + cellTag + '>');
    }
    var tr = '<tr>' + cells.join('') + '</tr>';
    if (hasHeader && r === 0) {
      headHtml = '<thead>' + tr + '</thead>';
    } else {
      bodyRows.push(tr);
    }
  }

  var bodyHtml = bodyRows.length ? '<tbody>' + bodyRows.join('') + '</tbody>' : '';
  return '<table>' + headHtml + bodyHtml + '</table>';
}

function extractDocContent(docId, docTitle) {
  var doc = DocumentApp.openById(docId);
  var body = doc.getBody();
  var plain = plainBody(body.getText(), docTitle);

  var imageMap = {};
  var state = { thumbnail: '' };
  var blocks = [];
  var listBuffer = [];
  var skippedLeadingTitle = false;

  function flushList() {
    if (!listBuffer.length) return;
    blocks.push({ type: 'html', html: renderList(listBuffer) });
    listBuffer = [];
  }

  var count = body.getNumChildren();
  for (var i = 0; i < count; i++) {
    var child = body.getChild(i);
    var type = child.getType();

    if (type === DocumentApp.ElementType.LIST_ITEM) {
      var listItem = child.asListItem();
      var listInfo = extractInlineContent(listItem, docId, imageMap, state);
      listBuffer.push({
        level: listItem.getNestingLevel(),
        ordered: isOrderedGlyphName(listItem.getGlyphType()),
        inner: listInfo.html
      });
      continue;
    }

    flushList();

    if (type === DocumentApp.ElementType.PARAGRAPH) {
      var p = child.asParagraph();
      var heading = p.getHeading();
      var info = extractInlineContent(p, docId, imageMap, state);

      if (!info.hasText && !info.hasImage) continue;

      if (!skippedLeadingTitle && blocks.length === 0 && docTitle && sameText(info.text, docTitle)) {
        skippedLeadingTitle = true;
        continue;
      }

      if (info.onlyImage) {
        blocks.push({ type: 'html', html: '<figure>' + info.html + '</figure>' });
        continue;
      }

      if (!isHeadingParagraph(heading) && info.allMono) {
        blocks.push({ type: 'code', text: info.text.replace(/\u000b/g, '\n') });
        continue;
      }

      var indent = p.getIndentStart();
      if (!isHeadingParagraph(heading) && indent !== null && indent >= QUOTE_INDENT_POINTS) {
        blocks.push({ type: 'quote', html: info.html });
        continue;
      }

      var tag = headingTagFor(heading);
      blocks.push({ type: 'html', html: '<' + tag + '>' + info.html + '</' + tag + '>' });
    } else if (type === DocumentApp.ElementType.TABLE) {
      var tableHtml = extractTableHtml(child.asTable(), docId, imageMap, state);
      if (tableHtml) blocks.push({ type: 'html', html: tableHtml });
    } else if (type === DocumentApp.ElementType.HORIZONTAL_RULE) {
      blocks.push({ type: 'html', html: '<hr>' });
    }
  }

  flushList();

  var images = Object.keys(imageMap).sort().map(function (path) {
    return imageMap[path];
  });
  var imageHashes = images.map(function (img) {
    return img.hash;
  });
  var mediaPaths = images.map(function (img) {
    return img.path;
  });

  return {
    html: mergeBlocks(blocks),
    plain: plain,
    excerpt: excerpt(plain),
    minutes: readingMinutes(plain),
    thumbnail: state.thumbnail,
    images: images,
    imageHashes: imageHashes,
    mediaPaths: mediaPaths
  };
}
