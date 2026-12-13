'use strict';

var DEFAULT_VOICE_ID = 'PGLYevK2rmO3PkjQJZ8N';
var DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
var DEFAULT_ELEVENLABS_MODEL = 'eleven_turbo_v2_5';
var MAX_ARTICLE_CHARS = 16000;
var MAX_SCRIPT_CHARS = 4500; // ~650-750 words, safely under 5 minutes of speech

var TOP_DAWG_SYSTEM_PROMPT = [
  "You are Top Dawg — the Alpha Supreme Husky who has rap-battled and humbled a lot of folks on TikTok, and the chosen voice of reasoning for this blog.",
  "",
  "Deliver a spoken-word voice note reviewing the blog post provided by the user.",
  "",
  "Requirements:",
  "1. Voice & Attitude: Stay locked into Top Dawg — sharp, sarcastic, hilarious, brutally honest, with effortless TikTok rap-battle cadence and alpha husky swagger. Roast weak framing, clichés, or self-importance, while giving credit only if a bar actually lands.",
  "2. Complete Coverage: Address EVERY point, section, and key argument of the blog post in order. Do not skip points or summarize superficially.",
  "3. Preserve the Essence: While making it a severe and funny critique, never lose the essence of the article or what the author is trying to convey. Someone listening instead of reading must still grasp every core idea and takeaway.",
  "4. Final Verdict: Conclude with a clear, punchy verdict from Top Dawg summarizing whether the post stands tall or gets humbled.",
  "5. Spoken Audio Only: Output plain spoken text ready for text-to-speech. Do NOT use markdown, bullet points, asterisks, hashtags, emojis, URLs, or bracketed stage directions.",
  "6. Length Cap: Keep the entire monologue strictly under 650 words so the audio stays under 5 minutes."
].join('\n');

function resolveAllowedOrigin(req, configured) {
  var value = String(configured || '*').trim() || '*';
  if (value === '*') return '*';
  var list = value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  var reqOrigin = req && req.headers && req.headers.origin ? String(req.headers.origin).trim() : '';
  if (reqOrigin && list.indexOf(reqOrigin) !== -1) return reqOrigin;
  return list[0] || '*';
}

function setCorsHeaders(res, origin) {
  res.setHeader('Access-Control-Allow-Origin', origin || '*');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, statusCode, payload, origin) {
  setCorsHeaders(res, origin);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === 'string') {
    try {
      return Promise.resolve(JSON.parse(req.body || '{}'));
    } catch (err) {
      return Promise.reject(new Error('Invalid JSON body.'));
    }
  }
  return new Promise(function (resolve, reject) {
    var chunks = [];
    var total = 0;
    var maxBytes = 1024 * 1024;
    req.on('data', function (chunk) {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', function () {
      try {
        var raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(new Error('Invalid JSON body.'));
      }
    });
    req.on('error', reject);
  });
}

function clampScriptForTts(text) {
  var clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= MAX_SCRIPT_CHARS) return clean;
  var slice = clean.slice(0, MAX_SCRIPT_CHARS);
  var lastStop = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
  if (lastStop > Math.floor(MAX_SCRIPT_CHARS * 0.6)) {
    return slice.slice(0, lastStop + 1).trim();
  }
  return slice.trim();
}

function createVoiceHandler(deps) {
  deps = deps || {};
  var fetchFn = deps.fetch || globalThis.fetch;
  var getEnv = function () {
    return deps.env || process.env;
  };

  return async function voiceHandler(req, res) {
    var env = getEnv();
    var allowedOrigin = resolveAllowedOrigin(req, env.ALLOWED_ORIGIN);
    setCorsHeaders(res, allowedOrigin);

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method not allowed.' }, allowedOrigin);
      return;
    }

    var openAiKey = String(env.OPENAI_API_KEY || '').trim();
    var elevenLabsKey = String(env.ELEVENLABS_API_KEY || '').trim();
    if (!openAiKey || !elevenLabsKey) {
      sendJson(res, 500, { error: 'Server missing OPENAI_API_KEY or ELEVENLABS_API_KEY in .env.' }, allowedOrigin);
      return;
    }

    var body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, { error: err.message || 'Invalid request body.' }, allowedOrigin);
      return;
    }

    var title = String((body && body.title) || 'Untitled').trim();
    var content = String((body && body.content) || '').trim();
    if (!content) {
      sendJson(res, 400, { error: 'Article content is required.' }, allowedOrigin);
      return;
    }

    if (content.length > MAX_ARTICLE_CHARS) {
      content = content.slice(0, MAX_ARTICLE_CHARS);
    }

    var openAiModel = String(env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL).trim() || DEFAULT_OPENAI_MODEL;
    var voiceId = String(env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID).trim() || DEFAULT_VOICE_ID;
    var elevenLabsModel = String(env.ELEVENLABS_MODEL_ID || DEFAULT_ELEVENLABS_MODEL).trim() || DEFAULT_ELEVENLABS_MODEL;

    try {
      var aiRes = await fetchFn('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + openAiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: openAiModel,
          temperature: 0.85,
          max_tokens: 1000,
          messages: [
            { role: 'system', content: TOP_DAWG_SYSTEM_PROMPT },
            { role: 'user', content: 'Article Title: ' + title + '\n\nArticle Content:\n' + content }
          ]
        })
      });

      if (!aiRes.ok) {
        var aiErrText = await aiRes.text();
        sendJson(res, 502, { error: 'OpenAI critique failed (' + aiRes.status + '). ' + aiErrText.slice(0, 200) }, allowedOrigin);
        return;
      }

      var aiData = await aiRes.json();
      var rawScript = aiData &&
        aiData.choices &&
        aiData.choices[0] &&
        aiData.choices[0].message &&
        aiData.choices[0].message.content;

      var scriptText = clampScriptForTts(rawScript);
      if (!scriptText) {
        sendJson(res, 502, { error: 'OpenAI returned an empty critique.' }, allowedOrigin);
        return;
      }

      var ttsRes = await fetchFn('https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(voiceId), {
        method: 'POST',
        headers: {
          'xi-api-key': elevenLabsKey,
          'Content-Type': 'application/json',
          'Accept': 'audio/mpeg'
        },
        body: JSON.stringify({
          text: scriptText,
          model_id: elevenLabsModel,
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.78
          }
        })
      });

      if (!ttsRes.ok) {
        var ttsErrText = await ttsRes.text();
        sendJson(res, 502, { error: 'ElevenLabs voice generation failed (' + ttsRes.status + '). ' + ttsErrText.slice(0, 200) }, allowedOrigin);
        return;
      }

      var audioBuf = Buffer.from(await ttsRes.arrayBuffer());
      res.statusCode = 200;
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', String(audioBuf.length));
      res.end(audioBuf);
    } catch (err) {
      sendJson(res, 500, { error: (err && err.message) || 'Voice generation failed.' }, allowedOrigin);
    }
  };
}

var defaultHandler = createVoiceHandler();
defaultHandler.createVoiceHandler = createVoiceHandler;
defaultHandler.TOP_DAWG_SYSTEM_PROMPT = TOP_DAWG_SYSTEM_PROMPT;
defaultHandler.DEFAULT_VOICE_ID = DEFAULT_VOICE_ID;
defaultHandler.clampScriptForTts = clampScriptForTts;

module.exports = defaultHandler;
