# SummAI — עוזר פגישות AI

אפליקציה מלאה: הקלטה, תמלול (AssemblyAI), זיהוי דוברים, סיכום דו-לשוני, משימות, Google Calendar.

## הפעלה (מחשב + טלפון)

### Windows — לחיצה כפולה
`SummAI.bat`

### או מהטרמינל
```bash
npm run summai
```

פותח **אפליקציה + שרת** בכתובת אחת: `http://localhost:3001`

בטלפון (אותה Wi‑Fi): השתמש בכתובת שמודפסת בטרמינל, למשל `http://192.168.1.10:3001`  
→ **הוסף למסך הבית** = אפליקציה על הטלפון.

### פיתוח (רענון מהיר)
```bash
npm run summai:dev
```

## מפתחות — רק מנהל השרת (פעם אחת)

בקובץ `.env` בשורש הפרויקט:

```env
ASSEMBLYAI_API_KEY=...
GROQ_API_KEY=...
```

משתמשי הטלפון **לא** מגדירים מפתחות.

## מה כלול

| תכונה | |
|--------|--|
| הקלטה מהטלפון | מיקרופון בדפדפן |
| תמלול מלא | מילה במילה |
| זיהוי דוברים | AssemblyAI |
| עברית + אנגלית | אוטומטי |
| סיכום ↔ תמלול | מתג במסך ניתוח |
| PWA | התקנה על מסך הבית |

## אנדרoid (אופציונלי)

```bash
npm run app:build
cd prototype && npx cap add android && npx cap sync
npx cap open android
```

נדרש [Android Studio](https://developer.android.com/studio).
