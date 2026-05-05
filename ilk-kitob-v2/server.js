require('dotenv').config();
const express = require('express');
const TelegramBot = require('node-telegram-bot-api');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'ilkkitob_secret';
const SITE_URL = process.env.SITE_URL || `http://localhost:${PORT}`;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const uploadsDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

// Multer - rasmlar uchun
const imgStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `img_${Date.now()}_${Math.random().toString(36).slice(2)}${ext}`);
  }
});
const imgUpload = multer({
  storage: imgStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (['image/jpeg','image/jpg','image/png','image/webp'].includes(file.mimetype)) cb(null, true);
    else cb(new Error('Faqat rasm!'));
  }
});

// Payment screenshot storage
const payStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => cb(null, `pay_${Date.now()}${path.extname(file.originalname)}`)
});
const payUpload = multer({ storage: payStorage, limits: { fileSize: 10 * 1024 * 1024 } });

// ── DATABASE ─────────────────────────────────────────────────────────
const DB_FILE = path.join(__dirname, 'db.json');

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    const init = {
      users: [], orders: [], reviews: [], books: defaultBooks(),
      settings: defaultSettings(), topBooks: []
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(init, null, 2));
    return init;
  }
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch(e) { return { users:[], orders:[], reviews:[], books:defaultBooks(), settings:defaultSettings(), topBooks:[] }; }
}

function writeDB(d) { fs.writeFileSync(DB_FILE, JSON.stringify(d, null, 2)); }

function defaultSettings() {
  return {
    paymentCard: process.env.PAYMENT_CARD || '8600 0000 0000 0000',
    paymentOwner: process.env.PAYMENT_CARD_OWNER || 'Karta egasi',
    loyaltyThreshold: 10,
    siteName: 'Ilk Kitob',
    telegramBot: '@ilkkitobbot'
  };
}

function defaultBooks() {
  return [
    { id:'1', title:"O'tkan kunlar", author:'Abdulla Qodiriy', price:45000, category:'Badiiy', description:"O'zbek adabiyotining eng mashhur romani.", stock:15, rating:4.9, reviewCount:128, color:'#7B2D8B', image:'', isTop:true, topOrder:1 },
    { id:'2', title:'Mehrobdan chayon', author:'Abdulla Qodiriy', price:42000, category:'Badiiy', description:'Qodiriyning ikkinchi mashhur romani.', stock:8, rating:4.8, reviewCount:95, color:'#1A6B5A', image:'', isTop:true, topOrder:2 },
    { id:'3', title:'Atomik Odatlar', author:'James Clear', price:85000, category:"O'z-o'zini rivojlantirish", description:'Yaxshi odatlarni shakllantirish haqida.', stock:20, rating:4.9, reviewCount:312, color:'#C0392B', image:'', isTop:true, topOrder:3 },
    { id:'4', title:"Boy dad, Kambag'al dad", author:'Robert Kiyosaki', price:78000, category:'Biznes', description:'Moliyaviy savodxonlik haqida.', stock:18, rating:4.8, reviewCount:245, color:'#D4A017', image:'', isTop:true, topOrder:4 },
    { id:'5', title:'1984', author:'George Orwell', price:62000, category:'Badiiy', description:'Totalitar jamiyat haqida klassik.', stock:10, rating:4.9, reviewCount:189, color:'#2C3E50', image:'', isTop:true, topOrder:5 },
    { id:'6', title:'Sariq devni minib', author:"Xurshid Do'stmuhammad", price:55000, category:'Badiiy', description:"Zamonaviy o'zbek prozasi.", stock:12, rating:4.7, reviewCount:67, color:'#8B4513', image:'', isTop:false, topOrder:0 },
    { id:'7', title:'Python dasturlash', author:'Eric Matthes', price:95000, category:'Texnologiya', description:"Pythonni noldan o'rganish.", stock:7, rating:4.8, reviewCount:156, color:'#1565C0', image:'', isTop:false, topOrder:0 },
    { id:'8', title:'Bolalar psixologiyasi', author:'Aziza Umurova', price:68000, category:'Psixologiya', description:"Ota-onalar uchun qo'llanma.", stock:14, rating:4.6, reviewCount:78, color:'#2E7D32', image:'', isTop:false, topOrder:0 },
    { id:'9', title:"Nutq san'ati", author:'Dale Carnegie', price:72000, category:"O'z-o'zini rivojlantirish", description:"Odamlar bilan muloqot qilish san'ati.", stock:16, rating:4.7, reviewCount:203, color:'#AD1457', image:'', isTop:false, topOrder:0 },
    { id:'10', title:'Alchemist', author:'Paulo Coelho', price:58000, category:'Badiiy', description:'Orzu va qismat haqida falsafiy roman.', stock:22, rating:4.8, reviewCount:421, color:'#E65100', image:'', isTop:false, topOrder:0 },
  ];
}

