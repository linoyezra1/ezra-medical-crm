/**
 * Google Apps Script — שליחת מייל חופשי למשתתפים מה-CRM (action=sendBulkEmail).
 *
 * התקנה:
 * 1. Project Settings → Script Properties → הוסיפו BULK_EMAIL_SECRET
 *    (מחרוזת ארוכה ואקראית).
 * 2. חברו את הפונקציה באחת משתי הדרכים:
 *    א. פרויקט נפרד (מומלץ): הוסיפו
 *         function doPost(e) {
 *           return handleBulkEmail_(JSON.parse(e.postData.contents));
 *         }
 *    ב. בפרויקט קיים: הוסיפו קובץ זה, ובתחילת doPost, מיד אחרי פענוח data:
 *         if (data.action === "sendBulkEmail") return handleBulkEmail_(data);
 * 3. הריצו פעם אחת את authorizeBulkEmail ואשרו הרשאות.
 * 4. Deploy → Web app (Execute as: Me, Who has access: Anyone).
 *    בפרויקט קיים: Manage deployments → Edit → Version: New.
 * 5. ב-Railway הגדירו:
 *      BULK_EMAIL_APPS_SCRIPT_URL    = כתובת ה-Web app
 *      BULK_EMAIL_APPS_SCRIPT_SECRET = אותו ערך כמו BULK_EMAIL_SECRET
 *    אופציונלי:
 *      BULK_EMAIL_REPLY_TO = כתובת מענה (ברירת מחדל office@ezra-medical.com)
 *      BULK_EMAIL_FROM     = כתובת שולח, רק אם הוגדרה כ-alias ב-Gmail
 *      BULK_EMAIL_PIN      = קוד אישור נפרד (ברירת מחדל: קוד הנפקת התעודות)
 */

var BULK_EMAIL_SENDER_NAME = "עזרה ורפואה";
var BULK_EMAIL_DOMAIN = "@ezra-medical.com";
var BULK_EMAIL_LIMIT = 100;
var BULK_EMAIL_CACHE_SECONDS = 21600;

function authorizeBulkEmail() {
  MailApp.getRemainingDailyQuota();
  Logger.log("Gmail aliases: " + GmailApp.getAliases().join(", "));
}

function bulkEmailReply_(obj) {
  obj.action = "sendBulkEmail";
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function bulkEmailError_(message) {
  return bulkEmailReply_({ success: false, error: message });
}

function bulkEmailClean_(value) {
  var email = String(value || "").trim().toLowerCase();
  return /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[a-z]{2,}$/.test(email) ? email : "";
}

function bulkEmailIsBusiness_(email) {
  return email.slice(-BULK_EMAIL_DOMAIN.length) === BULK_EMAIL_DOMAIN;
}

function bulkEmailKey_(requestId, email) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    requestId + "|" + email,
  );
  return "bulk:" + Utilities.base64EncodeWebSafe(bytes);
}

function handleBulkEmail_(data) {
  var cache = CacheService.getScriptCache();
  var busyKey = "";
  try {
    var secret = PropertiesService.getScriptProperties().getProperty("BULK_EMAIL_SECRET");
    if (!secret) return bulkEmailError_("חסר BULK_EMAIL_SECRET בהגדרות הסקריפט");
    if (String(data.pin || data.authPin || "").trim() !== secret.trim()) {
      return bulkEmailError_("מפתח הגישה לסקריפט שגוי");
    }
    if (data.action !== "sendBulkEmail") return bulkEmailError_("פעולה לא מוכרת");

    var subject = String(data.subject || "").trim();
    var htmlBody = String(data.htmlBody || "");
    var textBody = String(data.textBody || "");
    var requestId = String(data.requestId || "").trim();
    if (!subject || !htmlBody || !requestId) return bulkEmailError_("חסרים פרטי המייל");

    var options = { htmlBody: htmlBody, name: BULK_EMAIL_SENDER_NAME };
    if (data.replyTo) {
      var replyTo = bulkEmailClean_(data.replyTo);
      if (!bulkEmailIsBusiness_(replyTo)) return bulkEmailError_("כתובת המענה לא מורשית");
      options.replyTo = replyTo;
    }
    if (data.from) {
      var from = bulkEmailClean_(data.from);
      var aliases = GmailApp.getAliases().map(bulkEmailClean_);
      if (!bulkEmailIsBusiness_(from) || aliases.indexOf(from) === -1) {
        return bulkEmailError_("כתובת השולח " + data.from + " לא מוגדרת כ-alias ב-Gmail");
      }
      options.from = from;
    }

    var seen = {};
    var recipients = (Array.isArray(data.recipients) ? data.recipients : [])
      .map(bulkEmailClean_)
      .filter(function (email) {
        if (!email || seen[email]) return false;
        seen[email] = true;
        return true;
      });
    if (!recipients.length) return bulkEmailError_("אין נמענים תקינים");
    if (recipients.length > BULK_EMAIL_LIMIT) return bulkEmailError_("יותר מדי נמענים");

    var key = bulkEmailKey_(requestId, "busy");
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      if (cache.get(key)) {
        return bulkEmailError_("השליחה הקודמת של המייל הזה עדיין מתבצעת. נסו שוב בעוד דקה");
      }
      cache.put(key, "1", 400);
      busyKey = key;
    } finally {
      lock.releaseLock();
    }

    var keys = recipients.map(function (email) {
      return bulkEmailKey_(requestId, email);
    });
    var already = cache.getAll(keys);
    var pending = keys.filter(function (k) {
      return !already[k];
    }).length;
    var quota = MailApp.getRemainingDailyQuota();
    if (pending > quota) {
      return bulkEmailError_("נותרה היום מכסה ל-" + quota + " מיילים בלבד ב-Google");
    }

    // מייל נפרד לכל נמען, כדי שהמשתתפים לא יראו זה את כתובתו של זה
    var sent = [];
    var failed = [];
    recipients.forEach(function (email, i) {
      if (already[keys[i]]) {
        sent.push(email);
        return;
      }
      try {
        GmailApp.sendEmail(email, subject, textBody, options);
        sent.push(email);
        cache.put(keys[i], "1", BULK_EMAIL_CACHE_SECONDS);
      } catch (err) {
        Logger.log("bulk email failed: " + err);
        failed.push(email);
      }
    });
    return bulkEmailReply_({ success: true, sent: sent, failed: failed });
  } catch (err) {
    return bulkEmailError_("שגיאה בשליחת המייל: " + err);
  } finally {
    if (busyKey) cache.remove(busyKey);
  }
}
