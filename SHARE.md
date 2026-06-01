# שיתוף SummAI עם מישהו אחר

## דרך 1 — מהיר (5 דקות, HTTPS, מרחוק)

מושלם לשלוח ל**משתמש אחד** לניסיון.

### שלב א — הפעל את האפליקציה
לחיצה כפולה על **`SummAI.bat`**  
(השאר את החלון פתוח)

### שלב ב — צור קישור לשיתוף
לחיצה כפולה על **`שתף-SummAI.bat`**

או:
```bash
npm run summai:share
```

**פעם ראשונה:** התקן Cloudflare Tunnel:
```powershell
winget install Cloudflare.cloudflared
```
סגור ופתח טרמינל מחדש.

### שלב ג — שלח את הקישור
יופיע משהו כמו:
```
https://something-random.trycloudflare.com
```

שלח ב-WhatsApp / מייל → המשתמש פותח בטלפון → **הוסף למסך הבית**.

> **חשוב:** הקישור זמני. כשסוגרים את `שתף-SummAI` — הקישור מת.  
> **מיקרופון בטלפון** דורש HTTPS — לכן משתמשים במנהרה, לא ב-IP רגיל.

---

## דרך 2 — אותה Wi‑Fi (בלי התקנות)

1. `npm run summai`
2. שלח מהטרמinal: `http://192.168.x.x:3001`
3. עובד רק **באותה רשת**

---

## דרך 3 — שרת קבוע (צוות / לקוחות)

### Docker (VPS)
```bash
# על השרת
git clone <repo>
cp .env.example .env   # מלא מפתחות
docker compose up -d
```

הגדר `SUMAI_PUBLIC_URL=https://your-domain.com`  
+ reverse proxy (nginx) עם SSL.

---

## מה המשתמש צריך לעשות?

| שלב | פעולה |
|-----|--------|
| 1 | לפתוח את הקישור ששלחת |
| 2 | לאשר מיקרופון (בהקלטה) |
| 3 | (אופציונלי) הוסף למסך הבית |

**אין** מפתחות API, **אין** התקנות — הכל דרך השרת שלך.

---

## Google Calendar (אופציונלי)

אם משתמשים ביומן, עדכן ב-Google Cloud Console:
- **Authorized redirect URI:** `https://YOUR-URL/api/auth/google/callback`
- ב-`.env`: `SUMAI_PUBLIC_URL` + `GOOGLE_REDIRECT_URI`

---

## אבטחה לפני שיתוף רחב

- מנהרת trycloudflare = **ציבורית** (מי שיש לו קישור)
- לפרודקשן: VPS + דומיין + סיסמת גישה (נוסיף בשלב הבא אם תרצה)
- `BOT_ENCRYPTION_KEY` מומלץ ב-`.env`
