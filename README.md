# Furniture rental (trial project)

| Folder | What it holds |
| --- | --- |
| `docs` | PRD and notes on the reference sites |
| `landing-page` | The website (React) |
| `backend` | The API and database (Node, Express, SQLite), with OTP sign-in, rentals, bills and support |

## Run it

You need Node 24. In this folder:

```
npm run setup    (first time only)
npm start
```

Then open http://localhost:4000. One server runs both the website and the API. Press Ctrl+C to stop it.

**Sign in:** enter any Indian mobile number. On your own computer no text is sent: the 6-digit code is printed in the terminal.

**Team page:** copy `backend/.env.example` to `backend/.env`, put your number in `ADMIN_PHONES`, and start again. Sign in with that number and open http://localhost:4000/admin. ID checks, deliveries and pickups move forward only when someone on the team confirms them there.

`npm test` runs the backend tests.

## Text the codes for free

An Android phone with a SIM can send the codes. There is nothing to sign up for, and each text counts towards your own mobile plan.

1. On the phone, install the open-source app **SMS Gateway for Android** from its [releases page](https://github.com/capcom6/android-sms-gateway/releases), and allow it to send SMS.
2. Open it, switch on **Cloud Server** and tap **Start Service**. Keep the **Sign Up** tab and confirm. It asks for no email or number.
3. The app now shows a username and password. Put them in `backend/.env` as `SMS_GATEWAY_USER` and `SMS_GATEWAY_PASSWORD`, and start the site again. For the live site, add them on Render.
4. Keep the phone on and connected, and exclude the app from battery saving.

In this mode each number and code passes through the app's own server on the way to your phone. To avoid that while the phone and computer share the same Wi-Fi, switch on **Local Server** instead and also set `SMS_GATEWAY_URL` to `http://<phone's address>:8080/message`. Render can't reach a phone that way.

This suits a trial. The site stops at 90 codes a day to protect your SIM. A real business in India needs a registered (DLT) sender instead: only `backend/sms.js` would change.

## Put it online

The backend goes on Render and the website on Vercel. Both deploy from this repository, and again after every push that changes them. Do the backend first, because the website needs its address.

**1. Backend on Render**

1. Create a Web Service from this GitHub repository, with these settings:

   | Setting | Value |
   | --- | --- |
   | Branch | `main` |
   | Root Directory | `backend` |
   | Build Command | `npm ci` |
   | Start Command | `npm start` |
   | Health Check Path | `/api/health` |

2. Add these environment variables. Without the SMS ones, nobody can sign in.

   | Name | Value |
   | --- | --- |
   | `SMS_GATEWAY_USER`, `SMS_GATEWAY_PASSWORD` | Shown in the app on your phone, see “Text the codes for free” |
   | `ADMIN_PHONES` | Mobile numbers that can open the team page, separated by commas |

3. To keep accounts and rentals, choose a paid instance, add a disk with the mount path `/var/data`, and add the environment variable `DB_FILE` with the value `/var/data/rental.db`. The free instance has no disk: everything is deleted on every deploy or restart, and whenever the service goes to sleep after 15 minutes without visitors. Use it only for a demo.
4. Deploy, then open `https://<your service>.onrender.com/api/health`. It should show `{"ok":true}`.

**2. Website on Vercel**

1. Import the same repository and set the root directory to `landing-page`.
2. Add the environment variable `VITE_API_URL` with the Render address, for example `https://example.onrender.com`.
3. Deploy. The page says "The shop couldn't load" until the next step is done.

**3. Let the website call the backend**

In Render, add the environment variable `SITE_ORIGIN` with the website's address, for example `https://example.vercel.app`. Separate several addresses with commas. Vercel preview links have their own addresses, so they don't work unless you add them too.

If you change `VITE_API_URL` later, redeploy the website. It is read only when the site is built.
