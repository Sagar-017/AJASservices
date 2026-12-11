// Shared behaviour for the public pages: mobile menu, footer year, contact form.
(function(){
  var PB_URL = 'https://paperfree.bigbeetle.net';
  try{ PB_URL = localStorage.getItem('ajas_pb_url') || PB_URL; }catch(e){}
  window.AJAS_PB_URL = PB_URL.replace(/\/+$/, '');
  var CONTACT_HELP = 'Please call <a href="tel:+919987464642">099874 64642</a> or email <a href="mailto:anilzapate@ajasservices.com">anilzapate@ajasservices.com</a>.';
  window.AJAS_CONTACT_HELP = CONTACT_HELP;

  // ----- mobile menu -----
  try{
    var toggle = document.querySelector('.nav-toggle');
    var menu = document.getElementById('mnav');
    if(toggle && menu){
      var setOpen = function(open){
        menu.hidden = !open;
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      };
      toggle.addEventListener('click', function(e){ e.stopPropagation(); setOpen(menu.hidden); });
      document.addEventListener('click', function(e){ if(!menu.hidden && !menu.contains(e.target)) setOpen(false); });
      document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && !menu.hidden){ setOpen(false); toggle.focus(); } });
      window.addEventListener('resize', function(){ if(window.innerWidth >= 860) setOpen(false); });
    }
  }catch(e){}

  // ----- inner pages: pinned header turns into the frosted bar (like Home) once the page scrolls -----
  try{
    var hdr = document.querySelector('.site-header');
    var hero = document.querySelector('.c2-hero');
    if(hdr && hero){
      var onScroll = function(){
        hdr.classList.toggle('is-scrolled', window.scrollY > 8);
      };
      window.addEventListener('scroll', onScroll, { passive:true });
      window.addEventListener('resize', onScroll);
      onScroll();
    }
  }catch(e){}

  // ----- footer year -----
  try{
    document.querySelectorAll('[data-year]').forEach(function(el){ el.textContent = String(new Date().getFullYear()); });
  }catch(e){}

  // ----- helper used by both forms: send to Netlify Forms -----
  window.ajasSendNetlify = function(formName, fields){
    var body = new URLSearchParams();
    body.append('form-name', formName);
    Object.keys(fields).forEach(function(k){ body.append(k, fields[k] == null ? '' : String(fields[k])); });
    return fetch('/', { method:'POST', headers:{ 'Content-Type':'application/x-www-form-urlencoded' }, body: body.toString() })
      .then(function(res){ if(!res.ok) throw new Error('HTTP ' + res.status); return res; });
  };

  // ----- consultation request form (contact page) -----
  try{
    var form = document.getElementById('consultForm');
    if(form){
      var msg = document.getElementById('consultMsg');
      form.addEventListener('submit', function(e){
        e.preventDefault();
        msg.hidden = true;
        if(form['bot-field'] && form['bot-field'].value) return;
        if(!form.checkValidity()){ form.reportValidity(); return; }
        var btn = form.querySelector('button[type="submit"]');
        btn.setAttribute('aria-busy', 'true'); btn.disabled = true;
        var data = {};
        new FormData(form).forEach(function(v, k){ data[k] = v; });
        delete data['form-name'];
        // Saved to the staff portal (Enquiries) when possible, otherwise to Netlify Forms.
        var toPortal = function(){
          if(!data.email) return Promise.reject(new Error('no email'));
          var msgText = (data.message || '').trim();
          if(data.plant_location) msgText = (msgText ? msgText + '\n\n' : '') + 'Plant location: ' + data.plant_location;
          return fetch(window.AJAS_PB_URL + '/api/collections/ajas_enquiries/records', {
            method:'POST', headers:{ 'Content-Type':'application/json' },
            body: JSON.stringify({ name:data.name, phone:data.phone, email:data.email, nature:data.topic || '', service:'Free consultation request', message:msgText })
          }).then(function(r){ if(!r.ok) throw new Error('HTTP ' + r.status); });
        };
        toPortal().catch(function(){ return window.ajasSendNetlify('consultation', data); }).then(function(){
          var card = form.closest('.request-card');
          var done = document.createElement('div');
          done.className = 'form-done';
          done.setAttribute('role', 'status');
          done.innerHTML = '<div class="fd-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg></div>' +
            '<h3>Thank you, we have your request.</h3>' +
            '<p>A consultant will call you to confirm your free consultation, Monday to Saturday. For anything urgent, call <a href="tel:+919987464642">099874 64642</a>.</p>';
          form.replaceWith(done);
          if(card){ var r = card.querySelector('.rc-reassure'); if(r) r.hidden = true; }
          done.setAttribute('tabindex', '-1'); done.focus();
        }).catch(function(){
          msg.innerHTML = 'Sorry, your request could not be sent just now. ' + CONTACT_HELP;
          msg.hidden = false;
          btn.removeAttribute('aria-busy'); btn.disabled = false;
        });
      });
    }
  }catch(e){}
})();
