const express = require('express');
const webpush = require('web-push');
const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const app = express();

// Render/Cloudflare-এর পেছনে থাকায় সঠিক IP পাওয়ার জন্য
app.set('trust proxy', 1);

// সিকিউরিটি হেডার (XSS, MIME sniffing ইত্যাদি থেকে সুরক্ষা)
app.use(helmet({
  contentSecurityPolicy: false
}));

// শুধু নিজের ডোমেইন থেকে API কলের অনুমতি (প্রয়োজনে লোকালহোস্টও রাখা হলো)
app.use(cors({
  origin: [
    'https://ascend-namaz-aap.onrender.com',
    'http://localhost:3000'
  ]
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// API Rate Limiting (অতিরিক্ত রিকোয়েস্ট বা অ্যাবিউজ আটকাতে)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // ১৫ মিনিট
  max: 200,                  // প্রতি IP-তে সর্বোচ্চ ২০০ রিকোয়েস্ট
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'অনেক বেশি রিকোয়েস্ট পাঠানো হয়েছে, কিছুক্ষণ পর চেষ্টা করুন।' }
});
app.use('/api/', apiLimiter);

/* ---------- VAPID Keys ---------- */
let VAPID_PUBLIC = process.env.VAPID_PUBLIC_KEY;
let VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY;
if (!VAPID_PUBLIC || !VAPID_PRIVATE) {
  const k = webpush.generateVAPIDKeys();
  VAPID_PUBLIC = k.publicKey;
  VAPID_PRIVATE = k.privateKey;
  console.log('⚠ Demo VAPID Keys (Render Environment Variables-এ যোগ করুন):');
  console.log('VAPID_PUBLIC_KEY=' + VAPID_PUBLIC);
  console.log('VAPID_PRIVATE_KEY=' + VAPID_PRIVATE);
}
webpush.setVapidDetails('mailto:admin@ascend.local', VAPID_PUBLIC, VAPID_PRIVATE);

/* ---------- Subscription store ---------- */
const DB = path.join(__dirname, 'subscriptions.json');
let subs = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB)) : [];
const save = () => {
  try { fs.writeFileSync(DB, JSON.stringify(subs, null, 2)); } catch (e) {}
};

/* ---------- Country → Method map ---------- */
const METHODS = {
  Bangladesh: 1, Pakistan: 1, India: 1, Afghanistan: 1, 'Sri Lanka': 1, Nepal: 1,
  'Saudi Arabia': 4, UAE: 4, Qatar: 4, Kuwait: 4, Bahrain: 4, Oman: 4, Yemen: 4,
  'United States': 2, Canada: 2,
  'United Kingdom': 15, France: 12, Germany: 3, Italy: 3, Spain: 3,
  Turkey: 13, Egypt: 5, Tunisia: 18, Algeria: 19, Morocco: 21,
  Indonesia: 20, Malaysia: 17, Singapore: 11,
  default: 3
};
const methodFor = (c) => METHODS[c] || METHODS.default;

/* ---------- Prayer times fetch + cache ---------- */
const cache = {};
async function getTimes(city, country) {
  const key = `${city}|${country}`;
  const today = new Date().toISOString().slice(0, 10);
  if (cache[key]?.date === today) return cache[key];

  const now = new Date();
  const d = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
  const url = `https://api.aladhan.com/v1/timingsByCity/${d}?city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}&method=${methodFor(country)}`;
  try {
    const r = await fetch(url);
    const j = await r.json();
    if (j.code !== 200) return null;
    cache[key] = { date: today, timings: j.data.timings, timezone: j.data.meta.timezone };
    return cache[key];
  } catch (e) {
    console.error('fetch failed', city, e.message);
    return null;
  }
}

/* ---------- API endpoints ---------- */
app.get('/api/vapid-public-key', (_, res) => res.json({ key: VAPID_PUBLIC }));

app.post('/api/subscribe', (req, res) => {
  const { subscription, city, country } = req.body || {};
  if (!subscription?.endpoint) return res.status(400).json({ error: 'bad subscription' });
  const existing = subs.find(s => s.endpoint === subscription.endpoint);
  if (existing) { existing.city = city; existing.country = country; }
  else subs.push({ ...subscription, city, country });
  save();
  console.log(`✓ Subscribed: ${city}, ${country} (${subs.length} total)`);
  res.json({ ok: true });
});

app.get('/api/status', (_, res) => res.json({
  subscribers: subs.length,
  locations: [...new Set(subs.map(s => `${s.city},${s.country}`))]
}));

app.get('/api/test-push', async (_, res) => {
  const payload = JSON.stringify({
    title: '🕌 টেস্ট নোটিফিকেশন',
    body: 'Ascend Namaz o Dowa পুশ নোটিফিকেশন কাজ করছে!',
    tag: 'test-push',
    data: { url: '/' }
  });
  for (const s of subs) {
    try { await webpush.sendNotification(s, payload); } catch (e) {}
  }
  res.json({ sent: subs.length });
});

/* ---------- Cron: every minute ---------- */
const NAMES = { Fajr: 'ফজর', Dhuhr: 'যোহর', Asr: 'আসর', Maghrib: 'মাগরিব', Isha: 'ইশা' };

cron.schedule('* * * * *', async () => {
  if (!subs.length) return;
  const now = new Date();

  const locs = {};
  subs.forEach(s => {
    if (s.city && s.country) locs[`${s.city}|${s.country}`] = { city: s.city, country: s.country };
  });

  for (const key of Object.keys(locs)) {
    const loc = locs[key];
    const t = await getTimes(loc.city, loc.country);
    if (!t) continue;

    let local;
    try {
      local = now.toLocaleTimeString('en-GB', {
        timeZone: t.timezone, hour: '2-digit', minute: '2-digit', hour12: false
      }).slice(0, 5);
    } catch { continue; }

    for (const [en, raw] of Object.entries(t.timings)) {
      if (!NAMES[en]) continue;
      const time = raw.split(' ')[0];
      if (time !== local) continue;

      const payload = JSON.stringify({
        title: `🕌 ${NAMES[en]} এর সময় হয়েছে`,
        body: `${en} — ${loc.city}, ${loc.country}`,
        tag: `prayer-${en}-${key}`,
        prayer: { bn: NAMES[en], en, start: time },
        data: { url: '/' }
      });

      for (const s of subs.filter(x => x.city === loc.city && x.country === loc.country)) {
        try {
          await webpush.sendNotification(s, payload);
          console.log(`✓ Push: ${en} → ${loc.city} @ ${local}`);
        } catch (err) {
          if (err.statusCode === 410) {
            subs = subs.filter(x => x.endpoint !== s.endpoint);
            save();
          }
        }
      }
    }
  }
});

/* ---------- Start ---------- */
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🕌 Ascend Namaz o Dowa running on port ${PORT}`);
});
