const language = new URLSearchParams(location.search).get('lang') === 'tr' ? 'tr' : 'en';
document.documentElement.lang = language;
if (language === 'tr') {
 document.title = 'SealRoll | Teşekkürler';
 document.getElementById('title').textContent = 'İletişime geçtiğiniz için teşekkürler.';
 document.getElementById('message').textContent = 'Form doğrulamasını tamamladıktan sonra talebiniz işleme alınmak üzere gönderilir. Ekibimiz e-posta üzerinden sizinle iletişime geçecektir.';
 document.getElementById('back').textContent = 'SealRoll’e dön';
}
try { localStorage.setItem('sealroll-language', language); } catch (_) {}