// ── Loyalty helpers ───────────────────────────────────────────────────
function getUserLoyalty(db, userId) {
  const threshold = db.settings?.loyaltyThreshold || 10;
  const userOrders = db.orders.filter(o => o.userId === userId && o.status === 'completed');
  const totalBooks = userOrders.reduce((s, o) => s + o.items.reduce((ss, i) => ss + i.quantity, 0), 0);
  const freeBooks = Math.floor(totalBooks / threshold);
  const usedFree = db.orders.filter(o => o.userId === userId && o.isFreeBook).length;
  return {
    totalBooks,
    freeBooks,
    usedFree,
    available: Math.max(0, freeBooks - usedFree),
    progress: totalBooks % threshold,
    threshold
  };
}

// ── Leaderboard ────────────────────────────────────────────────────────
function getLeaderboard(db) {
  const map = {};
  db.orders.filter(o => o.status === 'completed').forEach(o => {
    const key = o.userId || o.customerName;
    if (!map[key]) map[key] = { name: o.customerName, phone: o.phone, books: 0, spent: 0 };
    map[key].books += o.items.reduce((s, i) => s + i.quantity, 0);
    map[key].spent += o.totalPrice;
  });
  return Object.values(map).sort((a, b) => b.books - a.books).slice(0, 20);
}

// ── TELEGRAM BOT ──────────────────────────────────────────────────────
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;
let bot = null;

