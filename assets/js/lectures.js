// Upcoming audit lectures: auto-scrolling cards + registration pop-up.
// Live sessions come from the staff portal (PocketBase "ajas_audits"); registrations for them are
// saved to "ajas_registrations" so Admin/HR see them in the portal. If the server can't be reached,
// the sessions written in the page are shown and registrations go to Netlify Forms instead.
(function(){
  var PB_URL = 'https://paperfree.bigbeetle.net';
  try{ PB_URL = (localStorage.getItem('ajas_pb_url') || PB_URL).replace(/\/+$/, ''); }catch(e){}

  var scroller = document.querySelector('.lecture-scroller');
  var track = scroller && scroller.querySelector('.lecture-track');
  var overlay = document.getElementById('lecModalOverlay');
  var body = document.getElementById('lecModalBody');
  var closeBtn = document.getElementById('lecModalClose');
  if(!scroller || !track) return;

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var MONTH = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var lastFocus = null;

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function pad(n){ return (n < 10 ? '0' : '') + n; }
  function today(){ var d = new Date(); d.setHours(0,0,0,0); return d; }
  function todayISO(){ var d = today(); return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()); }
  function parseDate(s){
    if(!s) return null;
    var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if(m) return new Date(+m[1], +m[2]-1, +m[3]);
    m = String(s).match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
    if(m){ var i = MONTH.findIndex(function(x){ return x.toLowerCase() === m[2].toLowerCase(); }); if(i >= 0) return new Date(+m[3], i, +m[1]); }
    return null;
  }
  function longDate(d){ return d ? pad(d.getDate()) + ' ' + MONTH[d.getMonth()] + ' ' + d.getFullYear() : ''; }
  function plain(html){ var t = document.createElement('div'); t.innerHTML = String(html || ''); return (t.textContent || '').replace(/\s+/g, ' ').trim(); }
  function clip(s, n){ return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; }

  // Sessions already written in the page (used when the server is not available).
  function readPageLectures(){
    return Array.prototype.map.call(track.querySelectorAll('.lecture-card'), function(c){
      var p = c.querySelector('.lecture-body p');
      return {
        id: '', title: c.getAttribute('data-lec-title') || '',
        date: parseDate(c.getAttribute('data-lec-date')),
        time: c.getAttribute('data-lec-time') || '',
        lastReg: parseDate(c.getAttribute('data-lec-lastreg')),
        desc: p ? p.textContent : ''
      };
    });
  }
  function isOpen(l){
    var t = today();
    if(!l.date || l.date < t) return false;
    return !l.lastReg || l.lastReg >= t;
  }

  var useReveal = !!track.querySelector('.lecture-card.reveal');
  var revealCls = useReveal ? ' reveal' : '';
  function cardHTML(l){
    return '<a class="lecture-card' + revealCls + '" href="#lectures" role="button"' +
      ' data-lec-id="' + esc(l.id) + '" data-lec-title="' + esc(l.title) + '" data-lec-date="' + esc(longDate(l.date)) + '"' +
      ' data-lec-time="' + esc(l.time) + '" data-lec-lastreg="' + esc(longDate(l.lastReg)) + '">' +
        '<div class="lecture-top">' +
          '<div class="lecture-date"><span class="ld-day">' + pad(l.date.getDate()) + '</span><span class="ld-mon">' + MON[l.date.getMonth()] + '</span></div>' +
          '<span class="lecture-chip">Register</span>' +
        '</div>' +
        '<div class="lecture-body"><h3>' + esc(l.title) + '</h3>' + (l.desc ? '<p>' + esc(clip(l.desc, 120)) + '</p>' : '') + '</div>' +
      '</a>';
  }
  function emptyHTML(){
    return '<a class="lecture-card lecture-empty" href="contact.html">' +
      '<div class="lecture-top"><div class="lecture-date"><span class="ld-day">&#8226;</span><span class="ld-mon">Soon</span></div><span class="lecture-chip">Contact us</span></div>' +
      '<div class="lecture-body"><h3>New sessions are being scheduled</h3><p>Ask us about the next lecture date, or book a free consultation for your plant.</p></div>' +
    '</a>';
  }

  function render(list){
    scroller.classList.remove('looping');
    if(!list.length){ track.innerHTML = emptyHTML(); return; }
    var html = list.map(cardHTML).join('');
    track.innerHTML = html;
    var copy = html.replace(/ reveal( in)?"/g, '"');
    // Seamless loop: duplicate the set once (hidden from screen readers), like the original design.
    if(!reduce && list.length >= 3){
      track.insertAdjacentHTML('beforeend', copy);
      Array.prototype.slice.call(track.children, list.length).forEach(function(c){ c.setAttribute('aria-hidden', 'true'); c.setAttribute('tabindex', '-1'); });
      scroller.classList.add('looping');
    }
  }

  // 1) Show the page's sessions straight away (closed ones hidden).
  render(readPageLectures().filter(isOpen));

  // 2) Then try the live list from the staff portal.
  try{
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function(){ if(ctrl) ctrl.abort(); }, 6000);
    var filter = 'published = true && status = "open" && audit_date >= "' + todayISO() + ' 00:00:00.000Z"';
    var url = PB_URL.replace(/\/+$/, '') + '/api/collections/ajas_audits/records?perPage=30&sort=audit_date,start_time&filter=' + encodeURIComponent(filter);
    fetch(url, ctrl ? { signal: ctrl.signal } : {}).then(function(r){
      clearTimeout(timer);
      if(!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function(data){
      var items = (data && data.items || []).map(function(a){
        return { id: a.id, title: a.title || '', date: parseDate(a.audit_date), time: a.start_time || '', lastReg: parseDate(a.last_registration), desc: plain(a.description) };
      }).filter(function(l){ return l.title && isOpen(l); });
      if(items.length){ revealCls = useReveal ? ' reveal in' : ''; render(items); }
    }).catch(function(){ /* keep the sessions written in the page */ });
  }catch(e){}

  // ----- registration pop-up -----
  if(!overlay || !body || !closeBtn) return;

  function formHTML(c){
    var title = esc(c.getAttribute('data-lec-title'));
    var meta = '';
    if(c.getAttribute('data-lec-date')) meta += '<div><strong>Date:</strong> ' + esc(c.getAttribute('data-lec-date')) + '</div>';
    if(c.getAttribute('data-lec-time')) meta += '<div><strong>Time:</strong> ' + esc(c.getAttribute('data-lec-time')) + '</div>';
    if(c.getAttribute('data-lec-lastreg')) meta += '<div><strong>Last Registration Date:</strong> ' + esc(c.getAttribute('data-lec-lastreg')) + '</div>';
    return '<h3 id="lecModalHeading">Register for ' + title + '</h3>' +
      '<div class="lec-modal-meta">' + meta + '</div>' +
      '<form class="lec-modal-form" id="lecModalForm" novalidate>' +
        '<div class="form-msg err" id="lecModalErr" role="alert" hidden></div>' +
        '<label>Full Name<input type="text" name="name" autocomplete="name" required></label>' +
        '<label>Email<input type="email" name="email" autocomplete="email" required></label>' +
        '<label>Phone Number<input type="tel" name="phone" autocomplete="tel" required pattern="[0-9+()\\-\\s]{8,}"></label>' +
        '<label class="hp-field" aria-hidden="true">Leave empty<input type="text" name="bot-field" tabindex="-1" autocomplete="off"></label>' +
        '<button type="submit" class="btn btn-gradient lec-modal-submit">Submit</button>' +
      '</form>';
  }
  function confirmHTML(title){
    return '<div class="lec-modal-confirm" role="status">' +
        '<div class="lcm-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg></div>' +
        '<h3 id="lecModalHeading">You\'re registered!</h3>' +
        '<p>Thanks for signing up for &ldquo;' + esc(title) + '&rdquo;. Our team has your details and will confirm your seat by email or phone.</p>' +
        '<button type="button" class="btn btn-gradient lec-modal-submit" id="lecModalDone">Done</button>' +
      '</div>';
  }

  function submitRegistration(card, v){
    var id = card.getAttribute('data-lec-id');
    if(id){
      return fetch(PB_URL.replace(/\/+$/, '') + '/api/collections/ajas_registrations/records', {
        method:'POST', headers:{ 'Content-Type':'application/json' },
        body: JSON.stringify({ audit:id, full_name:v.name, email:v.email, phone:v.phone })
      }).then(function(r){
        if(r.ok) return;
        return r.json().catch(function(){ return {}; }).then(function(j){
          var txt = JSON.stringify(j || {});
          var e = new Error(/unique|already/i.test(txt) ? 'dup' : 'bad'); throw e;
        });
      });
    }
    return window.ajasSendNetlify('lecture-registration', {
      lecture: card.getAttribute('data-lec-title'), lecture_date: card.getAttribute('data-lec-date'),
      name: v.name, email: v.email, phone: v.phone
    });
  }

  function bindForm(card){
    var form = document.getElementById('lecModalForm');
    var err = document.getElementById('lecModalErr');
    var title = card.getAttribute('data-lec-title');
    form.addEventListener('submit', function(e){
      e.preventDefault();
      err.hidden = true;
      if(form['bot-field'].value) return;
      var v = { name: form.name.value.trim(), email: form.email.value.trim(), phone: form.phone.value.trim() };
      if(!v.name || !/^\S+@\S+\.\S+$/.test(v.email) || v.phone.replace(/\D/g, '').length < 8){
        err.textContent = 'Please enter your full name, a valid email and your phone number.';
        err.hidden = false; return;
      }
      var btn = form.querySelector('button[type="submit"]');
      btn.setAttribute('aria-busy', 'true'); btn.disabled = true; btn.textContent = 'Submitting…';
      submitRegistration(card, v).then(function(){
        body.innerHTML = confirmHTML(title);
        var done = document.getElementById('lecModalDone');
        done.addEventListener('click', closeModal); done.focus();
      }).catch(function(ex){
        err.innerHTML = ex && ex.message === 'dup'
          ? 'This email is already registered for this session.'
          : 'Sorry, we could not complete your registration just now. ' + (window.AJAS_CONTACT_HELP || '');
        err.hidden = false;
        btn.removeAttribute('aria-busy'); btn.disabled = false; btn.textContent = 'Submit';
      });
    });
  }

  function openModal(card){
    lastFocus = card;
    body.innerHTML = formHTML(card);
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    bindForm(card);
    var first = body.querySelector('input'); if(first) first.focus();
  }
  function closeModal(){
    overlay.classList.remove('open');
    document.body.style.overflow = '';
    if(lastFocus && lastFocus.getAttribute('aria-hidden') !== 'true') lastFocus.focus();
  }

  track.addEventListener('click', function(e){
    var card = e.target.closest('.lecture-card');
    if(!card || card.classList.contains('lecture-empty')) return;
    e.preventDefault();
    openModal(card);
  });
  closeBtn.addEventListener('click', closeModal);
  overlay.addEventListener('click', function(e){ if(e.target === overlay) closeModal(); });
  document.addEventListener('keydown', function(e){
    if(!overlay.classList.contains('open')) return;
    if(e.key === 'Escape'){ closeModal(); return; }
    if(e.key === 'Tab'){ // keep keyboard focus inside the pop-up
      var f = overlay.querySelectorAll('button, input:not([tabindex="-1"]), a[href]');
      if(!f.length) return;
      var a = f[0], z = f[f.length - 1];
      if(e.shiftKey && document.activeElement === a){ e.preventDefault(); z.focus(); }
      else if(!e.shiftKey && document.activeElement === z){ e.preventDefault(); a.focus(); }
    }
  });
})();
