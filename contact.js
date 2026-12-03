(() => {
  const form=document.querySelector('.request-form');
  if (!form) return;
  const button=form.querySelector('button[type="submit"]');
  const status=document.getElementById('contact-status');
  let busy=false;
  const copy={
    en:{verify:'Please complete the verification in the form.',sending:'Sending…',success:'Thank you. Your request has been submitted. Our team will respond by email.',error:'We could not confirm your submission. Your message is still here. Please try again or email info@sealroll.com. If you already received confirmation, do not resend.',unavailable:'The form is temporarily unavailable. Please email info@sealroll.com.',button:'Send request'},
    tr:{verify:'Lütfen formdaki güvenlik doğrulamasını tamamlayın.',sending:'Gönderiliyor…',success:'Teşekkürler. Talebiniz gönderildi. Ekibimiz e-posta üzerinden sizinle iletişime geçecek.',error:'Gönderiminizi doğrulayamadık. Mesajınız silinmedi. Yeniden deneyebilir veya info@sealroll.com adresine yazabilirsiniz. Daha önce onay aldıysanız tekrar göndermeyin.',unavailable:'Form şu anda kullanılamıyor. Lütfen info@sealroll.com adresine yazın.',button:'Talebi gönder'}
  };
  const current=()=>copy[document.documentElement.lang==='tr'?'tr':'en'];
  const show=(key)=>{status.dataset.status=key;status.textContent=current()[key];status.hidden=false;};
  new MutationObserver(()=>{if(status.dataset.status)status.textContent=current()[status.dataset.status];if(busy)button.textContent=current().sending;}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(busy || !form.reportValidity())return;
    const fields=new FormData(form);
    const token=fields.get('cf-turnstile-response');
    if(!token){show('verify');return;}
    busy=true;button.disabled=true;button.textContent=current().sending;show('sending');form.setAttribute('aria-busy','true');
    const payload={token};
    for(const key of ['name','Company','email','Phone','message','Request type','Language'])payload[key]=fields.get(key)||'';
    try {
      const response=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(35000)});
      const result=await response.json();
      if(!response.ok || result.success!==true){show(result.code==='verification'?'verify':result.code==='unavailable'?'unavailable':'error');}
      else {form.reset();form.elements.namedItem('Language').value=document.documentElement.lang;show('success');}
    }catch(_){show('error');}
    finally{
      busy=false;button.disabled=false;button.textContent=current().button;form.removeAttribute('aria-busy');
      if(window.turnstile)try{window.turnstile.reset();}catch(_){}
    }
  });
  button.disabled=false;
})();
