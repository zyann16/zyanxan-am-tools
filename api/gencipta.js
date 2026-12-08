const { authenticateAndConsume } = require('./_lib/auth');
const { sendJson, readBody } = require('./_lib/http');

const BASE = 'https://gateway.gencipta.com';
const ROUTES = {
  'am-send': { path: '/api/am-generator/send-link', fields: ['email'] },
  'am-verify': { path: '/api/am-generator/verify-link', fields: ['email', 'link'] },
  'capcut-send-code': { path: '/api/capcut/send-code', fields: ['email', 'options'] },
  'capcut-register': { path: '/api/capcut/register', fields: ['email', 'code', 'password', 'options'] },
  'capcut-login': { path: '/api/capcut/login', fields: ['email', 'password', 'options'] },
  'capcut-account': { path: '/api/capcut/account', fields: ['session'] },
  'capcut-search': { path: '/api/capcut/search-templates', fields: ['keyword', 'cursor', 'limit'] },
  'capcut-detail': { path: '/api/capcut/template-detail', fields: ['templateId', 'session'] }
};

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return sendJson(res, 405, { success: false, message: 'Gunakan POST.' }); }
  try {
    await authenticateAndConsume(req);
    const key = process.env.GENCIPTA_API_KEY;
    if (!key) return sendJson(res, 503, { success: false, message: 'GENCIPTA_API_KEY belum dipasang pada Vercel Environment Variables.' });
    const body = await readBody(req);
    const action = String(body.action || '');
    const route = ROUTES[action];
    if (!route) return sendJson(res, 400, { success: false, message: 'Aksi GenCipta tidak dikenal.' });
    const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};
    const outgoing = {};
    for (const field of route.fields) if (payload[field] !== undefined) outgoing[field] = payload[field];
    if (action.startsWith('capcut-') && ['capcut-send-code','capcut-register','capcut-login'].includes(action) && !outgoing.options) outgoing.options = {};
    const response = await fetch(`${BASE}${route.path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(outgoing),
      signal: AbortSignal.timeout(45000)
    });
    const raw = await response.text();
    let result; try { result = JSON.parse(raw); } catch { result = { message: raw.slice(0, 1200) || 'Respons API tidak dapat dibaca.' }; }
    if (!response.ok) return sendJson(res, response.status >= 400 && response.status < 500 ? response.status : 502, { success: false, message: result.message || result.error || `GenCipta merespons HTTP ${response.status}.`, details: result });
    res.setHeader('Cache-Control', 'no-store');
    return sendJson(res, 200, result);
  } catch (error) {
    const status = error.statusCode || (error.name === 'TimeoutError' ? 504 : 500);
    return sendJson(res, status, { success: false, message: error.name === 'TimeoutError' ? 'GenCipta terlalu lama merespons. Coba lagi.' : error.message || 'Permintaan GenCipta gagal.' });
  }
};
