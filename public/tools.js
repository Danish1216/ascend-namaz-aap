/* ============================================================
   ASCEND ALL-IN-ONE EXTRA FEATURES:
   1. Tasbih Counter
   2. Qibla Compass
   3. Shab-e-Meraj & Shab-e-Barat Countdown + Amal
   4. Ramadan Calendar, Sehri-Iftar Timing & Roja Dua
   5. Favorite Dua & Surah Bookmarks
   ============================================================ */
(function () {
  const BN_DIGITS = ["০","১","২","৩","৪","৫","৬","৭","৮","৯"];
  const toBn = s => String(s).replace(/\d/g, d => BN_DIGITS[d]);
  const pad2 = n => String(n).padStart(2, "0");

  /* ---------- ZIKR LIST ---------- */
  const ZIKRS = [
    { id: "subhanallah", bn: "সুবহানাল্লাহ", ar: "سُبْحَانَ اللَّهِ", target: 33 },
    { id: "alhamdulillah", bn: "আলহামদুলিল্লাহ", ar: "الْحَمْدُ لِلَّهِ", target: 33 },
    { id: "allahuakbar", bn: "আল্লাহু আকবার", ar: "اللَّهُ أَكْبَرُ", target: 33 },
    { id: "lailaha", bn: "লা ইলাহা ইল্লাল্লাহ", ar: "لَا إِلَٰهَ إِلَّا اللَّهُ", target: 100 },
    { id: "astaghfirullah", bn: "আস্তাগফিরুল্লাহ", ar: "أَسْتَغْفِرُ اللَّهَ", target: 100 },
    { id: "durood", bn: "দরূদ শরীফ", ar: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ", target: 100 },
    { id: "free", bn: "ফ্রি কাউন্টার", ar: "ذِكْر", target: 999 }
  ];

  /* ---------- DISTRICT COORDS FOR QIBLA ---------- */
  const DISTRICT_COORDS = {
    Dhaka: [23.8103, 90.4125], Chattogram: [22.3569, 91.7832], Sylhet: [24.8949, 91.8687],
    Rajshahi: [24.3745, 88.6042], Khulna: [22.8456, 89.5403], Barishal: [22.7010, 90.3535],
    Rangpur: [25.7439, 89.2752], Mymensingh: [24.7471, 90.4203], Comilla: [23.4607, 91.1809],
    Noakhali: [22.8696, 91.0994], Bogura: [24.8465, 89.3773], "Cox's Bazar": [21.4272, 92.0058],
    Panchagarh: [26.3334, 88.5514], Thakurgaon: [26.0337, 88.4616], Dinajpur: [25.6217, 88.6354]
  };
  const KAABA = { lat: 21.4225, lon: 39.8262 };

  /* ---------- FALLBACK RAMADAN 30-DAY TABLE (DHAKA) ---------- */
  const RAMADAN_FALLBACK = Array.from({ length: 30 }, (_, i) => {
    const day = i + 1;
    const baseF = new Date(2026, 1, 18, 5, 12);
    const baseM = new Date(2026, 1, 18, 17, 56);
    const f = new Date(baseF.getTime() - i * 55000);
    const m = new Date(baseM.getTime() + i * 48000);
    return {
      day,
      sehri: `${pad2(f.getHours())}:${pad2(f.getMinutes())}`,
      iftar: `${pad2(m.getHours())}:${pad2(m.getMinutes())}`
    };
  });

  /* ---------- STATE ---------- */
  let state = {
    zikrId: localStorage.getItem("ascend_tasbih_zikr") || "subhanallah",
    count: parseInt(localStorage.getItem("ascend_tasbih_count") || "0", 10),
    totalRounds: parseInt(localStorage.getItem("ascend_tasbih_rounds") || "0", 10),
    qiblaBearing: 277,
    deviceHeading: null,
    sensorAvailable: false,
    ramadanRows: null
  };

  /* ---------- STYLES ---------- */
  const style = document.createElement("style");
  style.textContent = `
    .extra-grid{display:grid;grid-template-columns:1fr;gap:14px;margin-top:10px}
    @media(min-width:700px){.extra-grid{grid-template-columns:1fr 1fr}}
    .tool-card{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:16px;backdrop-filter:blur(8px)}
    .tool-title{font-size:17px;font-weight:800;color:var(--accent);margin:0 0 10px;display:flex;align-items:center;gap:8px}
    .zikr-select,.extra-select{width:100%;padding:10px;border-radius:10px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);margin-bottom:10px;font-weight:600}
    .zikr-ar{font-family:'Amiri Quran',serif;font-size:26px;direction:rtl;text-align:center;color:var(--accent2);margin:6px 0}
    .zikr-bn{text-align:center;font-size:15px;font-weight:700;color:var(--text);margin-bottom:10px}
    .tasbih-wrap{display:flex;flex-direction:column;align-items:center;gap:12px;margin:12px 0}
    .tasbih-btn{
      width:175px;height:175px;border-radius:50%;border:3px solid var(--accent);
      background:radial-gradient(circle at 30% 30%, rgba(34,197,94,.28), var(--input-bg));
      color:var(--text);display:flex;flex-direction:column;align-items:center;justify-content:center;
      cursor:pointer;user-select:none;touch-action:manipulation;
      box-shadow:0 0 28px rgba(34,197,94,.22), inset 0 0 18px rgba(0,0,0,.2);
      transition:transform .08s ease;
    }
    .tasbih-btn:active{transform:scale(.95);border-color:var(--accent2)}
    .tasbih-count{font-size:52px;font-weight:900;color:var(--accent2);line-height:1}
    .tasbih-target{font-size:13px;color:var(--muted);margin-top:6px}
    .tasbih-sub{font-size:12px;color:var(--accent);margin-top:2px}
    .tasbih-progress{width:100%;height:8px;background:var(--input-bg);border:1px solid var(--border);border-radius:8px;overflow:hidden}
    .tasbih-progress-fill{height:100%;width:0%;background:linear-gradient(90deg,var(--accent),var(--accent2));transition:width .2s}
    .tasbih-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;width:100%}
    .t-btn{flex:1;min-width:95px;padding:10px;border-radius:10px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-weight:700;cursor:pointer}
    .t-btn.accent{background:linear-gradient(90deg,var(--accent),#16a34a);color:#052e16;border:0}
    .t-btn.danger{border-color:#ef4444;color:#ef4444}

    /* Compass */
    .compass-wrap{display:flex;flex-direction:column;align-items:center;gap:12px;margin:12px 0}
    .compass-dial{
      position:relative;width:210px;height:210px;border-radius:50%;border:3px solid var(--accent);
      background:radial-gradient(circle, var(--input-bg) 60%, rgba(34,197,94,.12) 100%);
      box-shadow:0 0 25px rgba(0,0,0,.35);display:grid;place-items:center;transition:background .3s;
    }
    .compass-dial.aligned{border-color:var(--accent2);box-shadow:0 0 35px rgba(250,204,21,.45)}
    .compass-rose{position:absolute;inset:0;border-radius:50%;transition:transform .18s linear}
    .compass-mark{position:absolute;font-weight:800;font-size:14px;color:var(--text)}
    .compass-mark.n{top:8px;left:50%;transform:translateX(-50%);color:#ef4444}
    .compass-mark.e{right:10px;top:50%;transform:translateY(-50%)}
    .compass-mark.s{bottom:8px;left:50%;transform:translateX(-50%)}
    .compass-mark.w{left:10px;top:50%;transform:translateY(-50%)}
    .qibla-needle{position:absolute;inset:0;display:grid;place-items:center;transition:transform .18s linear}
    .qibla-arrow{
      width:0;height:0;border-left:13px solid transparent;border-right:13px solid transparent;
      border-bottom:88px solid var(--accent2);filter:drop-shadow(0 0 8px rgba(250,204,21,.7));
      transform:translateY(-38px);
    }
    .qibla-arrow::after{content:"🕋";position:absolute;top:-26px;left:-10px;font-size:19px}
    .compass-center-dot{width:14px;height:14px;border-radius:50%;background:var(--accent);box-shadow:0 0 10px var(--accent);z-index:2}
    .qibla-info{text-align:center;font-size:13px;color:var(--muted);line-height:1.6}
    .qibla-info b{color:var(--accent2);font-size:16px}
    .qibla-status{font-size:13px;font-weight:700;padding:8px 12px;border-radius:10px;background:var(--input-bg);border:1px solid var(--border);text-align:center;width:100%}

    /* Events / Ramadan */
    .event-card{padding:12px 14px;border-radius:12px;background:var(--input-bg);border:1px solid var(--border);margin-bottom:10px}
    .event-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
    .event-title{font-size:15px;font-weight:800;color:var(--accent)}
    .event-badge{padding:3px 10px;border-radius:20px;background:var(--card);border:1px solid var(--accent);color:var(--accent2);font-size:12px;font-weight:700}
    .event-date{font-size:12px;color:var(--muted);margin:4px 0 6px}
    .event-desc{font-size:13px;line-height:1.6;color:var(--text)}
    .cal-table{width:100%;border-collapse:collapse;font-size:13px;margin-top:10px}
    .cal-table th,.cal-table td{padding:8px 6px;border-bottom:1px solid var(--border);text-align:center}
    .cal-table th{color:var(--accent);font-weight:700;background:var(--input-bg)}
    .cal-scroll{max-height:320px;overflow:auto;border:1px solid var(--border);border-radius:10px}

    /* Bookmarks */
    .fav-star{
      background:transparent;border:0;font-size:19px;cursor:pointer;
      color:var(--muted);padding:2px 4px;transition:transform .15s,color .15s;
    }
    .fav-star.active{color:var(--accent2);transform:scale(1.15)}
    .card-head-row{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
    .surah-star{margin-left:auto;background:transparent;border:0;font-size:18px;cursor:pointer;color:var(--muted)}
    .surah-star.active{color:var(--accent2)}
  `;
  document.head.appendChild(style);

  /* ============================================================
     HELPER: HIJRI DATE & UPCOMING EVENTS
     ============================================================ */
  function getHijriParts(date) {
    try {
      const fmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
        day: "numeric", month: "numeric", year: "numeric"
      });
      const parts = fmt.formatToParts(date);
      let day = 1, month = 1, year = 1448;
      parts.forEach(p => {
        if (p.type === "day") day = parseInt(p.value, 10);
        if (p.type === "month") month = parseInt(p.value, 10);
        if (p.type === "year") year = parseInt(p.value.replace(/[^\d]/g, ""), 10);
      });
      return { day, month, year };
    } catch (e) {
      return null;
    }
  }

  function findNextHijriDate(targetMonth, targetDay) {
    const start = new Date();
    start.setHours(0,0,0,0);
    for (let i = 0; i < 420; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const h = getHijriParts(d);
      if (h && h.month === targetMonth && h.day === targetDay) {
        return { date: d, daysLeft: i, hijri: h };
      }
    }
    return null;
  }

  function formatBnDate(d) {
    return d.toLocaleDateString("bn-BD", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }

  function renderEventsSection() {
    const box = document.getElementById("eventsBox");
    if (!box) return;

    const meraj = findNextHijriDate(7, 27); // 27 Rajab
    const barat = findNextHijriDate(8, 15); // 15 Sha'ban
    const ramadan = findNextHijriDate(9, 1); // 1 Ramadan
    const eidFitr = findNextHijriDate(10, 1); // 1 Shawwal

    const cards = [];
    if (meraj) {
      cards.push(`
        <div class="event-card">
          <div class="event-head">
            <div class="event-title">✨ শবে মেরাজ (২৭ রজব)</div>
            <div class="event-badge">${meraj.daysLeft === 0 ? "আজ" : toBn(meraj.daysLeft) + " দিন বাকি"}</div>
          </div>
          <div class="event-date">📅 ${formatBnDate(meraj.date)} • ${toBn(meraj.hijri.day)} রজব ${toBn(meraj.hijri.year)} হিজরি</div>
          <div class="event-desc">মহানবী (ﷺ)-এর ঊর্ধ্বজগতে ভ্রমণ (ইসরা ও মেরাজ) এর স্মৃতিবাহক রাত। এই রাতে বেশি বেশি নফল নামাজ, তাসবিহ-তাহলিল, কুরআন তিলাওয়াত, ইস্তিগফার ও দান-সদকা করা যায়।</div>
        </div>
      `);
    }
    if (barat) {
      cards.push(`
        <div class="event-card">
          <div class="event-head">
            <div class="event-title">🌕 শবে বরাত (১৫ শাবান)</div>
            <div class="event-badge">${barat.daysLeft === 0 ? "আজ" : toBn(barat.daysLeft) + " দিন বাকি"}</div>
          </div>
          <div class="event-date">📅 ${formatBnDate(barat.date)} • ${toBn(barat.hijri.day)} শাবান ${toBn(barat.hijri.year)} হিজরি</div>
          <div class="event-desc">শাবান মাসের মধ্যম রাত। রাসূলুল্লাহ (ﷺ) শাবান মাসে বেশি রোজা রাখতেন এবং রাত জেগে ইবাদত করতেন। নফল নামাজ, কুরআন তিলাওয়াত, তাওবা-ইস্তিগফার ও ক্ষমা প্রার্থনা করা উত্তম।</div>
        </div>
      `);
    }
    if (ramadan) {
      cards.push(`
        <div class="event-card">
          <div class="event-head">
            <div class="event-title">🌙 পবিত্র রমজান মাস শুরু (১ রমজান)</div>
            <div class="event-badge">${ramadan.daysLeft === 0 ? "আজ" : toBn(ramadan.daysLeft) + " দিন বাকি"}</div>
          </div>
          <div class="event-date">📅 ${formatBnDate(ramadan.date)} • ${toBn(ramadan.hijri.day)} রমজান ${toBn(ramadan.hijri.year)} হিজরি</div>
          <div class="event-desc">সিয়াম সাধনার পবিত্র মাস। সেহরি, রোজা ও ইফতার এবং তারাবিহর নামাজের প্রস্তুতি নিন। নিচে রমজান ক্যালেন্ডার ও সেহরি-ইফতারের সময় দেওয়া আছে।</div>
        </div>
      `);
    }
    if (eidFitr) {
      cards.push(`
        <div class="event-card">
          <div class="event-head">
            <div class="event-title">🎉 ঈদুল ফিতর (১ শাওয়াল)</div>
            <div class="event-badge">${toBn(eidFitr.daysLeft)} দিন বাকি</div>
          </div>
          <div class="event-date">📅 ${formatBnDate(eidFitr.date)} • ${toBn(eidFitr.hijri.day)} শাওয়াল ${toBn(eidFitr.hijri.year)} হিজরি</div>
          <div class="event-desc">রমজানের পর খুশির ঈদ। ফিতরা আদায় ও ঈদের নামাজের প্রস্তুতি নিন।</div>
        </div>
      `);
    }
    box.innerHTML = cards.join("");
  }

  /* ============================================================
     RAMADAN SEHRI-IFTAR & CALENDAR
     ============================================================ */
  function getTodaySehriIftar() {
    try {
      if (typeof currentPrayers !== "undefined" && Array.isArray(currentPrayers) && currentPrayers.length) {
        const fajr = currentPrayers.find(p => (p.en || "").toLowerCase() === "fajr") || currentPrayers[0];
        const maghrib = currentPrayers.find(p => (p.en || "").toLowerCase() === "maghrib") || currentPrayers[3];
        if (fajr && maghrib) {
          return { sehriEnd: fajr.start, iftar: maghrib.start, fajrEnd: fajr.end };
        }
      }
    } catch (e) {}
    return { sehriEnd: "05:12", iftar: "17:56", fajrEnd: "06:30" };
  }

  function parseMin(t) {
    const c = String(t || "00:00").split(" ")[0];
    const [h, m] = c.split(":").map(Number);
    return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
  }

  function updateSehriIftarLive() {
    const info = document.getElementById("ramadanTodayBox");
    if (!info) return;

    const t = getTodaySehriIftar();
    const now = new Date();
    const nowSec = now.getHours()*3600 + now.getMinutes()*60 + now.getSeconds();
    const fMin = parseMin(t.sehriEnd);
    const mMin = parseMin(t.iftar);

    let status = "";
    let remaining = "";

    if (nowSec < fMin * 60) {
      const left = fMin * 60 - nowSec;
      status = "🌌 এখন সেহরির সময় — সেহরি শেষ হতে বাকি";
      remaining = formatLeft(left);
    } else if (nowSec < mMin * 60) {
      const left = mMin * 60 - nowSec;
      status = "☀️ রোজা চলছে — ইফতার হতে বাকি";
      remaining = formatLeft(left);
    } else {
      const nextFajr = (1440 - (now.getHours()*60 + now.getMinutes())) + fMin;
      const left = nextFajr * 60;
      status = "🌙 ইফতার সম্পন্ন — পরবর্তী সেহরি শেষ হতে বাকি";
      remaining = formatLeft(left);
    }

    info.innerHTML = `
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:14px;font-weight:700;color:var(--accent)">
        <span>🌙 সেহরি শেষ: ${toBn(t.sehriEnd)}</span>
        <span>🌇 ইফতার: ${toBn(t.iftar)}</span>
      </div>
      <div style="margin-top:8px;padding:8px 10px;border-radius:8px;background:var(--input-bg);border:1px solid var(--border);text-align:center">
        <div style="font-size:12px;color:var(--muted)">${status}</div>
        <div style="font-size:18px;font-weight:800;color:var(--accent2);margin-top:3px">⏳ ${remaining}</div>
      </div>
    `;
  }

  function formatLeft(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${toBn(pad2(h))} ঘণ্টা ${toBn(pad2(m))} মিনিট ${toBn(pad2(s))} সেকেন্ড`;
    return `${toBn(pad2(m))} মিনিট ${toBn(pad2(s))} সেকেন্ড`;
  }

  async function loadRamadanCalendar() {
    const wrap = document.getElementById("ramadanCalWrap");
    if (!wrap) return;
    wrap.innerHTML = `<div class="loading">রমজান ক্যালেন্ডার লোড হচ্ছে…</div>`;

    // Determine selected city/country
    let city = "Dhaka", country = "Bangladesh";
    try {
      const isBD = typeof currentMode !== "undefined" && currentMode === "bd";
      if (!isBD) {
        city = document.getElementById("cityInput")?.value?.trim() || "London";
        country = document.getElementById("country")?.value || "United Kingdom";
      }
    } catch (e) {}

    // Find upcoming Ramadan start year/month
    const ram = findNextHijriDate(9, 1);
    const targetDate = ram ? ram.date : new Date(2026, 1, 18);
    const year = targetDate.getFullYear();
    const month = targetDate.getMonth() + 1; // 1-12

    try {
      const url = `https://api.aladhan.com/v1/calendarByCity?city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}&method=1&month=${month}&year=${year}`;
      const res = await fetch(url);
      const j = await res.json();
      if (j.code !== 200) throw new Error("API error");
      const days = j.data.filter(d => parseInt(d.date.hijri.month.number, 10) === 9);
      if (!days.length) throw new Error("No Ramadan days");

      state.ramadanRows = days.map((d, idx) => ({
        day: idx + 1,
        sehri: (d.timings.Fajr || "").split(" ")[0],
        iftar: (d.timings.Maghrib || "").split(" ")[0],
        dateEn: d.date.readable,
        hijri: `${d.date.hijri.day} ${d.date.hijri.month.en} ${d.date.hijri.year}`
      }));
    } catch (e) {
      state.ramadanRows = RAMADAN_FALLBACK;
    }

    renderRamadanTable();
  }

  function renderRamadanTable() {
    const wrap = document.getElementById("ramadanCalWrap");
    if (!wrap || !state.ramadanRows) return;

    const rows = state.ramadanRows.map(r => `
      <tr>
        <td><b>${toBn(r.day)}</b></td>
        <td>${toBn(r.sehri)}</td>
        <td>${toBn(r.iftar)}</td>
        ${r.dateEn ? `<td style="font-size:11px;color:var(--muted)">${r.dateEn}</td>` : ""}
      </tr>
    `).join("");

    wrap.innerHTML = `
      <div class="cal-scroll">
        <table class="cal-table">
          <thead>
            <tr>
              <th>রোজা</th>
              <th>সেহরি শেষ</th>
              <th>ইফতার</th>
              ${state.ramadanRows[0]?.dateEn ? "<th>তারিখ</th>" : ""}
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <p class="note">সময় স্থানীয় মসজিদের ঘোষণা অনুযায়ী ১–২ মিনিট কম-বেশি হতে পারে।</p>
    `;
  }

  /* ============================================================
     TASBIH COUNTER
     ============================================================ */
  function getCurrentZikr() {
    return ZIKRS.find(z => z.id === state.zikrId) || ZIKRS[0];
  }

  function saveTasbih() {
    localStorage.setItem("ascend_tasbih_zikr", state.zikrId);
    localStorage.setItem("ascend_tasbih_count", String(state.count));
    localStorage.setItem("ascend_tasbih_rounds", String(state.totalRounds));
  }

  function playTick() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = 760;
      o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.07, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
      o.start(ctx.currentTime);
      o.stop(ctx.currentTime + 0.08);
    } catch (e) {}
  }

  function updateTasbihUI() {
    const z = getCurrentZikr();
    const sel = document.getElementById("zikrSelect");
    if (sel) sel.value = z.id;

    const arEl = document.getElementById("zikrArabic");
    const bnEl = document.getElementById("zikrBangla");
    const cntEl = document.getElementById("tasbihCount");
    const tgtEl = document.getElementById("tasbihTarget");
    const subEl = document.getElementById("tasbihSub");
    const fill = document.getElementById("tasbihFill");

    if (arEl) arEl.textContent = z.ar;
    if (bnEl) bnEl.textContent = z.bn;
    if (cntEl) cntEl.textContent = toBn(state.count);
    if (tgtEl) tgtEl.textContent = z.target >= 999 ? "ফ্রি (যত খুশি গণনা)" : `লক্ষ্য: ${toBn(z.target)} বার`;
    if (subEl) subEl.textContent = `সম্পন্ন রাউন্ড: ${toBn(state.totalRounds)} বার`;

    const pct = z.target >= 999 ? 0 : Math.min(100, (state.count / z.target) * 100);
    if (fill) fill.style.width = pct + "%";
  }

  function incrementTasbih() {
    const z = getCurrentZikr();
    state.count++;
    playTick();
    if (navigator.vibrate) { try { navigator.vibrate(18); } catch (e) {} }

    if (z.target < 999 && state.count >= z.target) {
      state.totalRounds++;
      if (navigator.vibrate) { try { navigator.vibrate([60, 40, 60]); } catch (e) {} }
      setTimeout(() => {
        state.count = 0;
        saveTasbih();
        updateTasbihUI();
      }, 350);
    }
    saveTasbih();
    updateTasbihUI();
  }

  /* ============================================================
     QIBLA COMPASS
     ============================================================ */
  function toRad(d) { return d * Math.PI / 180; }
  function toDeg(r) { return r * 180 / Math.PI; }

  function calcQiblaBearing(lat, lon) {
    const phi1 = toRad(lat);
    const phi2 = toRad(KAABA.lat);
    const dLon = toRad(KAABA.lon - lon);
    const y = Math.sin(dLon);
    const x = Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(dLon);
    let brng = toDeg(Math.atan2(y, x));
    return (brng + 360) % 360;
  }

  function getFallbackCoords() {
    const sel = document.getElementById("district");
    const key = sel ? sel.value : "Dhaka";
    const c = DISTRICT_COORDS[key] || DISTRICT_COORDS.Dhaka;
    return { lat: c[0], lon: c[1], source: key === "Dhaka" ? "ঢাকা (ডিফল্ট)" : key };
  }

  function getUserLocation() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(getFallbackCoords());
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, source: "GPS" }),
        () => resolve(getFallbackCoords()),
        { timeout: 6000, maximumAge: 600000 }
      );
    });
  }

  function updateCompassUI() {
    const needle = document.getElementById("qiblaNeedle");
    const rose = document.getElementById("compassRose");
    const dial = document.getElementById("compassDial");
    const angleTxt = document.getElementById("qiblaAngleTxt");
    const statusTxt = document.getElementById("qiblaStatus");

    if (angleTxt) angleTxt.textContent = `${toBn(Math.round(state.qiblaBearing))}°`;

    let relAngle = state.qiblaBearing;
    if (state.sensorAvailable && state.deviceHeading !== null) {
      relAngle = (state.qiblaBearing - state.deviceHeading + 360) % 360;
      if (rose) rose.style.transform = `rotate(${-state.deviceHeading}deg)`;
      if (needle) needle.style.transform = `rotate(${relAngle}deg)`;

      const diff = Math.min(Math.abs(relAngle), 360 - Math.abs(relAngle));
      if (dial) dial.classList.toggle("aligned", diff <= 6);
      if (statusTxt) {
        statusTxt.textContent = diff <= 6
          ? "✅ আপনি কিবলামুখী হয়ে আছেন!"
          : `🧭 ফোনটি ঘুরিয়ে কিবলার দিকে ধরুন (${toBn(Math.round(relAngle))}° ঘোরান)`;
      }
    } else {
      if (needle) needle.style.transform = `rotate(${relAngle}deg)`;
      if (statusTxt) {
        statusTxt.textContent = "কম্পাস সেন্সর সক্রিয় নয় — উত্তর (N) থেকে কিবলা এই কোণে।";
      }
    }
  }

  function startCompassListeners() {
    const handler = (e) => {
      let heading = null;
      if (typeof e.webkitCompassHeading === "number") heading = e.webkitCompassHeading;
      else if (typeof e.alpha === "number") heading = (360 - e.alpha) % 360;
      if (heading !== null && !isNaN(heading)) {
        state.sensorAvailable = true;
        state.deviceHeading = heading;
        updateCompassUI();
      }
    };
    if (window.DeviceOrientationEvent) {
      window.addEventListener("deviceorientationabsolute", handler, true);
      window.addEventListener("deviceorientation", handler, true);
    }
  }

  async function enableCompass() {
    const statusTxt = document.getElementById("qiblaStatus");
    if (statusTxt) statusTxt.textContent = "⏳ অবস্থান ও কম্পাস চালু হচ্ছে…";

    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === "function") {
      try {
        const perm = await DeviceOrientationEvent.requestPermission();
        if (perm === "granted") {
          window.addEventListener("deviceorientation", (e) => {
            let heading = typeof e.webkitCompassHeading === "number"
              ? e.webkitCompassHeading
              : (e.alpha !== null ? (360 - e.alpha) % 360 : null);
            if (heading !== null) {
              state.sensorAvailable = true;
              state.deviceHeading = heading;
              updateCompassUI();
            }
          }, true);
        }
      } catch (e) {}
    } else {
      startCompassListeners();
    }

    const loc = await getUserLocation();
    state.qiblaBearing = calcQiblaBearing(loc.lat, loc.lon);

    const infoEl = document.getElementById("qiblaLocationInfo");
    if (infoEl) {
      infoEl.innerHTML = `📍 অবস্থান: ${loc.source} (${loc.lat.toFixed(2)}, ${loc.lon.toFixed(2)}) • কিবলা কোণ: <b id="qiblaAngleTxt">${toBn(Math.round(state.qiblaBearing))}°</b>`;
    }
    updateCompassUI();
  }

  /* ============================================================
     BOOKMARKS (FAVORITE DUA & SURAH)
     ============================================================ */
  let favDuas = [];
  let favSurahs = [];
  try { favDuas = JSON.parse(localStorage.getItem("ascend_fav_duas") || "[]"); } catch (e) { favDuas = []; }
  try { favSurahs = JSON.parse(localStorage.getItem("ascend_fav_surahs") || "[]"); } catch (e) { favSurahs = []; }

  function saveFavs() {
    localStorage.setItem("ascend_fav_duas", JSON.stringify(favDuas));
    localStorage.setItem("ascend_fav_surahs", JSON.stringify(favSurahs));
  }

  function toggleFavDua(title, btn) {
    const idx = favDuas.indexOf(title);
    if (idx >= 0) favDuas.splice(idx, 1);
    else favDuas.push(title);
    saveFavs();
    if (btn) {
      btn.classList.toggle("active", favDuas.includes(title));
      btn.textContent = favDuas.includes(title) ? "★" : "☆";
    }
    syncAllCardStars();
    renderFavsSection();
  }

  function toggleFavSurah(num, btn) {
    const n = Number(num);
    const idx = favSurahs.indexOf(n);
    if (idx >= 0) favSurahs.splice(idx, 1);
    else favSurahs.push(n);
    saveFavs();
    if (btn) {
      btn.classList.toggle("active", favSurahs.includes(n));
      btn.textContent = favSurahs.includes(n) ? "★" : "☆";
    }
    syncAllSurahStars();
    renderFavsSection();
  }

  function syncAllCardStars() {
    document.querySelectorAll("#cards .card").forEach(card => {
      const h3 = card.querySelector("h3");
      if (!h3) return;
      const title = h3.textContent.split("[")[0].trim();
      const btn = card.querySelector(".fav-star");
      if (btn) {
        const isFav = favDuas.includes(title);
        btn.classList.toggle("active", isFav);
        btn.textContent = isFav ? "★" : "☆";
      }
    });
  }

  function syncAllSurahStars() {
    document.querySelectorAll("#surahList .surah-item").forEach(item => {
      const num = Number(item.dataset.num);
      const btn = item.querySelector(".surah-star");
      if (btn) {
        const isFav = favSurahs.includes(num);
        btn.classList.toggle("active", isFav);
        btn.textContent = isFav ? "★" : "☆";
      }
    });
  }

  function attachStarsToCards() {
    document.querySelectorAll("#cards .card").forEach(card => {
      if (card.querySelector(".fav-star")) return;
      const h3 = card.querySelector("h3");
      if (!h3) return;
      const title = h3.textContent.split("[")[0].trim();
      const btn = document.createElement("button");
      btn.className = "fav-star" + (favDuas.includes(title) ? " active" : "");
      btn.textContent = favDuas.includes(title) ? "★" : "☆";
      btn.title = "প্রিয় তালিকায় সেভ করুন";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleFavDua(title, btn);
      });
      h3.style.display = "flex";
      h3.style.justifyContent = "space-between";
      h3.style.alignItems = "center";
      h3.appendChild(btn);
    });
  }

  function attachStarsToSurahs() {
    document.querySelectorAll("#surahList .surah-item").forEach(item => {
      if (item.querySelector(".surah-star")) return;
      const num = Number(item.dataset.num);
      const btn = document.createElement("button");
      btn.className = "surah-star" + (favSurahs.includes(num) ? " active" : "");
      btn.textContent = favSurahs.includes(num) ? "★" : "☆";
      btn.title = "প্রিয় সূরায় সেভ করুন";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleFavSurah(num, btn);
      });
      item.appendChild(btn);
    });
  }

  function renderFavsSection() {
    const box = document.getElementById("favContentBox");
    if (!box) return;

    let html = "";

    // Favorite Duas
    const duaItems = (typeof DATA !== "undefined" ? DATA : []).filter(i => favDuas.includes(i.title));
    html += `<h3 class="tool-title">⭐ প্রিয় দোয়া ও নামাজের ধাপ (${toBn(duaItems.length)})</h3>`;
    if (!duaItems.length) {
      html += `<div class="event-card" style="font-size:13px;color:var(--muted)">এখনো কোনো দোয়া সেভ করা হয়নি। “নামাজ ও দোয়া” ট্যাব থেকে কার্ডের ☆ আইকনে ক্লিক করে সেভ করুন।</div>`;
    } else {
      html += duaItems.map(i => `
        <div class="card">
          <div class="card-head-row">
            <h3 style="margin:0;color:var(--accent)">${i.title}</h3>
            <button class="fav-star active" data-remove-dua="${i.title}">★</button>
          </div>
          ${i.arabic ? `<div class="arabic">${i.arabic}</div>` : ""}
          <div class="label">বাংলা নির্দেশনা</div>
          <div>${i.bangla}</div>
          <div class="label">অর্থ</div>
          <div>${i.meaning}</div>
          <div class="source">সূত্র: ${i.source}</div>
        </div>
      `).join("");
    }

    // Favorite Surahs
    html += `<h3 class="tool-title" style="margin-top:18px">⭐ প্রিয় সূরা (${toBn(favSurahs.length)})</h3>`;
    if (!favSurahs.length) {
      html += `<div class="event-card" style="font-size:13px;color:var(--muted)">এখনো কোনো সূরা সেভ করা হয়নি। “সূরা (১১৪)” ট্যাব থেকে ☆ আইকনে ক্লিক করে সেভ করুন।</div>`;
    } else {
      const BN_MAP = {
        1:"ফাতিহা", 2:"বাকারা", 18:"কাহফ", 36:"ইয়াসিন", 55:"রাহমান",
        67:"মুলক", 112:"ইখলাস", 113:"ফালাক", 114:"নাস"
      };
      html += `<div class="surah-grid">` + favSurahs.sort((a,b)=>a-b).map(n => `
        <div class="surah-item" data-fav-surah="${n}">
          <div class="surah-num">${toBn(n)}</div>
          <div class="surah-info">
            <div class="surah-en">${BN_MAP[n] || "সূরা"} <span style="font-size:12px;color:var(--muted)">(#${n})</span></div>
            <div class="surah-bn">পড়তে ক্লিক করুন</div>
          </div>
          <button class="surah-star active" data-remove-surah="${n}">★</button>
        </div>
      `).join("") + `</div>`;
    }

    box.innerHTML = html;

    // Bind remove buttons
    box.querySelectorAll("[data-remove-dua]").forEach(btn => {
      btn.addEventListener("click", () => {
        toggleFavDua(btn.dataset.removeDua);
      });
    });
    box.querySelectorAll("[data-remove-surah]").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleFavSurah(btn.dataset.removeSurah);
      });
    });
    box.querySelectorAll("[data-fav-surah]").forEach(item => {
      item.addEventListener("click", () => {
        const num = Number(item.dataset.favSurah);
        // Switch to surah tab and open modal if possible
        const surahTab = document.querySelector('.tab[data-tab="surah"]');
        if (surahTab) surahTab.click();
        setTimeout(() => {
          if (typeof openSurah === "function") openSurah(num);
          else if (typeof quranData !== "undefined" && quranData) {
            const s = quranData.find(x => x.number === num);
            if (s) {
              // fallback click rendered item
              const el = document.querySelector(`#surahList .surah-item[data-num="${num}"]`);
              if (el) el.click();
            }
          }
        }, 300);
      });
    });
  }

  /* ============================================================
     MOUNT TABS & SECTIONS
     ============================================================ */
  function mountAll() {
    const tabs = document.querySelector(".tabs");
    const wrap = document.querySelector(".wrap");
    if (!tabs || !wrap || document.getElementById("toolsSection")) return;

    // Add 3 new tab buttons
    const newTabs = [
      { key: "tools", label: "📿 তাসবিহ ও কিবলা" },
      { key: "ramadan", label: "🌙 রমজান ও বরকত" },
      { key: "fav", label: "⭐ প্রিয় বুকমার্ক" }
    ];
    newTabs.forEach(nt => {
      const b = document.createElement("button");
      b.className = "tab";
      b.dataset.tab = nt.key;
      b.textContent = nt.label;
      tabs.appendChild(b);
    });

    // Create Tools Section (Tasbih + Qibla)
    const toolsSec = document.createElement("section");
    toolsSec.id = "toolsSection";
    toolsSec.className = "hidden";
    toolsSec.innerHTML = `
      <div class="extra-grid">
        <div class="tool-card">
          <h3 class="tool-title">📿 ডিজিটাল তাসবিহ কাউন্টার</h3>
          <select id="zikrSelect" class="zikr-select">
            ${ZIKRS.map(z => `<option value="${z.id}">${z.bn} (${z.target >= 999 ? 'ফ্রি' : toBn(z.target) + ' বার'})</option>`).join("")}
          </select>
          <div class="zikr-ar" id="zikrArabic">سُبْحَانَ اللَّهِ</div>
          <div class="zikr-bn" id="zikrBangla">সুবহানাল্লাহ</div>
          <div class="tasbih-wrap">
            <button id="tasbihBtn" class="tasbih-btn" aria-label="তাসবিহ গণনা">
              <div class="tasbih-count" id="tasbihCount">০</div>
              <div class="tasbih-target" id="tasbihTarget">লক্ষ্য: ৩৩ বার</div>
              <div class="tasbih-sub" id="tasbihSub">সম্পন্ন রাউন্ড: ০ বার</div>
            </button>
            <div class="tasbih-progress"><div class="tasbih-progress-fill" id="tasbihFill"></div></div>
          </div>
          <div class="tasbih-actions">
            <button id="tasbihMinusBtn" class="t-btn">−১</button>
            <button id="tasbihResetBtn" class="t-btn danger">রিসেট (০)</button>
            <button id="tasbihRoundsBtn" class="t-btn">রাউন্ড রিসেট</button>
          </div>
          <p class="note">গণনা স্বয়ংক্রিয়ভাবে সেভ থাকবে—অ্যাপ বন্ধ করলেও মুছবে না।</p>
        </div>

        <div class="tool-card">
          <h3 class="tool-title">🧭 কিবলা কম্পাস</h3>
          <div class="compass-wrap">
            <div class="compass-dial" id="compassDial">
              <div class="compass-rose" id="compassRose">
                <span class="compass-mark n">N</span>
                <span class="compass-mark e">E</span>
                <span class="compass-mark s">S</span>
                <span class="compass-mark w">W</span>
              </div>
              <div class="qibla-needle" id="qiblaNeedle"><div class="qibla-arrow"></div></div>
              <div class="compass-center-dot"></div>
            </div>
            <div class="qibla-status" id="qiblaStatus">কম্পাস চালু করতে নিচের বাটনে ক্লিক করুন</div>
            <div class="qibla-info" id="qiblaLocationInfo">কিবলার দিক: <b id="qiblaAngleTxt">—</b></div>
            <button id="startCompassBtn" class="t-btn accent" style="width:100%">🧭 কম্পাস ও অবস্থান চালু করুন</button>
          </div>
          <p class="note">ফোনের কম্পাস সেন্সর ও লোকেশন অনুমতি দিলে কিবলার দিক লাইভ দেখাবে।</p>
        </div>
      </div>
    `;
    wrap.appendChild(toolsSec);

    // Create Ramadan & Events Section
    const ramadanSec = document.createElement("section");
    ramadanSec.id = "ramadanSection";
    ramadanSec.className = "hidden";
    ramadanSec.innerHTML = `
      <div class="extra-grid">
        <div class="tool-card">
          <h3 class="tool-title">🌙 শবে মেরাজ, শবে বরাত ও রমজান</h3>
          <div id="eventsBox"></div>
        </div>
        <div class="tool-card">
          <h3 class="tool-title">🕌 সেহরি ও ইফতার (আজকের সময়)</h3>
          <div id="ramadanTodayBox"></div>
          <div style="margin-top:12px;display:grid;gap:8px">
            <div class="event-card">
              <div class="event-title">🤲 সেহরির নিয়ত</div>
              <div class="arabic" style="font-size:16px;text-align:right;margin:6px 0">نَوَيْتُ أَنْ أَصُومَ غَدًا مِنْ شَهْرِ رَمَضَانَ</div>
              <div style="font-size:13px">নাওয়াইতু আন আছুমা গাদাম মিন শাহরি রমাদান।<br><i>অর্থ:</i> আমি রমজান মাসের আগামীকালের রোজার নিয়ত করলাম।</div>
            </div>
            <div class="event-card">
              <div class="event-title">🌇 ইফতারের দোয়া</div>
              <div class="arabic" style="font-size:16px;text-align:right;margin:6px 0">اللَّهُمَّ لَكَ صُمْتُ وَبِكَ آمَنْتُ وَعَلَيْكَ تَوَكَّلْتُ وَعَلَى رِزْقِكَ أَفْطَرْتُ</div>
              <div style="font-size:13px">আল্লাহুম্মা লাকা সুমতু ওয়া বিকা آمানতু ওয়া আলাইকা তাওয়াক্কালতু ওয়া আলা রিযকিকা আফতারতু।<br><i>অর্থ:</i> হে আল্লাহ! আমি আপনার জন্যই রোজা রেখেছি, আপনার প্রতি ঈমান এনেছি, আপনার উপরই ভরসা করেছি এবং আপনার দেওয়া রিজিক দিয়েই ইফতার করছি।</div>
            </div>
          </div>
        </div>
      </div>

      <div class="tool-card" style="margin-top:14px">
        <h3 class="tool-title">📅 রমজান ৩০ দিনের ক্যালেন্ডার (সেহরি ও ইফতার)</h3>
        <div id="ramadanCalWrap"></div>
        <button id="reloadRamadanBtn" class="t-btn accent" style="margin-top:10px">🔄 নির্বাচিত অবস্থান অনুযায়ী ক্যালেন্ডার আপডেট করুন</button>
      </div>
    `;
    wrap.appendChild(ramadanSec);

    // Create Favorites Section
    const favSec = document.createElement("section");
    favSec.id = "favSection";
    favSec.className = "hidden";
    favSec.innerHTML = `
      <div class="tool-card">
        <h3 class="tool-title">⭐ প্রিয় দোয়া ও সূরা বুকমার্ক</h3>
        <div id="favContentBox"></div>
      </div>
    `;
    wrap.appendChild(favSec);

    // Tab Switching Handler (capture phase to run cleanly after existing)
    document.querySelectorAll(".tab").forEach(btn => {
      if (btn.dataset.extraBound) return;
      btn.dataset.extraBound = "1";
      btn.addEventListener("click", () => {
        const t = btn.dataset.tab;
        const map = {
          list: "listSection",
          surah: "surahSection",
          times: "timesSection",
          chat: "chatSection",
          tools: "toolsSection",
          ramadan: "ramadanSection",
          fav: "favSection"
        };
        ["listSection", "surahSection", "timesSection", "chatSection", "toolsSection", "ramadanSection", "favSection"].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.classList.toggle("hidden", map[t] !== id);
        });

        if (t === "tools") {
          updateTasbihUI();
          if (!state.sensorAvailable) enableCompass();
        }
        if (t === "ramadan") {
          renderEventsSection();
          updateSehriIftarLive();
          loadRamadanCalendar();
        }
        if (t === "fav") {
          renderFavsSection();
        }
      });
    });

    // Bind Tasbih buttons
    document.getElementById("zikrSelect").addEventListener("change", (e) => {
      state.zikrId = e.target.value;
      state.count = 0;
      saveTasbih();
      updateTasbihUI();
    });
    document.getElementById("tasbihBtn").addEventListener("click", incrementTasbih);
    document.getElementById("tasbihMinusBtn").addEventListener("click", () => {
      state.count = Math.max(0, state.count - 1);
      saveTasbih();
      updateTasbihUI();
    });
    document.getElementById("tasbihResetBtn").addEventListener("click", () => {
      state.count = 0; saveTasbih(); updateTasbihUI();
    });
    document.getElementById("tasbihRoundsBtn").addEventListener("click", () => {
      state.count = 0; state.totalRounds = 0; saveTasbih(); updateTasbihUI();
    });

    // Bind Compass
    document.getElementById("startCompassBtn").addEventListener("click", enableCompass);
    document.getElementById("reloadRamadanBtn").addEventListener("click", loadRamadanCalendar);

    // Auto init Qibla
    (async () => {
      const loc = await getUserLocation();
      state.qiblaBearing = calcQiblaBearing(loc.lat, loc.lon);
      const infoEl = document.getElementById("qiblaLocationInfo");
      if (infoEl) {
        infoEl.innerHTML = `📍 অবস্থান: ${loc.source} (${loc.lat.toFixed(2)}, ${loc.lon.toFixed(2)}) • কিবলার কোণ: <b id="qiblaAngleTxt">${toBn(Math.round(state.qiblaBearing))}°</b>`;
      }
      updateCompassUI();
    })();
    startCompassListeners();

    // Live timers
    setInterval(updateSehriIftarLive, 1000);

    // Observe card & surah list updates to inject stars
    const cardsEl = document.getElementById("cards");
    const surahListEl = document.getElementById("surahList");
    if (cardsEl) {
      new MutationObserver(() => attachStarsToCards()).observe(cardsEl, { childList: true, subtree: true });
      attachStarsToCards();
    }
    if (surahListEl) {
      new MutationObserver(() => attachStarsToSurahs()).observe(surahListEl, { childList: true, subtree: true });
      attachStarsToSurahs();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountAll);
  } else {
    mountAll();
  }
  setTimeout(mountAll, 900);
})();
