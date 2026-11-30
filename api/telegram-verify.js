// Fantasy Edge IQ — Telegram pristup (jedan fajl, bez dodatnih zavisnosti)
//
//   GET  /api/telegram-verify   -> { unlocked: true|false, mode: 'verified'|'not_configured' }
//   POST /api/telegram-verify   -> provjeri Telegram login + clanstvo u kanalu, postavi cookie
//
// Potrebne env varijable na Vercelu:
//   TELEGRAM_BOT_TOKEN   (BotFather)
//   TELEGRAM_CHAT_ID     (-100... numericni id kanala)
//   GATE_SECRET          (bilo koji dugacak random string)
// Ako neka nedostaje -> ruta vraca mode:'not_configured' i sajt se ne zakljucava.

// Zajednicki helperi za Telegram provjeru (nije ruta — folder pocinje sa "_").
// Koristi samo Node built-in module + globalni fetch (Node 18+ na Vercelu).

const crypto = require('crypto');

const COOKIE = 'feiq_pass';

function env(name) {
  const v = process.env[name];
  return v && String(v).trim() ? String(v).trim() : null;
}

function config() {
  return {
    token: env('TELEGRAM_BOT_TOKEN'),
    chatId: env('TELEGRAM_CHAT_ID'),
    secret: env('GATE_SECRET')
  };
}

// --- Telegram Login Widget: provjera potpisa ------------------------------------------------
// hash = HMAC_SHA256(data_check_string, SHA256(bot_token))
function verifyTelegramHash(botToken, user) {
  if (!user || !user.hash) return false;
  const data = { ...user };
  const hash = String(data.hash).toLowerCase();
  delete data.hash;

  // auth_date ne smije biti stariji od 24h (sprecava replay starih prijava)
  const authDate = parseInt(data.auth_date, 10);
  if (!isFinite(authDate) || Date.now() / 1000 - authDate > 86400) return false;

  const checkString = Object.keys(data)
    .filter((k) => data[k] !== undefined && data[k] !== null && data[k] !== '')
    .sort()
    .map((k) => `${k}=${data[k]}`)
    .join('\n');

  const secretKey = crypto.createHash('sha256').update(botToken).digest();
  const expected = crypto.createHmac('sha256', secretKey).update(checkString).digest('hex');
  if (expected.length !== hash.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(hash, 'hex'));
}

// --- Provjera clanstva u kanalu --------------------------------------------------------------
async function isChannelMember(botToken, chatId, userId) {
  const url = `https://api.telegram.org/bot${botToken}/getChatMember?chat_id=${encodeURIComponent(chatId)}&user_id=${encodeURIComponent(userId)}`;
  let j = null;
  try {
    const r = await fetch(url, { method: 'GET' });
    j = await r.json().catch(() => null);
  } catch (e) {
    return { member: false, error: 'telegram_unreachable' };
  }
  if (!j || !j.ok) {
    // 400: user not found / not a member | 403: bot nije admin u kanalu
    return { member: false, error: j && j.description ? j.description : 'telegram_error' };
  }
  const status = (j.result && j.result.status) || '';
  const member = status === 'creator' || status === 'administrator' || status === 'member'
    || (status === 'restricted' && j.result.is_member === true);
  return { member, status };
}

// --- Potpisani "pass" cookie -----------------------------------------------------------------
function signPass(secret, userId, ttlDays) {
  const exp = Date.now() + ttlDays * 86400000;
  const payload = `${userId}.${exp}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex').slice(0, 40);
  return { value: `${payload}.${sig}`, maxAge: Math.floor(ttlDays * 86400) };
}

function verifyPass(secret, value) {
  if (!value) return null;
  const parts = String(value).split('.');
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(`${userId}.${exp}`).digest('hex').slice(0, 40);
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (!isFinite(parseInt(exp, 10)) || parseInt(exp, 10) < Date.now()) return null;
  return { userId };
}

function readCookie(req, name) {
  const raw = (req.headers && (req.headers.cookie || req.headers.Cookie)) || '';
  const m = new RegExp('(?:^|; )' + name + '=([^;]*)').exec(raw);
  return m ? decodeURIComponent(m[1]) : null;
}

function setCookie(res, name, value, maxAge, secure = true) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
    'SameSite=Lax'
  ];
  if (secure) parts.push('Secure');
  const prev = res.getHeader && res.getHeader('Set-Cookie');
  const arr = prev ? (Array.isArray(prev) ? prev.concat(parts.join('; ')) : [prev, parts.join('; ')]) : [parts.join('; ')];
  res.setHeader && res.setHeader('Set-Cookie', arr);
}


const DAYS = 7;

function readJson(req) {
  return new Promise((resolve) => {
    if (req.body && typeof req.body === 'object') return resolve(req.body);
    if (typeof req.body === 'string') { try { return resolve(JSON.parse(req.body)); } catch (e) { return resolve(null); } }
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : null); } catch (e) { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { token, chatId, secret } = config();

  // ---------- GET: status pristupa ----------
  if (req.method === 'GET' || req.method === 'HEAD') {
    if (!secret) return res.status(200).json({ ok: true, unlocked: false, mode: 'not_configured' });
    const pass = verifyPass(secret, readCookie(req, COOKIE));
    if (pass) return res.status(200).json({ ok: true, unlocked: true, mode: 'verified' });
    return res.status(200).json({ ok: true, unlocked: false, mode: 'verified' });
  }

  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method_not_allowed' });

  // ---------- POST: provjera prijave ----------
  if (!token || !chatId || !secret) return res.status(501).json({ ok: false, error: 'not_configured' });

  const user = await readJson(req);
  if (!user || !user.id || !user.hash) return res.status(400).json({ ok: false, error: 'bad_payload' });
  if (!verifyTelegramHash(token, user)) return res.status(401).json({ ok: false, error: 'bad_signature' });

  const check = await isChannelMember(token, chatId, user.id);
  if (!check.member) return res.status(403).json({ ok: false, error: 'not_member', detail: check.error || check.status || null });

  const pass = signPass(secret, String(user.id), DAYS);
  setCookie(res, COOKIE, pass.value, pass.maxAge, true);
  return res.status(200).json({ ok: true, member: true, days: DAYS, first_name: user.first_name || null });
};
