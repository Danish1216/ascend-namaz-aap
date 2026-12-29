/* ============ AZAN REMINDER MODULE ============ */
(function(){
  const DEFAULT_AZAN = 'https://www.islamcan.com/audio/adhan/azan1.mp3';
  const ALT_AZANS = {
    makkah: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    madinah: 'https://www.islamcan.com/audio/adhan/azan2.mp3',
    egypt: 'https://www.islamcan.com/audio/adhan/azan3.mp3'
  };

  let enabled = localStorage.getItem('ascend-azan-enabled') === '1';
  let audioUrl = localStorage.getItem('ascend-azan-url') || DEFAULT_AZAN;
  let playing = false;
  let wakeLock = null;

  // Inject CSS
  const style = document.createElement('style');
  style.textContent = `
    .azan-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:14px;margin:12px 0;backdrop-filter:blur(8px)}
    .azan-card h3{margin:0 0 6px;color:var(--accent);font-size:16px}
    .azan-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
    .azan-btn{flex:1;min-width:130px;padding:10px 12px;border:0;border-radius:10px;background:linear-gradient(90deg,var(--accent),#16a34a);color:#052e16;font-weight:700;cursor:pointer;font-size:14px}
    .azan-btn.secondary{background:var(--input-bg);color:var(--text);border:1px solid var(--border)}
    .azan-btn.active{background:linear-gradient(90deg,#16a34a,#15803d);color:#fff}
    .azan-select{width:100%;padding:9px 10px;border-radius:9px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);margin-top:8px}
    .azan-status{font-size:12px;color:var(--muted);margin-top:8px}
    #azanOverlay{position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:1000;display:none;align-items:center;justify-content:center;padding:16px}
    #azanOverlay.show{display:flex}
    #azanOverlay .box{background:var(--bg2);border:1px solid var(--accent);border-radius:18px;padding:22px;max-width:420px;width:100%;text-align:center;box-shadow:0 0 40px rgba(34,197,94,.35)}
    #azanOverlay .p-ar{font-family:'Amiri Quran',serif;font-size:28px;color:var(--accent2);direction:rtl}
    #azanOverlay .p-bn{font-size:22px;font-weight:800;color:var(--accent);margin:6px 0}
    #azanOverlay .p-en{font-size:14px;color:var(--muted)}
    #azanStopBtn{margin-top:16px;width:100%;padding:12px;border:0;border-radius:10px;background:#ef4444;color:#fff;font-weight:700;font-size:15px;cursor:pointer}
    .azan-fab{position:fixed;bottom:16px;right:16px;z-index:50;padding:10px 14px;border-radius:30px;border:1px solid var(--accent);background:var(--card);color:var(--accent);font-weight:700;font-size:12px;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.3)}
  `;
  document.head.appendChild(style);

  // Create Audio element
  const audio = new Audio();
  audio.preload = 'auto';

  // Create Overlay
  const overlay = document.createElement('div');
  overlay.id = 'azanOverlay';
  overlay.innerHTML = `
    <div class="box">
      <div style="font-size:13px;color:var(--muted);margin-bottom:6px">🕌 আযানের সময় হয়েছে</div>
      <div class="p-ar" id="azanAr">الصلاة</div>
      <div class="p-bn" id="azanBn">নামাজের সময়</div>
      <div class="p-en" id="azanEn">Prayer Time</div>
      <button id="azanStopBtn">⏹️ আযান বন্ধ করুন</button>
    </div>
  `;
  document.body.appendChild(overlay);

  document.getElementById('azanStopBtn').addEventListener('click', stopAzan);

  // Floating badge when enabled
  const fab = document.createElement('button');
  fab.className = 'azan-fab';
  fab.style.display = 'none';
  document.body.appendChild(fab);

  function updateFab(){
    if(enabled){
      fab.style.display = 'block';
      fab.textContent = playing ? '🕌 আযান চলছে — থামান' : '🔊 আযান চালু আছে';
    } else {
      fab.style.display = 'none';
    }
  }
  fab.addEventListener('click', () => { if(playing) stopAzan(); });

  function safePlay(){
    try {
      const p = audio.play();
      if(p && p.catch) p.catch(err => {
        console.warn('Audio play blocked:', err);
        fallbackChime();
      });
    } catch(e){ fallbackChime(); }
  }

  function fallbackChime(){
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [440, 554, 659].forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = freq;
        o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.25, ctx.currentTime + i * 0.5);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.5 + 1.2);
        o.start(ctx.currentTime + i * 0.5);
        o.stop(ctx.currentTime + i * 0.5 + 1.2);
      });
    } catch(e){}
  }

  function playAzan(prayer){
    playing = true;
    const bn = prayer?.bn || 'নামাজ';
    const ar = prayer?.ar || 'الصلاة';
    const en = prayer?.en || 'Prayer';

    document.getElementById('azanBn').textContent = `${bn} এর ওয়াক্ত হয়েছে`;
    document.getElementById('azanAr').textContent = ar;
    document.getElementById('azanEn').textContent = `${en} — ${prayer?.start || ''}`;
    overlay.classList.add('show');
    updateFab();

    // Notification if allowed
    if('Notification' in window && Notification.permission === 'granted'){
      try {
        new Notification(`🕌 ${bn} এর সময় হয়েছে`, {
          body: `${en} — ${prayer?.start || ''}`,
          icon: './icon.svg',
          tag: `azan-${en}`,
          requireInteraction: true
        });
      } catch(e){}
    }

    audio.src = audioUrl;
    audio.volume = 1;
    audio.currentTime = 0;
    safePlay();
  }

  function stopAzan(){
    playing = false;
    try { audio.pause(); audio.currentTime = 0; } catch(e){}
    overlay.classList.remove('show');
    updateFab();
  }

  audio.addEventListener('ended', stopAzan);
  audio.addEventListener('error', () => {
    if(playing){ fallbackChime(); }
  });

  // Unlock audio & request wake lock when enabled
  async function enableAzan(){
    enabled = true;
    localStorage.setItem('ascend-azan-enabled', '1');
    // unlock audio with short test or play
    audio.src = audioUrl;
    try { audio.volume = 0.001; await audio.play(); audio.pause(); audio.volume = 1; audio.currentTime = 0; } catch(e){}
    try {
      if('wakeLock' in navigator && !wakeLock){
        wakeLock = await navigator.wakeLock.request('screen');
      }
    } catch(e){}
    if('Notification' in window && Notification.permission === 'default'){
      Notification.requestPermission().catch(()=>{});
    }
    refreshUI();
  }

  function disableAzan(){
    enabled = false;
    localStorage.setItem('ascend-azan-enabled', '0');
    stopAzan();
    if(wakeLock){ try { wakeLock.release(); } catch(e){} wakeLock = null; }
    refreshUI();
  }

  // Inject UI card inside #timesSection
  function mountUI(){
    const sec = document.getElementById('timesSection');
    if(!sec || document.getElementById('azanCard')) return;

    const card = document.createElement('div');
    card.id = 'azanCard';
    card.className = 'azan-card';
    card.innerHTML = `
      <h3>🔊 আযান রিমাইন্ডার</h3>
      <div style="font-size:13px;color:var(--muted)">নামাজের সময় হলে সাথে সাথে আযান বাজবে (অ্যাপ চালু থাকলে)।</div>
      <select id="azanVoiceSelect" class="azan-select">
        <option value="makkah">🕋 মক্কার আযান (ডিফল্ট)</option>
        <option value="madinah">🕌 মদিনার আযান</option>
        <option value="egypt">🇪🇬 মিশরের আযান</option>
      </select>
      <div class="azan-row">
        <button id="azanToggleBtn" class="azan-btn">🔊 আযান চালু করুন</button>
        <button id="azanTestBtn" class="azan-btn secondary">▶️ আযান টেস্ট</button>
      </div>
      <div id="azanStatus" class="azan-status"></div>
    `;

    const notifBtn = document.getElementById('enableNotifBtn');
    if(notifBtn && notifBtn.parentNode === sec){
      sec.insertBefore(card, notifBtn);
    } else {
      sec.appendChild(card);
    }

    const sel = document.getElementById('azanVoiceSelect');
    // detect selected from audioUrl
    const foundKey = Object.keys(ALT_AZANS).find(k => ALT_AZANS[k] === audioUrl) || 'makkah';
    sel.value = foundKey;
    sel.addEventListener('change', () => {
      audioUrl = ALT_AZANS[sel.value] || DEFAULT_AZAN;
      localStorage.setItem('ascend-azan-url', audioUrl);
    });

    document.getElementById('azanToggleBtn').addEventListener('click', () => {
      if(enabled) disableAzan(); else enableAzan();
    });

    document.getElementById('azanTestBtn').addEventListener('click', () => {
      audioUrl = ALT_AZANS[sel.value] || DEFAULT_AZAN;
      localStorage.setItem('ascend-azan-url', audioUrl);
      playAzan({ bn:'ফজর', ar:'الفجر', en:'Fajr', start:'টেস্ট' });
    });

    refreshUI();
  }

  function refreshUI(){
    const btn = document.getElementById('azanToggleBtn');
    const status = document.getElementById('azanStatus');
    if(!btn) return;
    if(enabled){
      btn.textContent = '✅ আযান চালু আছে (বন্ধ করতে ক্লিক)';
      btn.classList.add('active');
    } else {
      btn.textContent = '🔊 আযান চালু করুন';
      btn.classList.remove('active');
    }
    updateStatusText();
    updateFab();
  }

  function updateStatusText(){
    const status = document.getElementById('azanStatus');
    if(!status) return;
    if(!enabled){
      status.textContent = 'আযান রিমাইন্ডার বন্ধ আছে। চালু করলে নামাজের সময়ে আযান বাজবে।';
      return;
    }
    let prayers = null;
    try { if(typeof currentPrayers !== 'undefined') prayers = currentPrayers; } catch(e){}
    if(!prayers || !prayers.length){
      status.textContent = '✅ চালু আছে — নামাজের সময় লোড হলে আযান বাজবে।';
      return;
    }
    const now = new Date();
    const nowMin = now.getHours()*60 + now.getMinutes();
    let next = null;
    for(const p of prayers){
      const [h,m] = p.start.split(':').map(Number);
      const tMin = h*60 + m;
      if(tMin >= nowMin){ next = p; break; }
    }
    if(!next) next = prayers[0];
    status.textContent = `✅ চালু আছে — পরবর্তী আযান: ${next.bn} (${next.start})। অ্যাপটি খোলা বা ব্যাকগ্রাউন্ডে রাখুন।`;
  }

  function dateKey(){ return new Date().toISOString().slice(0,10); }

  function checkPrayerTime(){
    if(!enabled || playing) return;
    let prayers = null;
    try { if(typeof currentPrayers !== 'undefined') prayers = currentPrayers; } catch(e){}
    if(!prayers || !prayers.length) return;

    const now = new Date();
    const hh = String(now.getHours()).padStart(2,'0');
    const mm = String(now.getMinutes()).padStart(2,'0');
    const cur = `${hh}:${mm}`;

    for(const p of prayers){
      if(p.start === cur){
        const playedKey = `ascend-azan-played-${dateKey()}-${p.en}`;
        if(localStorage.getItem(playedKey)) continue;
        localStorage.setItem(playedKey, '1');
        playAzan(p);
        break;
      }
    }
  }

  // Listen to SW push messages for Azan
  if('serviceWorker' in navigator){
    navigator.serviceWorker.addEventListener('message', ev => {
      const msg = ev.data;
      if(msg && msg.type === 'PLAY_AZAN' && enabled && !playing){
        const p = msg.prayer || { bn:'নামাজ', en:'Prayer', ar:'الصلاة', start:'' };
        // mark played
        localStorage.setItem(`ascend-azan-played-${dateKey()}-${p.en}`, '1');
        playAzan(p);
      }
    });
  }

  // Periodic checks
  setInterval(checkPrayerTime, 5000);
  setInterval(updateStatusText, 30000);

  // Also check when tab becomes visible / focused
  document.addEventListener('visibilitychange', () => {
    if(!document.hidden) checkPrayerTime();
  });

  // Mount when DOM ready
  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', mountUI);
  } else {
    mountUI();
  }
  setTimeout(mountUI, 800);
})();

