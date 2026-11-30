// Fantasy Edge IQ — "THE UNDER CLUB" gate sa PRAVOM Telegram provjerom (FAZA 6)
//
// Kako radi:
//  1) stranica pita /api/gate-status (HttpOnly cookie, potpisan na serveru)
//  2) ako nije clan -> modal: "Pridruzi se kanalu" + "Potvrdi pristup preko Telegrama"
//  3) Telegram Login Widget vrati korisnika -> /api/telegram-verify provjeri potpis
//     i getChatMember (da li je STVARNO u kanalu) -> tek tada cookie i pristup
//  4) ako API nije podesen (nema env varijabli) -> soft rezim, sajt se ne zakljucava zauvijek
//
// Ubacuje se u sve HTML stranice u public/ na kraju build-a (idempotentno).

const fs = require('fs');
const path = require('path');

const CFG = {
  telegram: 'https://t.me/TheUnderClub',   // javni link kanala
  logo: 'under-club-logo.png',
  // Telegram bot (BotFather). Dok je placeholder, widget se ne prikazuje.
  botUsername: 'FantasyEdgeIQbot',
  days: 7,
  topBar: true,   // zlatna traka na vrhu svake stranice (poslije otkljucavanja)
  bypassParam: 'feiq',
  skipPaths: ['privacy', 'terms', 'disclaimer']
};

const TXT = {
  '': {
    ribbon: 'NBA · EuroLeague · Player Props',
    badge: 'FREE THIS MONTH',
    h: 'Members only',
    p: 'Access is free, but it is reserved for members of our Telegram group — <b>The Under Club</b>. Join the channel, then confirm with your Telegram account below.',
    ann: 'This month we launched our own tipster group — <b>The Under Club</b> — and it is <b>completely free</b> right now. NBA, EuroLeague and Player Props, every single day: data-driven picks, transparent results, no hype. To unlock the statistics on this site, join us on Telegram.',
    chips: ['NBA', 'EuroLeague', 'Player Props'],
    join: 'Join in Telegram — free',
    or: 'Already in the channel? Confirm with Telegram:',
    checking: 'Checking your membership…',
    notMember: 'You are not in the channel yet. Join first, then try again.',
    err: 'Verification failed. Please try again.',
    widgetMissing: 'Telegram button did not load (ad-blocker?). Open the site in a normal browser tab and retry.',
    soft: 'Unlock the site',
    softNote: 'Verification is temporarily unavailable — access unlocked.',
    tag: 'Data-driven picks · Statistical edge · Transparent results · No hype · Numbers over emotions',
    small: 'No payment, no email. We only read your Telegram ID and channel membership.',
    legal: 'By continuing you accept our', terms: 'Terms', and: 'and', privacy: 'Privacy Policy',
    topbar: 'free tipster group · NBA · EuroLeague · Player Props',
    topbarCta: 'Join'
  },
  sr: {
    ribbon: 'NBA · EuroLeague · Player Props',
    badge: 'BESPLATNO OVOG MJESECA',
    h: 'Pristup samo za članove',
    p: 'Pristup je besplatan, ali samo za članove naše Telegram grupe — <b>The Under Club</b>. Pridruži se kanalu, pa potvrdi pristup svojim Telegram nalogom ispod.',
    ann: 'Od ovog mjeseca pokrenuli smo našu tipstersku grupu — <b>The Under Club</b> — i trenutno je <b>potpuno besplatna</b>. NBA, EuroLeague i Player Props, svaki dan: pickovi zasnovani na podacima, transparentni rezultati, bez hype-a. Da bi otključao statistiku sajta, pridruži nam se na Telegramu.',
    chips: ['NBA', 'EuroLeague', 'Player Props'],
    join: 'Pridruži se na Telegramu — besplatno',
    or: 'Već si u kanalu? Potvrdi pristup preko Telegrama:',
    checking: 'Provjeravam članstvo…',
    notMember: 'Još nisi u kanalu. Pridruži se prvo, pa probaj ponovo.',
    err: 'Provjera nije uspjela. Pokušaj ponovo.',
    widgetMissing: 'Telegram dugme se nije učitalo (blokator?). Otvori sajt u običnom tabu i probaj ponovo.',
    soft: 'Otključaj sajt',
    softNote: 'Provjera trenutno nije dostupna — pristup je otključan.',
    tag: 'Data-driven picks · Statistical edge · Transparent results · No hype · Numbers over emotions',
    small: 'Bez plaćanja, bez maila. Čitamo samo tvoj Telegram ID i članstvo u kanalu.',
    legal: 'Nastavkom prihvataš naše', terms: 'Uslove korištenja', and: 'i', privacy: 'Politiku privatnosti',
    topbar: 'besplatna tipsterska grupa · NBA · EuroLeague · Player Props',
    topbarCta: 'Pridruži se'
  },
  el: {
    ribbon: 'NBA · EuroLeague · Player Props',
    badge: 'ΔΩΡΕΑΝ ΑΥΤΟΝ ΤΟ ΜΗΝΑ',
    h: 'Πρόσβαση μόνο για μέλη',
    p: 'Η πρόσβαση είναι δωρεάν, αλλά μόνο για μέλη της ομάδας μας στο Telegram — <b>The Under Club</b>. Μπες στο κανάλι και επιβεβαίωσε με τον λογαριασμό σου παρακάτω.',
    ann: 'Αυτόν τον μήνα ξεκινήσαμε τη δική μας tipster group — <b>The Under Club</b> — και είναι <b>εντελώς δωρεάν</b> αυτή τη στιγμή. NBA, EuroLeague και Player Props, κάθε μέρα: picks βασισμένα σε δεδομένα, διαφανή αποτελέσματα, χωρίς hype. Για να ξεκλειδώσεις τα στατιστικά του site, μπες στο Telegram.',
    chips: ['NBA', 'EuroLeague', 'Player Props'],
    join: 'Μπες στο Telegram — δωρεάν',
    or: 'Είσαι ήδη στο κανάλι; Επιβεβαίωσε με Telegram:',
    checking: 'Ελέγχω τη συμμετοχή σου…',
    notMember: 'Δεν είσαι ακόμα στο κανάλι. Μπες πρώτα και δοκίμασε ξανά.',
    err: 'Η επαλήθευση απέτυχε. Δοκίμασε ξανά.',
    widgetMissing: 'Το κουμπί Telegram δεν φορτώθηκε (ad-blocker?). Άνοιξε το site σε κανονική καρτέλα.',
    soft: 'Ξεκλείδωσε το site',
    softNote: 'Η επαλήθευση δεν είναι διαθέσιμη — πρόσβαση ξεκλειδωμένη.',
    tag: 'Data-driven picks · Statistical edge · Transparent results · No hype · Numbers over emotions',
    small: 'Χωρίς πληρωμή, χωρίς email. Διαβάζουμε μόνο το Telegram ID και τη συμμετοχή σου στο κανάλι.',
    legal: 'Συνεχίζοντας αποδέχεσαι τους', terms: 'Όρους', and: 'και την', privacy: 'Πολιτική Απορρήτου',
    topbar: 'δωρεάν tipster group · NBA · EuroLeague · Player Props',
    topbarCta: 'Μπες'
  }
};

