# 📚 Ilk Kitob — Online Kitob Do'koni

Buyurtmalar sayt orqali qabul qilinadi, Telegram bot orqali adminga keladi.

---

## 🚀 O'rnatish (Setup)

### 1. Telegram Bot yaratish

1. Telegramda **@BotFather** ga yozing
2. `/newbot` buyrug'ini yuboring
3. Botga nom bering: `Ilk Kitob`
4. Username bering: `ilkkitob_bot` (o'zingiz tanlang)
5. **Token** ni nusxalab oling (masalan: `7123456789:AAHxxxxx...`)

### 2. Admin Chat ID olish

1. Telegramda **@userinfobot** ga `/start` yuboring
2. U sizning **Chat ID** ingizni beradi (masalan: `123456789`)

### 3. Loyihani o'rnatish

```bash
# Papkaga o'ting
cd ilk-kitob

# .env fayl yarating
cp .env.example .env
```

`.env` faylni oching va to'ldiring:

```env
TELEGRAM_BOT_TOKEN=7123456789:AAHxxxxxxxxxxxxx
ADMIN_CHAT_ID=123456789
PORT=3000
PAYMENT_CARD=8600 1234 5678 9012
PAYMENT_CARD_OWNER=Ismoilov Jahongir
ADMIN_SECRET=mening_maxfiy_kalitim
```

### 4. Paketlarni o'rnatish

```bash
npm install
```

### 5. Ishga tushirish

```bash
# Oddiy ishga tushirish
npm start

# Yoki rivojlantirish uchun (auto-restart bilan)
npm run dev
```

Sayt: **http://localhost:3000**

---

## 📋 Loyiha tuzilmasi

```
ilk-kitob/
├── server.js          ← Express server + Telegram bot
├── package.json
├── .env               ← Maxfiy ma'lumotlar (git ga qo'shmang!)
├── .env.example       ← Namuna
├── database.json      ← Ma'lumotlar (avtomatik yaratiladi)
├── uploads/           ← To'lov skrinshotlari
└── public/
    └── index.html     ← Sayt frontend
```

---

## 🤖 Telegram Bot imkoniyatlari

### Foydalanuvchilar uchun:
- `/start` — Botni ishga tushirish
- Istalgan xabar → Adminga yo'naltiriladi
- Buyurtma bo'yicha savol yozsa → Admin javob beradi

### Admin uchun:
- Yangi buyurtma → Avtomatik xabar + to'lov skrinshoti
- `/stats` — Statistika (jami buyurtmalar, daromad)
- `/reply [chatId] [xabar]` — Foydalanuvchiga javob berish
- Masalan: `/reply 123456789 Buyurtmangiz jo'natildi!`

---

## 🌐 Sayt imkoniyatlari

| Imkoniyat | Tavsif |
|-----------|--------|
| 📚 Kitoblar katalogi | Kategoriya, qidiruv, saralash |
| 🔍 Qidiruv | Kitob nomi yoki muallif bo'yicha |
| 🛒 Savatcha | LocalStorage'da saqlanadi |
| 📦 Buyurtma | To'liq forma + viloyat/shahar/tuman |
| 💳 To'lov | Karta skrinshoti yuklab yuborish |
| ⭐ Sharhlar | Kitob reytingi + izohlar |
| 💬 Support | Telegram bot orqali |
| 📱 Mobil | Responsive dizayn |

---

## 📍 O'zbekiston viloyatlari

Barcha 14 viloyat va ularga tegishli shahar/tumanlar ro'yxati to'liq kiritilgan.

---

## 🔒 Xavfsizlik

- Admin panel `/api/admin/orders?secret=ADMIN_SECRET` orqali himoyalangan
- Fayllar faqat rasm formatida qabul qilinadi
- Hajm cheklovi: 10MB
- `.env` faylni hech qachon git ga qo'shmang!

---

## 🛠️ Kitoblarni o'zgartirish

`server.js` ichida `getSampleBooks()` funksiyasini tahrir qiling yoki `database.json` ni bevosita yangilang.

---

## 📞 Qo'llab-quvvatlash

Muammo bo'lsa: t.me/ilkkitobbot