if (BOT_TOKEN && BOT_TOKEN !== 'your_bot_token_here') {
  try {
    bot = new TelegramBot(BOT_TOKEN, { polling: true });
    console.log('✅ @ilkkitobbot ishga tushdi');

    const keyboard = {
      reply_markup: {
        keyboard: [
          [{ text: '📚 Kitoblar', web_app: { url: SITE_URL } }],
          [{ text: '📦 Buyurtmalarim' }, { text: '⭐ Reyting' }],
          [{ text: '🎁 Bonuslar' }, { text: '💬 Yordam' }]
        ],
        resize_keyboard: true
      }
    };

    bot.on('message', async (msg) => {
      const chatId = msg.chat.id;
      const text = msg.text || '';
      const name = msg.from.first_name || 'Foydalanuvchi';
      const uname = msg.from.username ? `@${msg.from.username}` : '—';

      if (text === '/start') {
        const db = readDB();
        // Foydalanuvchini telefon ID bilan topish
        const userByTg = db.users.find(u => u.telegramId === chatId.toString());
        
        let welcomeExtra = '';
        if (userByTg) {
          const loyalty = getUserLoyalty(db, userByTg.id);
          welcomeExtra = `\n\n🎁 Sizning bonuslaringiz: ${loyalty.totalBooks} kitob sotib oldingiz\n` +
            `📊 Keyingi tekin kitobgacha: ${loyalty.threshold - loyalty.progress} ta`;
        }

        await bot.sendMessage(chatId,
          `📚 *Ilk Kitob — Xush Kelibsiz!*\n\nSalom, ${name}! 👋${welcomeExtra}\n\n` +
          `📱 Mini App orqali kitoblarni ko'ring va buyurtma bering!\n` +
          `🌐 ${SITE_URL}`,
          { parse_mode: 'Markdown', ...keyboard }
        );

        // TG ID ni saqlash
        if (userByTg) {
          userByTg.telegramId = chatId.toString();
          writeDB(db);
        }
        return;
      }

      if (text === '📦 Buyurtmalarim') {
        const db = readDB();
        const user = db.users.find(u => u.telegramId === chatId.toString());
        if (!user) {
          return bot.sendMessage(chatId,
            `📱 Avval saytga kiring va profilni Telegram bilan bog'lang:\n${SITE_URL}`,
            keyboard
          );
        }
        const orders = db.orders.filter(o => o.userId === user.id).slice(0, 5);
        if (!orders.length) return bot.sendMessage(chatId, "📦 Hali buyurtma yo'q.", keyboard);
        const list = orders.map(o =>
          `🆔 \`${o.id}\` — ${statusEmoji(o.status)} ${statusTxt(o.status)}\n` +
          `   💰 ${o.totalPrice.toLocaleString()} so'm · 📅 ${new Date(o.createdAt).toLocaleDateString('uz-UZ')}`
        ).join('\n\n');
        return bot.sendMessage(chatId, `📦 *So'nggi buyurtmalaringiz:*\n\n${list}`, { parse_mode: 'Markdown', ...keyboard });
      }

      if (text === '⭐ Reyting') {
        const db = readDB();
        const lb = getLeaderboard(db);
        const medals = ['🥇','🥈','🥉'];
        const list = lb.slice(0, 10).map((u, i) =>
          `${medals[i] || `${i+1}.`} *${u.name}* — ${u.books} kitob`
        ).join('\n');
        return bot.sendMessage(chatId,
          `🏆 *Top o'quvchilar reytingi:*\n\n${list || "Hali ma'lumot yo'q"}`,
          { parse_mode: 'Markdown', ...keyboard }
        );
      }

      if (text === '🎁 Bonuslar') {
        const db = readDB();
        const user = db.users.find(u => u.telegramId === chatId.toString());
        if (!user) return bot.sendMessage(chatId, `📱 Avval saytdan ro'yxatdan o'ting: ${SITE_URL}`, keyboard);
        const l = getUserLoyalty(db, user.id);
        return bot.sendMessage(chatId,
          `🎁 *Sizning bonuslaringiz:*\n\n` +
          `📚 Jami sotib olingan: *${l.totalBooks}* ta kitob\n` +
          `🆓 Tekin kitob huquqi: *${l.available}* ta\n` +
          `📊 Keyingi tekin kitobgacha: *${l.threshold - l.progress}* ta\n\n` +
          `${progressBar(l.progress, l.threshold)} ${l.progress}/${l.threshold}`,
          { parse_mode: 'Markdown', ...keyboard }
        );
      }

      if (text === '💬 Yordam') {
        return bot.sendMessage(chatId,
          `💬 *Yordam xizmati*\n\nSavolingizni yozing, operatorimiz tez orada javob beradi!\n\n⏱ Ish vaqti: 9:00 - 22:00`,
          { parse_mode: 'Markdown', ...keyboard }
        );
      }

      // Admin komandalar
      if (chatId.toString() === ADMIN_CHAT_ID?.toString()) {
        if (text === '/stats') {
          const db = readDB();
          const o = db.orders;
          return bot.sendMessage(chatId,
            `📊 *Statistika*\n\n📦 Jami: ${o.length}\n⏳ Kutmoqda: ${o.filter(x=>x.status==='pending').length}\n✅ Bajarilgan: ${o.filter(x=>x.status==='completed').length}\n💰 Daromad: ${o.filter(x=>x.status==='completed').reduce((s,x)=>s+x.totalPrice,0).toLocaleString()} so'm\n👤 Foydalanuvchilar: ${db.users.length}`,
            { parse_mode: 'Markdown' }
          );
        }
        if (text.startsWith('/reply ')) {
          const p = text.split(' '); const tid = p[1]; const msg2 = p.slice(2).join(' ');
          try { await bot.sendMessage(tid, `📨 *Ilk Kitob:*\n\n${msg2}`, { parse_mode: 'Markdown' }); bot.sendMessage(chatId, '✅ Yuborildi!'); }
          catch(e) { bot.sendMessage(chatId, '❌ ' + e.message); }
          return;
        }
        return;
      }

      // Oddiy xabar → adminga
      if (ADMIN_CHAT_ID) {
        bot.sendMessage(ADMIN_CHAT_ID,
          `📩 *Xabar*\n👤 ${name} (${uname})\n🆔 \`${chatId}\`\n\n💬 ${text}\n\n📱 /reply ${chatId} [javob]`,
          { parse_mode: 'Markdown' }
        );
        bot.sendMessage(chatId, '✅ Xabaringiz qabul qilindi! Tez orada javob beramiz 🕐', keyboard);
      }
    });

  } catch(e) { console.error('Bot xatosi:', e.message); }
} else {
  console.warn('⚠️  TELEGRAM_BOT_TOKEN sozlanmagan');
}