const STYLE_ID = 'feiq-gate-style';
const BOOT_ID = 'feiq-gate-boot';
const GATE_ID = 'feiq-gate';

function styleTag() {
  return `<style id="${STYLE_ID}">
html.feiq-locked,html.feiq-locked body{overflow:hidden!important}
html.feiq-locked body>*:not(#${GATE_ID}){filter:blur(9px) saturate(.5)!important;pointer-events:none!important;user-select:none!important}
#${GATE_ID}{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto;background:radial-gradient(105% 80% at 50% 0%,rgba(38,30,10,.55),rgba(6,6,7,.985) 62%),rgba(6,6,7,.985);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
#${GATE_ID} .uc-card{position:relative;width:100%;max-width:480px;max-height:94vh;overflow:auto;background:linear-gradient(168deg,#141109 0%,#0a0907 52%,#151109 100%);border:1px solid rgba(212,175,55,.42);border-radius:22px;padding:22px 24px 18px;box-shadow:0 34px 90px rgba(0,0,0,.72),0 0 0 1px rgba(255,236,170,.06) inset,0 0 60px rgba(212,175,55,.08);color:#f3ecdc;text-align:center}
#${GATE_ID} .uc-glow{position:absolute;top:-70px;left:50%;transform:translateX(-50%);width:260px;height:150px;background:radial-gradient(closest-side,rgba(212,175,55,.30),rgba(212,175,55,0));pointer-events:none}
#${GATE_ID} .uc-logo{position:relative;display:block;width:96px;height:96px;margin:0 auto 12px;border-radius:50%;background:#07070a;box-shadow:0 0 0 2px rgba(212,175,55,.55),0 14px 34px rgba(0,0,0,.6),0 0 34px rgba(212,175,55,.22)}
#${GATE_ID} .uc-logo img,#${GATE_ID} .uc-logo svg{width:100%;height:100%;object-fit:cover;border-radius:50%;display:block}
#${GATE_ID} .uc-ribbon{font-size:9.5px;font-weight:900;letter-spacing:.2em;text-transform:uppercase;color:#c9b171;margin:0 0 10px;padding-bottom:9px;border-bottom:1px solid rgba(212,175,55,.2)}
#${GATE_ID} .uc-name{font-size:13px;font-weight:900;letter-spacing:.24em;text-transform:uppercase;color:#f8e79b;margin:0 0 2px}
#${GATE_ID} .uc-badge{display:inline-block;font-size:10px;font-weight:900;letter-spacing:.16em;color:#2a2208;background:linear-gradient(90deg,#f6e27a,#d4af37);border-radius:999px;padding:5px 12px;margin-bottom:10px}
#${GATE_ID} h2{margin:0 0 8px;font-size:24px;line-height:1.18;color:#fff;letter-spacing:-.015em}
#${GATE_ID} .uc-ann{margin:0 0 13px;padding:12px 13px;font-size:12.8px;line-height:1.62;color:#d8cdb3;text-align:left;background:linear-gradient(180deg,rgba(212,175,55,.08),rgba(212,175,55,.02));border-left:2px solid rgba(212,175,55,.55);border-radius:0 10px 10px 0}
#${GATE_ID} .uc-ann b{color:#f8e79b}
#${GATE_ID} .uc-p{margin:0 0 12px;font-size:13.5px;line-height:1.56;color:#c3b79f}
#${GATE_ID} .uc-p b{color:#f3e3b3;font-weight:800}
#${GATE_ID} .uc-chips{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:0 0 14px}
#${GATE_ID} .uc-chips span{font-size:10px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#e8d49a;background:rgba(212,175,55,.09);border:1px solid rgba(212,175,55,.32);border-radius:999px;padding:4px 10px}
#${GATE_ID} .uc-join{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;box-sizing:border-box;background:linear-gradient(92deg,#f8e79b,#d9b348 55%,#c9a13a);color:#221a06;text-decoration:none;font-weight:900;font-size:15px;padding:14px 16px;border-radius:13px;border:1px solid rgba(255,240,190,.5);box-shadow:0 12px 30px rgba(212,175,55,.28),0 1px 0 rgba(255,255,255,.5) inset;transition:transform .14s ease}
#${GATE_ID} .uc-join:hover{transform:translateY(-1px)}
#${GATE_ID} .uc-or{margin:14px 0 8px;font-size:11.5px;letterspacing:.04em;color:#9a8f77;display:flex;align-items:center;gap:9px;justify-content:center}
#${GATE_ID} .uc-or:before,#${GATE_ID} .uc-or:after{content:"";height:1px;flex:1;background:rgba(212,175,55,.22)}
#${GATE_ID} .uc-widget{min-height:44px;display:flex;align-items:center;justify-content:center}
#${GATE_ID} .uc-widget-ph{font-size:11.5px;color:#8c8371;border:1px dashed rgba(212,175,55,.3);border-radius:10px;padding:11px 12px;width:100%;box-sizing:border-box}
#${GATE_ID} .uc-msg{min-height:16px;margin:9px 0 0;font-size:12px;line-height:1.45;color:#e8b7a0}
#${GATE_ID} .uc-msg.ok{color:#8ee6b4}
#${GATE_ID} .uc-soft{display:none;width:100%;box-sizing:border-box;margin-top:8px;background:rgba(212,175,55,.14);color:#f8e79b;border:1px solid rgba(212,175,55,.55);font-weight:800;font-size:13.5px;padding:12px 14px;border-radius:11px;cursor:pointer}
#${GATE_ID} .uc-soft.on{display:block}
#${GATE_ID} .uc-tag{margin:13px 0 0;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:#9a8f77;line-height:1.7}
#${GATE_ID} .uc-small{margin:10px 0 0;font-size:11px;line-height:1.5;color:#7d7461}
#${GATE_ID} .uc-legal{margin:8px 0 0;font-size:10px;color:#665f50}
#${GATE_ID} .uc-legal a{color:#c9b171;text-decoration:none}
@media(max-width:420px){#${GATE_ID} .uc-card{padding:18px 16px 15px}#${GATE_ID} h2{font-size:21px}#${GATE_ID} .uc-logo{width:82px;height:82px}}
#feiq-topbar{position:relative;z-index:999999;display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;padding:7px 14px;background:linear-gradient(90deg,#0b0a07,#2a2208 45%,#0b0a07);border-bottom:1px solid rgba(212,175,55,.45);font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;font-weight:700;letter-spacing:.04em;color:#e8d49a;text-align:center}
#feiq-topbar b{color:#f8e79b;font-weight:900;letter-spacing:.12em;text-transform:uppercase}
#feiq-topbar a{color:#221a06;background:linear-gradient(92deg,#f8e79b,#d9b348);text-decoration:none;font-weight:900;padding:3px 11px;border-radius:999px;font-size:11px;white-space:nowrap}
html.feiq-locked #feiq-topbar{filter:blur(9px) saturate(.5)!important;pointer-events:none!important}
@media(max-width:520px){#feiq-topbar{font-size:10.5px;padding:6px 10px;gap:7px}}
</style>`;
}

