# Ali Ibrahem — portfolio

موقع البورتفوليو الشخصي: أسود وذهبي، موبايل أول، من غير أي مكتبات.

- **اللينك:** https://ali-ibrahim.pages.dev
- الموقع بيتنشر أوتوماتيك على Cloudflare Pages مع كل commit على `main`.

## تغيير صورة البروفايل أو البانر (من الموبايل)

1. افتح الريبو → **Add file** → **Upload files**.
2. ارفع الصورة باسم **`avatar.jpg`** (صورة البروفايل) أو **`cover.jpg`** (البانر) جوه فولدر **`assets/img`**.
   - في صفحة الرفع اكتب المسار كامل: `assets/img/avatar.jpg` في خانة اسم الملف.
3. تحت الصفحة اضغط **Commit changes**.
4. استنى دقيقة، وحدّث الموقع.

لو رفعت صورة بصيغة تانية (png مثلاً)، غيّر الاسم في `assets/data/settings.json`.

## تغيير الاسم أو الحروف

`assets/data/settings.json`:

```json
{
  "profile": {
    "name": "Ali Ibrahem",
    "initials": "AI",
    "avatar": "assets/img/avatar.jpg",
    "cover": "assets/img/cover.jpg"
  }
}
```

## إضافة عمل جديد

`assets/data/work.json` — سطر واحد لكل فيديو أو صورة:

- فيديو: `id` (ID اليوتيوب) + `poster` (صورة الغلاف) + `title` + `ar`.
- صورة: `src` + `caption`.