async function notifyAdmin(text, photoPath = null) {
  if (!bot || !ADMIN_CHAT_ID) return;
  try {
    if (photoPath && fs.existsSync(photoPath)) {
      await bot.sendPhoto(ADMIN_CHAT_ID, fs.createReadStream(photoPath), { caption: text, parse_mode: 'Markdown' });
    } else {
      await bot.sendMessage(ADMIN_CHAT_ID, text, { parse_mode: 'Markdown' });
    }
  } catch(e) { console.error('TG xato:', e.message); }
}

function statusEmoji(s) { return {pending:'⏳',processing:'🔄',shipped:'🚚',completed:'✅',cancelled:'❌'}[s]||'❓'; }
function statusTxt(s) { return {pending:'Kutilmoqda',processing:'Tayyorlanmoqda',shipped:"Yo'lda",completed:'Yetkazildi',cancelled:'Bekor'}[s]||s; }
function progressBar(val, max) {
  const p = Math.floor((val / max) * 10);
  return '▓'.repeat(p) + '░'.repeat(10 - p);
}

// ── AUTH ──────────────────────────────────────────────────────────────
function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ success: false, message: 'Token kerak' });
  try { req.user = jwt.verify(token, JWT_SECRET); next(); }
  catch { res.status(401).json({ success: false, message: "Token noto'g'ri" }); }
}

function adminAuth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ success: false });
  try {
    const d = jwt.verify(token, JWT_SECRET);
    if (d.role !== 'admin') return res.status(403).json({ success: false });
    next();
  } catch { res.status(401).json({ success: false }); }
}

// ── AUTH ROUTES ────────────────────────────────────────────────────────
app.post('/api/auth/register', async (req, res) => {
  const { name, phone, password } = req.body;
  if (!name || !phone || !password) return res.status(400).json({ success: false, message: 'Barcha maydonlar kerak' });
  if (password.length < 6) return res.status(400).json({ success: false, message: 'Parol kamida 6 ta belgi' });
  const db = readDB();
  if (db.users.find(u => u.phone === phone)) return res.status(400).json({ success: false, message: "Bu raqam ro'yxatdan o'tgan" });
  const hashed = await bcrypt.hash(password, 10);
  const user = { id: uuidv4(), name, phone, password: hashed, telegramId: '', createdAt: new Date().toISOString() };
  db.users.push(user);
  writeDB(db);
  const token = jwt.sign({ id: user.id, name, phone }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ success: true, token, user: { id: user.id, name, phone } });
});

