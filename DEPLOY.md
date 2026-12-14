# פריסה חינמית לייצור (Production) — שומר | Shomer

> **$0/חודש** · HTTPS אוטומטי · PostgreSQL מנוהל · פריסה תוך ~3 דקות

---

## עברית — פריסה ב-3 דקות בחינם ($0/חודש)

ניתן לפרוס את **שומר** לייצור בשתי דרכים חינמיות לחלוטין. **אפשרות א׳ (Vercel + Neon)** מומלצת למהירות מירבית (ללא Cold Start של Render).

### אפשרות א׳: Vercel + Neon Postgres (מומלץ — ללא תשלום)

1. **צרו מסד נתונים חינמי ב-Neon:**
   - היכנסו ל-[neon.tech](https://neon.tech) ← **Create Project** (תוכנית Free).
   - העתיקו את מחרוזת החיבור `DATABASE_URL` (מתחילה ב-`postgresql://...`).
2. **פרסו את אתר ה-Web ב-Vercel:**
   - היכנסו ל-[vercel.com/new](https://vercel.com/new) וחברו את ריפוזיטורי ה-Git.
   - קובץ `vercel.json` בשורש הפרויקט כבר מכוון ל-`apps/web` (`framework: "nextjs"`).
   - הוסיפו את משתני הסביבה הבאים ב-**Settings → Environment Variables**:
     - `DATABASE_URL` — מחרוזת החיבור מ-Neon.
     - `SHOMER_SESSION_SECRET` — מחרוזת אקראית חזקה (לפחות 32 תווים; ניתן ליצור עם `openssl rand -hex 32`).
     - `ENABLE_DEMO_ACCOUNT` — הגדירו `false`.
     - `NEXT_PUBLIC_APP_URL` — כתובת ה-HTTPS החיה שלכם (למשל `https://shomer.vercel.app`).
   - לחצו **Deploy**.
3. **אימות:**
   - פתחו `https://<your-domain>/api/health` וודאו שמוחזר `"status": "ok"` ו-`"dbConnected": true`.
   - פתחו `https://<your-domain>/api/version` לבדיקת גרסה ו-SHA-256 של המתקין.

### אפשרות ב׳: Render Blueprint בלחיצה אחת (`render.yaml`)

1. היכנסו ל-[dashboard.render.com/blueprints](https://dashboard.render.com/blueprints) ולחצו **New Blueprint Instance**.
2. בחרו את הריפוזיטורי — Render יזהה אוטומטית את `render.yaml` ויקים:
   - שירות Web (`shomer-web`, Docker מ-`apps/web/Dockerfile`, תוכנית Free).
   - מסד נתונים PostgreSQL מנוהל (`shomer-db`, תוכנית Free) עם `DATABASE_URL` מחובר אוטומטית.
   - `SHOMER_SESSION_SECRET` נוצר אוטומטית, ו-`ENABLE_DEMO_ACCOUNT=false`.
3. לאחר שהשירות עולה, הגדירו את `NEXT_PUBLIC_APP_URL` לכתובת ה-HTTPS שקיבלתם (למשל `https://shomer-web.onrender.com`).

### בניית `ShomerSetup.exe` מחדש עבור הדומיין החי

לאחר שיש לכם כתובת HTTPS חיה, בנו מחדש את מתקין ה-Windows כדי שיתחבר אוטומטית לשרת הייצור:

```powershell
cd core/windows-desktop

# 1. בניית Shomer.exe עם כתובת השרת החיה
dotnet publish -c Release -r win-x64 -o publish-app `
  -p:ShomerDefaultServerUrl=https://your-live-domain.example.com

# 2. (אופציונלי) עדכנו את MyAppURL ב-ShomerSetup.iss לכתובת החיה, ולאחר מכן ארזו את המתקין (Inno Setup):
iscc ShomerSetup.iss
```

הקובץ החדש ייווצר ב-`apps/web/public/downloads/ShomerSetup.exe`. בצעו `git commit` ו-`git push` כדי ש-Vercel / Render יעדכנו את ההורדה ואת ה-SHA-256 ב-`/api/version`.

---

## English — 3-Minute Free Production Deploy ($0/month)

You can deploy **Shomer** to production for **$0/month** using either option below. **Option A (Vercel + Neon)** is recommended for zero cold starts and instant global CDN delivery.

### Option A: Vercel + Neon Postgres (Recommended — Free Tier)

1. **Create a free PostgreSQL database on Neon:**
   - Go to [neon.tech](https://neon.tech) → **Create Project** (Free tier).
   - Copy the pooled `DATABASE_URL` connection string (`postgresql://...`).
2. **Deploy the web app on Vercel:**
   - Go to [vercel.com/new](https://vercel.com/new) and import this Git repository.
   - The root `vercel.json` is preconfigured for `apps/web` (`framework: "nextjs"`).
   - Add these environment variables under **Settings → Environment Variables**:
     - `DATABASE_URL` — your Neon PostgreSQL connection string.
     - `SHOMER_SESSION_SECRET` — a strong 32+ character random secret (e.g. `openssl rand -hex 32`).
     - `ENABLE_DEMO_ACCOUNT` — set to `false`.
     - `NEXT_PUBLIC_APP_URL` — your live HTTPS URL (e.g. `https://shomer.vercel.app`).
   - Click **Deploy**.
3. **Verify:**
   - Visit `https://<your-domain>/api/health` → confirm `"status": "ok"` and `"dbConnected": true`.
   - Visit `https://<your-domain>/api/version` → confirm version, download URLs, and installer SHA-256.

### Option B: 1-Click Render Blueprint (`render.yaml`)

1. Open [dashboard.render.com/blueprints](https://dashboard.render.com/blueprints) → **New Blueprint Instance**.
2. Connect this repository. Render reads `render.yaml` and automatically provisions:
   - `shomer-web` (Docker from `apps/web/Dockerfile`, Free plan, health check on `/api/health`).
   - `shomer-db` (Managed PostgreSQL, Free plan) with `DATABASE_URL` auto-wired.
   - Auto-generated `SHOMER_SESSION_SECRET` and `ENABLE_DEMO_ACCOUNT=false`.
3. Once deployed, set `NEXT_PUBLIC_APP_URL` in the `shomer-web` environment settings to your live Render HTTPS URL (e.g. `https://shomer-web.onrender.com`).

### Rebuilding `ShomerSetup.exe` for Your Live HTTPS Domain

Once your production HTTPS domain is live, rebuild the Windows installer so newly installed clients point to your production server by default:

```powershell
cd core/windows-desktop

# 1. Publish Shomer.exe with your live HTTPS server URL embedded
dotnet publish -c Release -r win-x64 -o publish-app `
  -p:ShomerDefaultServerUrl=https://your-live-domain.example.com

# 2. (Optional) Update MyAppURL in ShomerSetup.iss to your live URL, then compile with Inno Setup:
iscc ShomerSetup.iss
```

This outputs `apps/web/public/downloads/ShomerSetup.exe`. Commit and push the updated installer so your live deployment serves the new binary and `/api/version` automatically reports its updated SHA-256 checksum.