/* ============ BANGLISH SMART SEARCH FIX ============ */
(function(){
  const MAP = {
    'ghumanor':'ঘুমানোর','ghumer':'ঘুমের','ghuman':'ঘুমান','ghum':'ঘুম',
    'dowa':'দোয়া','dua':'দোয়া','doa':'দোয়া','duaa':'দোয়া',
    'namaz':'নামাজ','namaj':'নামাজ','salat':'নামাজ','namazer':'নামাজের',
    'oju':'অজু','ozu':'অজু','wudu':'অজু','ojur':'অজুর',
    'sana':'সানা','ruku':'রুকু','rukoo':'রুকু','rukur':'রুকুর',
    'sijda':'সিজদা','sajda':'সিজদা','sijdah':'সিজদা',
    'tashahhud':'তাশাহহুদ','attahiyat':'তাশাহহুদ','attahiyatu':'তাশাহহুদ',
    'darud':'দরূদ','duruud':'দরূদ','dorud':'দরূদ',
    'masura':'মাসূরা','doya':'দোয়া',
    'khabarer':'খাবারের','khabar':'খাবার','khawa':'খাবার','khaowa':'খাবার',
    'uthar':'ওঠার','utha':'ওঠা','theke':'থেকে',
    'masjid':'মসজিদ','mosjid':'মসজিদ','moshjid':'মসজিদ',
    'toilet':'টয়লেট','bathroom':'টয়লেট',
    'pitamatar':'পিতা-মাতার','pita':'পিতা','mata':'মাতা',
    'sokal':'সকাল','shokal':'সকাল','raat':'রাত','rat':'রাত','rate':'রাতে',
    'bipod':'বিপদ','duchinta':'দুশ্চিন্তা','pareshani':'দুশ্চিন্তা',
    'salam':'সালাম','allah':'আল্লাহ','nabi':'নবী',
    'sura':'সূরা','surah':'সূরা','quran':'কুরআন','kuran':'কুরআন'
  };

  function bnConvert(q){
    let out = (q || '').toLowerCase();
    out = out.replace(/ghum theke utha/g, 'ঘুম থেকে ওঠা');
    out = out.replace(/ghum theke uthar/g, 'ঘুম থেকে ওঠার');
    Object.keys(MAP).sort((a,b)=>b.length-a.length).forEach(k=>{
      out = out.replace(new RegExp('\\b'+k+'\\b','g'), MAP[k]);
    });
    return out;
  }

  window.searchData = function(q, cat){
    const active = cat || (typeof activeCat !== 'undefined' ? activeCat : 'all');
    q = (q || '').trim().toLowerCase();
    const pool = active === 'all' ? DATA : DATA.filter(i => i.cat === active);
    if(!q) return pool;

    const conv = bnConvert(q);
    const terms = [...new Set([...q.split(/\s+/), ...conv.split(/\s+/)])].filter(Boolean);

    return pool.map(i => {
      const txt = `${i.title} ${i.bangla} ${i.meaning} ${i.arabic} ${i.source} ${i.cat}`.toLowerCase();
      let sc = 0;
      terms.forEach(t => {
        if(txt.includes(t)) sc += 2;
        else if(t.length > 2 && txt.includes(t.slice(0, Math.min(4, t.length)))) sc += 1;
      });
      return {i, sc};
    }).filter(x => x.sc > 0).sort((a,b) => b.sc - a.sc).map(x => x.i);
  };
})();
/* ============ ENGLISH HIJRI DATE + PRAYER COUNTDOWN ============ */
(function () {
  const HIJRI_EN_MONTHS = {
    1: "Muharram", 2: "Safar", 3: "Rabi' al-Awwal", 4: "Rabi' al-Thani",
    5: "Jumada al-Awwal", 6: "Jumada al-Thani", 7: "Rajab", 8: "Sha'ban",
    9: "Ramadan", 10: "Shawwal", 11: "Dhu al-Qi'dah", 12: "Dhu al-Hijjah"
  };

  const BN_DIGITS = ["০","১","২","৩","৪","৫","৬","৭","৮","৯"];
  const toBn = s => String(s).replace(/\d/g, d => BN_DIGITS[d]);
  const pad2 = n => String(n).padStart(2, "0");

  function getEnglishHijri(date) {
    try {
      const fmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
        day: "numeric", month: "numeric", year: "numeric"
      });
      const parts = fmt.formatToParts(date);
      let day = 1, month = 7, year = 1448;
      parts.forEach(p => {
        if (p.type === "day") day = parseInt(p.value, 10);
        if (p.type === "month") month = parseInt(p.value, 10);
        if (p.type === "year") year = parseInt(p.value.replace(/[^\d]/g, ""), 10);
      });
      const weekday = date.toLocaleDateString("en-GB", { weekday: "long" });
      const monthName = HIJRI_EN_MONTHS[month] || "";
      return `${weekday}, ${day} ${monthName} ${year} AH`;
    } catch (e) {
      return "";
    }
  }

  function parseMinutes(t) {
    const clean = String(t || "00:00").split(" ")[0];
    const [h, m] = clean.split(":").map(Number);
    return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
  }

  function getPrayersList() {
    try {
      if (typeof currentPrayers !== "undefined" && Array.isArray(currentPrayers) && currentPrayers.length === 5) {
        return currentPrayers;
      }
    } catch (e) {}
    const cards = document.querySelectorAll("#prayerCards .prayer-card");
    const arr = [];
    cards.forEach(c => {
      const bn = c.querySelector(".p-name")?.textContent?.trim() || "";
      const en = c.querySelector(".p-en")?.textContent?.trim() || "";
      const ar = c.querySelector(".p-ar")?.textContent?.trim() || "";
      const start = c.querySelector(".p-time")?.textContent?.trim() || "";
      const end = (c.querySelector(".p-end")?.textContent?.trim() || "").replace(/[^0-9:]/g, "");
      if (bn && start) arr.push({ bn, en, ar, start, end });
    });
    return arr;
  }

  function calcCurrentPrayer(prayers, now) {
    if (!prayers || prayers.length < 5) return null;

    const map = {};
    prayers.forEach((p, idx) => {
      const k = (p.en || "").toLowerCase();
      if (k) map[k] = p;
      else map[["fajr","dhuhr","asr","maghrib","isha"][idx]] = p;
    });

    const fajr = map.fajr || prayers[0];
    const dhuhr = map.dhuhr || prayers[1];
    const asr = map.asr || prayers[2];
    const maghrib = map.maghrib || prayers[3];
    const isha = map.isha || prayers[4];

    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const nowMin = nowSec / 60;

    const fStart = parseMinutes(fajr.start), fEnd = parseMinutes(fajr.end);
    const dStart = parseMinutes(dhuhr.start), dEnd = parseMinutes(dhuhr.end);
    const aStart = parseMinutes(asr.start), aEnd = parseMinutes(asr.end);
    const mStart = parseMinutes(maghrib.start), mEnd = parseMinutes(maghrib.end);
    const iStart = parseMinutes(isha.start), iEnd = parseMinutes(isha.end || fajr.start);

    if (nowMin >= fStart && nowMin < fEnd) {
      return { prayer: fajr, active: true, elapsed: nowSec - fStart * 60, total: (fEnd - fStart) * 60, endStr: fajr.end };
    }
    if (nowMin >= dStart && nowMin < dEnd) {
      return { prayer: dhuhr, active: true, elapsed: nowSec - dStart * 60, total: (dEnd - dStart) * 60, endStr: dhuhr.end };
    }
    if (nowMin >= aStart && nowMin < aEnd) {
      return { prayer: asr, active: true, elapsed: nowSec - aStart * 60, total: (aEnd - aStart) * 60, endStr: asr.end };
    }
    if (nowMin >= mStart && nowMin < mEnd) {
      return { prayer: maghrib, active: true, elapsed: nowSec - mStart * 60, total: (mEnd - mStart) * 60, endStr: maghrib.end };
    }
    if (nowMin >= iStart) {
      const total = (1440 - iStart + fStart) * 60;
      const elapsed = nowSec - iStart * 60;
      return { prayer: isha, active: true, elapsed, total, endStr: isha.end || fajr.start };
    }
    if (nowMin < fStart) {
      const total = (1440 - iStart + fStart) * 60;
      const elapsed = (1440 - iStart) * 60 + nowSec;
      return { prayer: isha, active: true, elapsed, total, endStr: isha.end || fajr.start };
    }

    return {
      prayer: dhuhr, active: false,
      elapsed: nowSec - fEnd * 60,
      total: (dStart - fEnd) * 60,
      endStr: dhuhr.start
    };
  }

  function formatLeft(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${toBn(pad2(h))} ঘণ্টা ${toBn(pad2(m))} মিনিট ${toBn(pad2(s))} সেকেন্ড`;
    return `${toBn(pad2(m))} মিনিট ${toBn(pad2(s))} সেকেন্ড`;
  }

  const st = document.createElement("style");
  st.textContent = `
    .prayer-left-box {
      margin-top: 10px;
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--input-bg);
      border: 1px solid var(--border);
      text-align: center;
    }
    .prayer-left-title {
      font-size: 13px;
      color: var(--accent);
      font-weight: 700;
    }
    .prayer-left-time {
      font-size: 18px;
      font-weight: 800;
      color: var(--accent2);
      margin: 4px 0;
    }
    .prayer-progress {
      width: 100%;
      height: 7px;
      background: var(--card);
      border-radius: 6px;
      overflow: hidden;
      margin-top: 6px;
      border: 1px solid var(--border);
    }
    .prayer-progress-fill {
      height: 100%;
      background: linear-gradient(90deg, var(--accent), var(--accent2));
      width: 0%;
      transition: width 0.5s;
    }
    .prayer-left-sub {
      font-size: 11px;
      color: var(--muted);
      margin-top: 4px;
    }
  `;
  document.head.appendChild(st);

  function renderDateAndCountdown() {
    const n = new Date();

    const dateLine = document.getElementById("dateLine");
    const clockLine = document.getElementById("clockLine");
    if (dateLine) {
      const enGreg = n.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
      const bnGreg = n.toLocaleDateString("bn-BD", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
      const enHijri = getEnglishHijri(n);
      dateLine.innerHTML = `
        <div>📅 ${bnGreg} | ${enGreg}</div>
        <div style="font-size:13px;color:var(--accent2);margin-top:3px;direction:ltr">🌙 ${enHijri}</div>
      `;
    }

    if (clockLine) {
      const tEn = n.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      const tBn = toBn(tEn);

      const prayers = getPrayersList();
      const state = calcCurrentPrayer(prayers, n);
      let statusHTML = "";

      if (state) {
        const leftSec = Math.max(0, state.total - state.elapsed);
        const pct = Math.min(100, Math.max(0, (state.elapsed / state.total) * 100));
        const title = state.active
          ? `🕌 চলমান ওয়াক্ত: ${state.prayer.bn} (${state.prayer.en})`
          : `⏳ পরবর্তী ওয়াক্ত: ${state.prayer.bn} (${state.prayer.en})`;
        const sub = state.active
          ? `শেষ সময়: ${state.endStr}`
          : `শুরু হবে: ${state.prayer.start}`;

        statusHTML = `
          <div class="prayer-left-box">
            <div class="prayer-left-title">${title}</div>
            <div class="prayer-left-time">⏳ ${formatLeft(leftSec)} বাকি</div>
            <div class="prayer-progress"><div class="prayer-progress-fill" style="width:${pct.toFixed(1)}%"></div></div>
            <div class="prayer-left-sub">${sub} • অতিবাহিত ${toBn(Math.round(pct))}%</div>
          </div>
        `;
      }

      clockLine.innerHTML = `<div>🕐 ${tBn} | ${tEn}</div>${statusHTML}`;
    }
  }

  window.updateDateTime = renderDateAndCountdown;

  setInterval(renderDateAndCountdown, 1000);
  document.addEventListener("DOMContentLoaded", renderDateAndCountdown);
  setTimeout(renderDateAndCountdown, 500);
})();