app.post('/api/auth/login', async (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) return res.status(400).json({ success: false, message: 'Kiriting' });
  const db = readDB();
  const user = db.users.find(u => u.phone === phone);
  if (!user) return res.status(400).json({ success: false, message: 'Foydalanuvchi topilmadi' });
  const ok = await bcrypt.compare(password, user.password);
  if (!ok) return res.status(400).json({ success: false, message: "Parol noto'g'ri" });
  const token = jwt.sign({ id: user.id, name: user.name, phone: user.phone }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ success: true, token, user: { id: user.id, name: user.name, phone: user.phone } });
});

// Telegram ID bog'lash
app.post('/api/auth/link-telegram', authMiddleware, (req, res) => {
  const { telegramId } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ success: false });
  user.telegramId = telegramId;
  writeDB(db);
  res.json({ success: true });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const db = readDB();
  const user = db.users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ success: false });
  const loyalty = getUserLoyalty(db, user.id);
  res.json({ success: true, user: { id: user.id, name: user.name, phone: user.phone, telegramId: user.telegramId }, loyalty });
});

// ── BOOKS ──────────────────────────────────────────────────────────────
app.get('/api/books', (req, res) => {
  const db = readDB();
  let books = [...db.books];
  const { category, search, sort, top } = req.query;
  if (top === '1') books = books.filter(b => b.isTop).sort((a, b) => (a.topOrder||99) - (b.topOrder||99));
  if (category && category !== 'all') books = books.filter(b => b.category === category);
  if (search) { const q = search.toLowerCase(); books = books.filter(b => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)); }
  if (sort === 'price_asc') books.sort((a, b) => a.price - b.price);
  if (sort === 'price_desc') books.sort((a, b) => b.price - a.price);
  if (sort === 'rating') books.sort((a, b) => b.rating - a.rating);
  res.json({ success: true, books });
});

app.get('/api/books/:id', (req, res) => {
  const db = readDB();
  const book = db.books.find(b => b.id === req.params.id);
  if (!book) return res.status(404).json({ success: false });
  const reviews = db.reviews.filter(r => r.bookId === req.params.id);
  res.json({ success: true, book: { ...book, reviewsList: reviews } });
});

