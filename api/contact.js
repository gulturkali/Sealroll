// Vercel Node.js function. Keep TURNSTILE_SECRET_KEY in Vercel environment variables.
const origins = new Set(['https://sealroll.com', 'https://www.sealroll.com']);
const types = new Set(['Product enquiry / Talep', 'Technical support / Teknik destek', 'General contact / Genel iletisim']);
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (status, code) => res.status(status).json({success:false, code});
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return fail(405, 'method'); }
  if (!origins.has(req.headers.origin)) return fail(403, 'origin');
  if (!(req.headers['content-type'] || '').startsWith('application/json')) return fail(415, 'format');
  if (!process.env.TURNSTILE_SECRET_KEY) return fail(503, 'unavailable');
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
  // The recipient and service settings are fixed server-side, never taken from the browser.
  try {
    const sent = await fetch('https://formsubmit.co/ajax/info@sealroll.com', {
      method:'POST', headers:{'Content-Type':'application/json','Accept':'application/json',
        'Referer':'https://www.sealroll.com/','Origin':'https://www.sealroll.com'},
      body:JSON.stringify({name,Company:company,email,Phone:phone,message,
        Request_type:body['Request type'],Language:language,
        _subject:language==='tr'?'SealRoll | Yeni web sitesi talebi':'SealRoll | New website enquiry',
        _template:'table',_captcha:'false',_url:'https://www.sealroll.com/'}),
      signal:AbortSignal.timeout(15000)
    });
    // Log only diagnostic categories, never form fields, tokens or response bodies.
    const responseText = await sent.text();
    let result;
    try { result = JSON.parse(responseText); } catch (_) {
      console.error('[contact-delivery]', JSON.stringify({
        status:sent.status, reason:'non_json_response',
        html:/<!doctype html|<html/i.test(responseText),
        challenge:/cloudflare|just a moment|challenge-platform/i.test(responseText)
      }));
      return fail(502,'delivery');
    }
    const providerMessage = typeof result?.message === 'string' ? result.message : '';
    const activation = /activat|confirm your email/i.test(providerMessage);
    if (!sent.ok || ![true,'true'].includes(result?.success) || activation) {
      const reason = activation ? 'activation_required'
        : /captcha|robot/i.test(providerMessage) ? 'captcha_required'
        : /limit|too many|quota/i.test(providerMessage) ? 'rate_limit'
        : /email|e-mail/i.test(providerMessage) ? 'email_rejected'
        : /ajax/i.test(providerMessage) ? 'ajax_rejected'
        : /origin|referer|referrer|domain|url/i.test(providerMessage) ? 'source_rejected'
        : /block|forbidden|denied/i.test(providerMessage) ? 'access_denied'
        : /empty|required|missing/i.test(providerMessage) ? 'missing_fields'
        : 'provider_rejected';
      console.error('[contact-delivery]', JSON.stringify({status:sent.status, reason,
        successType:typeof result?.success, accepted:[true,'true'].includes(result?.success)}));
      return fail(502,'delivery');
    }
    return res.status(200).json({success:true});
  } catch (error) {
    console.error('[contact-delivery]', JSON.stringify({reason:
      ['TimeoutError','AbortError'].includes(error?.name) ? 'provider_timeout' : 'provider_connection_error'}));
    return fail(502,'delivery');
  }
};
