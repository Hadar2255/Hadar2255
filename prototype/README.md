# SummAI — אפליקציית פגישות

## מפתחות — רק מנהל השרת (לא משתמשי טלפון)

AssemblyAI **קבוע** כספק תמלול. מגדירים **פעם אחת** בשרת:

```env
ASSEMBLYAI_API_KEY=...
GROQ_API_KEY=...
```

או העתק `config/platform.secrets.example` → `config/platform.secrets`.

**משתמשים בטלפון:** פותחים את האפליקציה — בלי מפתחות, בלי הגדרות.

## התקנה על הטלפון (PWA)

1. הרץ `npm run app` מהמחשב.
2. ודא שהטלפון באותה רשת Wi‑Fi.
3. בטרמינל Vite יופיע כתובת כמו `http://192.168.x.x:5173` — פתח אותה בדפדפן בטלפון.
4. **iPhone (Safari):** שתף → «הוסף למסך הבית».  
   **Android (Chrome):** תפריט → «התקן אפליקציה» / Add to Home Screen.

## זיהוי דוברים + אנגלית

| תכונה | דרישה |
|--------|--------|
| עברית + אנגלית | בחר שפה במסך הראשי (אוטומטי מומלץ) |
| מי אמר מה / כמה דוברים | `ASSEMBLYAI_API_KEY` ב-`.env` |
| תמלול בסיסי בלי דוברים | `GROQ_API_KEY` בלבד |

## הפעלה מהירה (מהשורש של הפרויקט)

1. העתק `.env.example` ל-`.env` והוסף `GROQ_API_KEY` (חינמי).
2. לחץ פעמיים על `הפעל-SummAI.bat` **או** הרץ:

```bash
npm install
npm install --prefix prototype
npm run app
```

3. פתח http://localhost:5173

## מה עובד באמת

- הקלטה / העלאת שמע מהטלפון
- תמלול AssemblyAI (קבוע) + זיהוי דוברים + תמלול מלא
- סיכום AI (Groq/Gemini על השרת)
- שמירה מקומית ב-SQLite
- Google Calendar (אופצionale)

## ייצור

```bash
npm run app:build
npm run app:server
```

השרת יגיש את `prototype/dist` ב-http://localhost:3001