// ── ORDERS ─────────────────────────────────────────────────────────────
app.post('/api/orders', payUpload.single('paymentScreenshot'), async (req, res) => {
  try {
    const { customerName, phone, region, city, address, items, totalPrice, userId } = req.body;
    if (!customerName || !phone || !region || !address || !items) {
      return res.status(400).json({ success: false, message: "Barcha maydonlarni to'ldiring" });
    }
    if (!req.file) return res.status(400).json({ success: false, message: "To'lov skrinshoti kerak" });

    const db = readDB();
    const orderId = uuidv4().slice(0, 8).toUpperCase();
    const parsedItems = JSON.parse(items);

    const order = {
      id: orderId, userId: userId || null, customerName, phone,
      region, city: city || '', address,
      items: parsedItems, totalPrice: parseFloat(totalPrice),
      paymentScreenshot: req.file.filename,
      status: 'pending', createdAt: new Date().toISOString()
    };
    db.orders.push(order);
    writeDB(db);

    // Telegram xabar
    const list = parsedItems.map(i => `   📖 ${i.title} ×${i.quantity} = ${(i.price*i.quantity).toLocaleString()} so'm`).join('\n');
    await notifyAdmin(
      `🛍️ *YANGI BUYURTMA!*\n━━━━━━━━━━━━━━━\n🆔 №: \`${orderId}\`\n👤 ${customerName}\n📞 ${phone}\n📍 ${region}, ${city||''}\n${address}\n\n📚 Tarkib:\n${list}\n\n💰 *Jami: ${parseFloat(totalPrice).toLocaleString()} so'm*\n📸 Skrinshot ↓`,
      path.join(uploadsDir, req.file.filename)
    );

    // Notifikatsiya foydalanuvchiga
    if (userId) {
      const user = db.users.find(u => u.id === userId);
      if (user?.telegramId && bot) {
        try {
          bot.sendMessage(user.telegramId,
            `✅ *Buyurtmangiz qabul qilindi!*\n\n🆔 №: \`${orderId}\`\n💰 ${parseFloat(totalPrice).toLocaleString()} so'm\n\n📦 Holat: ⏳ Kutilmoqda`,
            { parse_mode: 'Markdown' }
          );
        } catch(e) {}
      }
    }

    res.json({ success: true, orderId });
  } catch(e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.get('/api/orders/my', authMiddleware, (req, res) => {
  const db = readDB();
  const orders = db.orders
    .filter(o => o.userId === req.user.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(({ paymentScreenshot, ...o }) => o);
  const loyalty = getUserLoyalty(db, req.user.id);
  res.json({ success: true, orders, loyalty });
});

app.get('/api/orders/:id', (req, res) => {
  const db = readDB();
  const order = db.orders.find(o => o.id === req.params.id.toUpperCase());
  if (!order) return res.status(404).json({ success: false });
  const { paymentScreenshot, ...safe } = order;
  res.json({ success: true, order: safe });
});

// ── REVIEWS ─────────────────────────────────────────────────────────────
app.post('/api/reviews', (req, res) => {
  const { bookId, customerName, rating, comment } = req.body;
  if (!bookId || !customerName || !rating || !comment) return res.status(400).json({ success: false });
  const db = readDB();
  const rev = { id: uuidv4().slice(0,8), bookId, customerName, rating: parseInt(rating), comment, createdAt: new Date().toISOString() };
  db.reviews.push(rev);
  const bookRevs = db.reviews.filter(r => r.bookId === bookId);
  const book = db.books.find(b => b.id === bookId);
  if (book) { book.rating = Math.round(bookRevs.reduce((s,r)=>s+r.rating,0)/bookRevs.length*10)/10; book.reviewCount = bookRevs.length; }
  writeDB(db);
  res.json({ success: true });
});

app.get('/api/reviews/:bookId', (req, res) => {
  const db = readDB();
  res.json({ success: true, reviews: db.reviews.filter(r => r.bookId === req.params.bookId).sort((a,b) => new Date(b.createdAt)-new Date(a.createdAt)) });
});

// ── LEADERBOARD ─────────────────────────────────────────────────────────
app.get('/api/leaderboard', (req, res) => {
  const db = readDB();
  res.json({ success: true, leaderboard: getLeaderboard(db) });
});

// ── SETTINGS (public) ────────────────────────────────────────────────────
app.get('/api/settings', (req, res) => {
  const db = readDB();
  const s = db.settings || defaultSettings();
  res.json({ success: true, settings: { paymentCard: s.paymentCard, paymentOwner: s.paymentOwner, siteName: s.siteName, telegramBot: s.telegramBot } });
});

// ── ADMIN ─────────────────────────────────────────────────────────────
app.post('/api/admin/login', (req, res) => {
  const secret = process.env.ADMIN_SECRET || 'admin2024';
  if (req.body.password !== secret) return res.status(403).json({ success: false, message: "Noto'g'ri parol" });
  const token = jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ success: true, token });
});

app.get('/api/admin/stats', adminAuth, (req, res) => {
  const db = readDB();
  const o = db.orders;
  res.json({ success: true, stats: {
    total: o.length,
    pending: o.filter(x=>x.status==='pending').length,
    processing: o.filter(x=>x.status==='processing').length,
    shipped: o.filter(x=>x.status==='shipped').length,
    completed: o.filter(x=>x.status==='completed').length,
    cancelled: o.filter(x=>x.status==='cancelled').length,
    revenue: o.filter(x=>x.status==='completed').reduce((s,x)=>s+x.totalPrice,0),
    users: db.users.length, books: db.books.length
  }});
});

app.get('/api/admin/orders', adminAuth, (req, res) => {
  const db = readDB();
  res.json({ success: true, orders: db.orders.sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)) });
});

