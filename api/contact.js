// Vercel Node.js function. Keep TURNSTILE_SECRET_KEY in Vercel environment variables.
const origins = new Set(['https://sealroll.com', 'https://www.sealroll.com']);
const types = new Set(['Product enquiry / Talep', 'Technical support / Teknik destek', 'General contact / Genel iletisim']);
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (status, code) => res.status(status).json({success:false, code});
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return fail(405, 'method'); }
  if (!origins.has(req.headers.origin)) return fail(403, 'origin');
  if (!(req.headers['content-type'] || '').startsWith('application/json')) return fail(415, 'format');
  if (!process.env.TURNSTILE_SECRET_KEY || !process.env.RESEND_API_KEY) return fail(503, 'unavailable');
  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!body || Array.isArray(body) || JSON.stringify(body).length > 14000) return fail(400, 'invalid');
  } catch (_) { return fail(400, 'invalid'); }
  const field = (key, max, required=true) => {
    const value = body[key];
    if (typeof value !== 'string') return required ? null : '';
    const clean = value.trim();
    return clean.length > max || (required && !clean) ? null : clean;
  };
  const name=field('name',120), company=field('Company',160), email=field('email',254),
    message=field('message',6000), phone=field('Phone',40,false), token=field('token',2048);
  if (!name || !company || !email || !message || phone===null || !token ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !types.has(body['Request type'])) return fail(400,'invalid');
  const language = body.Language === 'tr' ? 'tr' : 'en';
  let verified;
  try {
    const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({secret:process.env.TURNSTILE_SECRET_KEY,response:token}),
      signal:AbortSignal.timeout(10000)
    });
    if (!check.ok) return fail(503,'verification_unavailable');
    verified=await check.json();
  } catch (_) { return fail(503,'verification_unavailable'); }
  if (!verified.success || !['sealroll.com','www.sealroll.com'].includes(verified.hostname) || verified.action!=='contact') return fail(400,'verification');
  // Fixed sender and recipient: visitor input can only set Reply-To and body text.
  try {
    const sent = await fetch('https://api.resend.com/emails', {
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer ' + process.env.RESEND_API_KEY},
      body:JSON.stringify({
        from:'SealRoll Website <website@forms.sealroll.com>',
        to:['info@sealroll.com'],
        reply_to:email,
        subject:language==='tr'?'SealRoll | Yeni web sitesi talebi':'SealRoll | New website enquiry',
        text:[
          'Name: ' + name, 'Company: ' + company, 'Email: ' + email,
          'Phone: ' + phone, 'Request: ' + body['Request type'],
          'Language: ' + language, '', 'Message:', message
        ].join('\n')
      }),
      signal:AbortSignal.timeout(15000)
    });
    let result;
    try { result = await sent.json(); } catch (_) {
      console.error('[contact-delivery]', JSON.stringify({status:sent.status,reason:'non_json_response'}));
      return fail(502,'delivery');
    }
    if (!sent.ok || typeof result?.id !== 'string' || !result.id) {
      console.error('[contact-delivery]', JSON.stringify({status:sent.status,reason:'provider_rejected'}));
      return fail(502,'delivery');
    }
    return res.status(200).json({success:true});
  } catch (error) {
    console.error('[contact-delivery]', JSON.stringify({reason:
      ['TimeoutError','AbortError'].includes(error?.name) ? 'provider_timeout' : 'provider_connection_error'}));
    return fail(502,'delivery');
  }
};
