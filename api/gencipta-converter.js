const { authenticateAndConsume } = require('./_lib/auth');
module.exports.config = { api: { bodyParser: false } };

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); res.statusCode = 405; return res.end(JSON.stringify({ success:false, message:'Gunakan POST.' })); }
  try {
    await authenticateAndConsume(req);
    const key = process.env.GENCIPTA_API_KEY;
    if (!key) { res.statusCode=503; res.setHeader('Content-Type','application/json'); return res.end(JSON.stringify({success:false,message:'GENCIPTA_API_KEY belum dipasang pada Vercel.'})); }
    const kind = new URL(req.url, 'https://local.invalid').searchParams.get('type');
    const path = kind === 'image' ? '/api/v2/converter/image' : kind === 'pdf' ? '/api/v2/converter/pdf' : null;
    if (!path) { res.statusCode=400; res.setHeader('Content-Type','application/json'); return res.end(JSON.stringify({success:false,message:'Jenis converter tidak valid.'})); }
    const contentType = req.headers['content-type'] || '';
    if (!contentType.toLowerCase().startsWith('multipart/form-data;')) { res.statusCode=400; res.setHeader('Content-Type','application/json'); return res.end(JSON.stringify({success:false,message:'File harus dikirim sebagai multipart/form-data.'})); }
    const upstream = await fetch(`https://gateway.gencipta.com${path}`, {
      method: 'POST',
      headers: { 'Content-Type': contentType, Authorization: `Bearer ${key}`, Accept: '*/*' },
      body: req,
      duplex: 'half',
      signal: AbortSignal.timeout(90000)
    });
    if (!upstream.ok) {
      const message = await upstream.text();
      res.statusCode = upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502;
      res.setHeader('Content-Type','application/json; charset=utf-8');
      return res.end(JSON.stringify({success:false,message:message.slice(0,1200)||`Converter gagal (HTTP ${upstream.status}).`}));
    }
    res.statusCode=200;
    res.setHeader('Content-Type',upstream.headers.get('content-type')||'application/octet-stream');
    res.setHeader('Cache-Control','no-store');
    const disposition=upstream.headers.get('content-disposition'); if(disposition)res.setHeader('Content-Disposition',disposition);
    const buffer=Buffer.from(await upstream.arrayBuffer());
    return res.end(buffer);
  } catch(error) {
    res.statusCode=error.statusCode||(error.name==='TimeoutError'?504:500);
    res.setHeader('Content-Type','application/json; charset=utf-8');
    return res.end(JSON.stringify({success:false,message:error.name==='TimeoutError'?'Konversi terlalu lama. Coba file yang lebih kecil.':error.message||'Konversi gagal.'}));
  }
};