app.patch('/api/admin/orders/:id', adminAuth, async (req, res) => {
  const db = readDB();
  const order = db.orders.find(o => o.id === req.params.id);
  if (!order) return res.status(404).json({ success: false });
  order.status = req.body.status;
  writeDB(db);

  // Foydalanuvchiga xabar
  if (order.userId) {
    const user = db.users.find(u => u.id === order.userId);
    if (user?.telegramId && bot) {
      try {
        bot.sendMessage(user.telegramId,
          `📦 *Buyurtma №${order.id} yangilandi!*\n\n${statusEmoji(order.status)} Holat: *${statusTxt(order.status)}*`,
          { parse_mode: 'Markdown' }
        );
      } catch(e) {}
    }
  }
  res.json({ success: true });
});

// Admin books
app.get('/api/admin/books', adminAuth, (req, res) => {
  const db = readDB();
  res.json({ success: true, books: db.books });
});

app.post('/api/admin/books', adminAuth, imgUpload.single('image'), (req, res) => {
  const db = readDB();
  const data = req.body;
  const book = {
    id: uuidv4().slice(0, 8),
    title: data.title, author: data.author,
    price: parseInt(data.price), category: data.category,
    description: data.description || '',
    stock: parseInt(data.stock) || 10,
    color: data.color || '#6C8EFF',
    image: req.file ? '/uploads/' + req.file.filename : '',
    rating: 0, reviewCount: 0,
    isTop: data.isTop === 'true',
    topOrder: parseInt(data.topOrder) || 0
  };
  db.books.push(book);
  writeDB(db);
  res.json({ success: true, book });
});

app.put('/api/admin/books/:id', adminAuth, imgUpload.single('image'), (req, res) => {
  const db = readDB();
  const i = db.books.findIndex(b => b.id === req.params.id);
  if (i === -1) return res.status(404).json({ success: false });
  const data = req.body;
  db.books[i] = {
    ...db.books[i],
    title: data.title || db.books[i].title,
    author: data.author || db.books[i].author,
    price: data.price ? parseInt(data.price) : db.books[i].price,
    category: data.category || db.books[i].category,
    description: data.description !== undefined ? data.description : db.books[i].description,
    stock: data.stock ? parseInt(data.stock) : db.books[i].stock,
    color: data.color || db.books[i].color,
    isTop: data.isTop !== undefined ? data.isTop === 'true' : db.books[i].isTop,
    topOrder: data.topOrder !== undefined ? parseInt(data.topOrder) : db.books[i].topOrder,
    image: req.file ? '/uploads/' + req.file.filename : db.books[i].image
  };
  writeDB(db);
  res.json({ success: true });
});

app.delete('/api/admin/books/:id', adminAuth, (req, res) => {
  const db = readDB();
  db.books = db.books.filter(b => b.id !== req.params.id);
  writeDB(db);
  res.json({ success: true });
});

// Admin settings
app.get('/api/admin/settings', adminAuth, (req, res) => {
  const db = readDB();
  res.json({ success: true, settings: db.settings || defaultSettings() });
});

app.put('/api/admin/settings', adminAuth, (req, res) => {
  const db = readDB();
  db.settings = { ...(db.settings || defaultSettings()), ...req.body };
  writeDB(db);
  res.json({ success: true });
});

// Admin users
app.get('/api/admin/users', adminAuth, (req, res) => {
  const db = readDB();
  const users = db.users.map(u => {
    const l = getUserLoyalty(db, u.id);
    return { id: u.id, name: u.name, phone: u.phone, telegramId: u.telegramId, createdAt: u.createdAt, loyalty: l };
  });
  res.json({ success: true, users });
});

// Admin leaderboard
app.get('/api/admin/leaderboard', adminAuth, (req, res) => {
  const db = readDB();
  res.json({ success: true, leaderboard: getLeaderboard(db) });
});

app.listen(PORT, () => {
  console.log(`\n🚀 Ilk Kitob v3 ishga tushdi!`);
  console.log(`📡 http://localhost:${PORT}`);
  console.log(`🤖 Bot: @ilkkitobbot\n`);
});