function bootScript() {
  // Rano u <head>: sadrzaj je sakriven dok /api/gate-status ne vrati odgovor.
  return `<script id="${BOOT_ID}">(function(){try{
var bp='${CFG.bypassParam}',u=new URLSearchParams(location.search);
if(u.get(bp)==='1'){try{localStorage.setItem('feiq_bypass','1')}catch(e){}}
var b=null;try{b=localStorage.getItem('feiq_bypass')}catch(e){}
if(b!=='1'){document.documentElement.classList.add('feiq-locked')}
}catch(e){document.documentElement.classList.add('feiq-locked')}})();</script>`;
}

function gateHtml(lang, logoOk) {
  const t = TXT[lang] || TXT[''];
  const pfx = lang ? '/' + lang : '';
  const logo = logoOk
    ? `<img src="/${CFG.logo}" alt="The Under Club — Player Props" width="96" height="96" decoding="async">`
    : `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="ucg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8e79b"/><stop offset="1" stop-color="#c9a13a"/></linearGradient></defs><circle cx="32" cy="32" r="30" fill="none" stroke="url(#ucg)" stroke-width="2.5"/><path d="M18 40l10-8 7 5 10-13" fill="none" stroke="url(#ucg)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M45 24h-7m7 0v7" fill="none" stroke="url(#ucg)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const botSet = CFG.botUsername && CFG.botUsername !== 'YOUR_BOT_USERNAME';

  return `<div id="${GATE_ID}" role="dialog" aria-modal="true" aria-labelledby="feiq-gate-h" style="display:none">
  <div class="uc-card">
    <div class="uc-glow"></div>
    <div class="uc-ribbon">${t.ribbon}</div>
    <span class="uc-logo">${logo}</span>
    <div class="uc-name">The Under Club</div>
    <div class="uc-badge">${t.badge}</div>
    <h2 id="feiq-gate-h">${t.h}</h2>
    <div class="uc-ann">${t.ann}</div>
    <p class="uc-p">${t.p}</p>
    <div class="uc-chips">${t.chips.map(c => `<span>${c}</span>`).join('')}</div>
    <a class="uc-join" href="${CFG.telegram}" target="_blank" rel="noopener"><svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9.4 14.4l-.3 4.1c.4 0 .6-.2.9-.4l2.2-2.1 4.5 3.3c.8.5 1.4.2 1.6-.8l3-14c.2-.8-.3-1.2-1-1l-17.5 6.7c-.9.3-.9 1.3.1 1.6l4.5 1.4 10.4-6.5c.5-.3.9-.1.6.2z"/></svg>${t.join} →</a>
    <div class="uc-or">${t.or}</div>
    <div class="uc-widget" id="feiq-tg-widget"><span class="uc-widget-ph" id="feiq-tg-ph">${botSet ? 'Telegram' : t.widgetMissing}</span></div>
    <div class="uc-msg" id="feiq-gate-msg"></div>
    <button class="uc-soft" id="feiq-soft" type="button">${t.soft} →</button>
    <p class="uc-tag">${t.tag}</p>
    <p class="uc-small">${t.small}</p>
    <p class="uc-legal">${t.legal} <a href="${pfx}/terms">${t.terms}</a> ${t.and} <a href="${pfx}/privacy">${t.privacy}</a>.</p>
  </div>
</div>
<script>(function(){
var G=document.getElementById('${GATE_ID}');if(!G)return;
var msg=document.getElementById('feiq-gate-msg'),soft=document.getElementById('feiq-soft'),
    wc=document.getElementById('feiq-tg-widget'),ph=document.getElementById('feiq-tg-ph');
var BOT=${JSON.stringify(botSet ? CFG.botUsername : '')},DAYS=${CFG.days};
var TXT=${JSON.stringify({ checking: t.checking, notMember: t.notMember, err: t.err, widgetMissing: t.widgetMissing, softNote: t.softNote })};

function unlock(){
  document.documentElement.classList.remove('feiq-locked');
  if(G.parentNode)G.parentNode.removeChild(G);
}
function say(txt,ok){msg.textContent=txt||'';msg.className='uc-msg'+(ok?' ok':'');}
function showSoft(note){soft.classList.add('on');if(note)say(note);}
soft.addEventListener('click',function(){unlock()});

function loadWidget(){
  if(!BOT){showSoft(TXT.softNote);return;}
  var s=document.createElement('script');
  s.async=true;s.src='https://telegram.org/js/telegram-widget.js?22';
  s.setAttribute('data-telegram-login',BOT);
  s.setAttribute('data-size','medium');
  s.setAttribute('data-radius','12');
  s.setAttribute('data-userpic','false');
  s.setAttribute('data-onauth','feiqTelegramAuth(user)');
  wc.appendChild(s);
  var t=setTimeout(function(){
    if(!wc.querySelector('iframe')&&ph){ph.textContent=TXT.widgetMissing;ph.style.display='block';}
  },4500);
  var mo=new MutationObserver(function(){
    if(wc.querySelector('iframe')){clearTimeout(t);if(ph)ph.style.display='none';mo.disconnect();}
  });
  mo.observe(wc,{childList:true});
}

window.feiqTelegramAuth=function(user){
  say(TXT.checking);
  fetch('/api/telegram-verify',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(user)})
   .then(function(r){return r.json().then(function(j){return {s:r.status,j:j}})})
   .then(function(x){
     var j=x.j||{};
     if(j.ok){say('OK',true);unlock();return;}
     if(j.error==='not_member'){say(TXT.notMember);return;}
     if(j.error==='not_configured'){showSoft(TXT.softNote);return;}
     say(TXT.err);
   })
   .catch(function(){say(TXT.err)});
};

fetch('/api/telegram-verify',{credentials:'same-origin'})
 .then(function(r){return r.json()})
 .then(function(j){
   if(j&&j.unlocked){unlock();return;}
   G.style.display='flex';
   if(j&&j.mode==='not_configured'){showSoft(TXT.softNote);return;}
   loadWidget();
 })
 .catch(function(){G.style.display='flex';showSoft(TXT.softNote);});
})();</script>`;
}

function topBar(lang) {
  const t = TXT[lang] || TXT[''];
  return `<div id="feiq-topbar"><span>🏀 <b>The Under Club</b> — ${t.topbar}</span><a href="${CFG.telegram}" target="_blank" rel="noopener">${t.topbarCta} →</a></div>`;
}

function run(pub) {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
    .flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

  const logoOk = fs.existsSync(path.join(pub, CFG.logo));
  const botSet = CFG.botUsername && CFG.botUsername !== 'YOUR_BOT_USERNAME';
  let n = 0;
  for (const f of walk(pub)) {
    if (!f.endsWith('.html')) continue;
    const rel = path.relative(pub, f).split(path.sep).join('/');
    if (CFG.skipPaths.some(s => new RegExp('(^|/)' + s + '(/|$)').test(rel))) continue;

    const lang = rel.startsWith('sr/') ? 'sr' : rel.startsWith('el/') ? 'el' : '';
    let html = fs.readFileSync(f, 'utf8');

    html = html.replace(new RegExp(`<style id="${STYLE_ID}">[\\s\\S]*?</style>`, 'g'), '');
    html = html.replace(new RegExp(`<script id="${BOOT_ID}">[\\s\\S]*?</script>`, 'g'), '');
    html = html.replace(new RegExp(`<div id="${GATE_ID}"[\\s\\S]*?</div>(?:(?!</div>\\s*<script>)[\\s\\S])*?</script>`, 'g'), '');

    html = html.replace(new RegExp(`<div id="feiq-topbar"[\\s\\S]*?</div>`, 'g'), '');
    if (html.includes('</head>')) html = html.replace('</head>', styleTag() + bootScript() + '</head>');
    if (CFG.topBar) {
      const bi = html.indexOf('<body');
      if (bi > 0) {
        const gt = html.indexOf('>', bi) + 1;
        html = html.slice(0, gt) + topBar(lang) + html.slice(gt);
      }
    }
    html = html.includes('</body>') ? html.replace('</body>', gateHtml(lang, logoOk) + '</body>') : html + gateHtml(lang, logoOk);
    fs.writeFileSync(f, html);
    n++;
  }
  console.log(`faza6: Under Club gate na ${n} stranica`
    + (logoOk ? '' : ' | logo nije nadjen (SVG znak)')
    + (botSet ? ' | bot: ' + CFG.botUsername : ' | BOT NIJE PODESEN -> soft rezim dok se ne upise botUsername'));
  return n;
}

module.exports = { run, CFG };

if (require.main === module) {
  run(process.argv[2] || path.join(process.cwd(), 'public'));
}
