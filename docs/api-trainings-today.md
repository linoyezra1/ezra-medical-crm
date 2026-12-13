# API — הדרכות להיום

Endpoint ציבורי שממנו Wix (וכל מערכת חיצונית אחרת) שולפת את ההדרכות הפעילות של **היום** — לפי שעון ישראל (`Asia/Jerusalem`).

משמש בעיקר לרשימה נפתחת בטופס הרשמה: כל פריט כולל `trainingId` שיש לשמור בעמודה L בגיליון Wix.

---

## Endpoint

| | |
|---|---|
| **Method** | `GET` |
| **Path** | `/api/trainings/today` |
| **URL מלא** | `https://<DOMAIN>/api/trainings/today` |
| **Auth** | אין — endpoint ציבורי (CORS פתוח) |
| **Content-Type** | `application/json` |

החלף `<DOMAIN>` בכתובת הפרודקשן של ה־CRM (ערך `NEXT_PUBLIC_APP_URL` ללא סלאש בסוף).

### דוגמה

```http
GET /api/trainings/today HTTP/1.1
Host: <DOMAIN>
Accept: application/json
```

```bash
curl -sS "https://<DOMAIN>/api/trainings/today"
```

---

## מי נכלל בתשובה

הדרכה (ליד מסוג קורס) מוחזרת אם **כל** התנאים מתקיימים:

1. `activityType = course`
2. סטטוס קורס: `closed` **או** `certificates_pending` (סגרנו / נרשם ביומן, או ממתין לתעודות)
3. `scheduledStart` נופל בתוך **היום הקלנדרי בישראל** (מחצות עד מחצות לפי `Asia/Jerusalem`)

מיון: לפי `scheduledStart` עולה (מוקדם → מאוחר).

---

## תשובה מוצלחת — `200 OK`

```json
{
  "trainings": [
    {
      "trainingId": "clx…",
      "contactName": "שם המארגן / הליד",
      "city": "תל אביב",
      "isZoom": false
    },
    {
      "trainingId": "cly…",
      "contactName": "הדרכת זום — ארגון X",
      "city": "",
      "isZoom": true
    }
  ]
}
```

### שדות בכל פריט

| שדה | סוג | תיאור |
|---|---|---|
| `trainingId` | `string` | מזהה ההדרכה ב־CRM. **חובה** לשמור בטופס / בגיליון (עמודה L ב־Wix) כדי לשייך נרשמים להדרכה הנכונה |
| `contactName` | `string` | שם לתצוגה ברשימה (שם מלא של הליד) |
| `city` | `string` | עיר; מחרוזת ריקה אם אין |
| `isZoom` | `boolean` | `true` אם יש לפחות מפגש זום בהדרכה |

אם אין הדרכות להיום:

```json
{
  "trainings": []
}
```

---

## שגיאות

| סטטוס | גוף | מתי |
|---|---|---|
| `500` | `{ "error": "שגיאה בשליפת הדרכות" }` | כשל פנימי בשרת |

---

## CORS / קריאה מהדפדפן (Wix וכו׳)

ה־API מחזיר:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type`

נתמך גם `OPTIONS` (preflight) עם `204`.

---

## איך מערכת חיצונית אמורה להשתמש בזה

1. בקריאת טעינת טופס ההרשמה (או רענון תקופתי) — `GET /api/trainings/today`.
2. הצגת `trainings` ברשימה נפתחת. מומלץ תווית בסגנון:  
   `{contactName}` + עיר אם יש + סימון זום אם `isZoom`.
3. ערך שנשמר עם ההרשמה = **`trainingId`** בלבד.
4. בגיליון Wix: אותו מזהה נכתב לעמודה **L** — משם ה־CRM משייך נרשמים להדרכה בזמן סנכרון.

### דוגמת הצגה (רעיוני)

```
איציק כהן — תל אביב
הדרכת ארגון Y — זום
```

ערכים מאחורי הקלעים: `trainingId` של כל שורה.

---

## הערות חשובות

- **אין מפתח API** — כל מי שיש לו את ה־URL יכול לקרוא. חושפים רק מזהה + שם + עיר + דגל זום (לא טלפונים / משתתפים).
- **«היום»** = יום קלנדרי בישראל, לא UTC של השרת.
- ה־endpoint **לא** מחזיר הדרכות בסטטוס טיוטה / מוקדם יותר במשפך — רק כאלה שכבר «סגורות ביומן» או ממתינות לתעודות.
- לרענון בטופס Wix: מומלץ לקרוא בטעינה + אפשרות רענון ידני; אין webhook מה־CRM לרשימה הזו.
