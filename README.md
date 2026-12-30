# Furniture rental (trial project)

| Folder | What it holds |
| --- | --- |
| `docs` | PRD and notes on the reference sites |
| `landing-page` | The website (React) |
| `backend` | The API and database (Node, Express, SQLite) |

## Run it

You need Node 24. In this folder:

```
npm run setup    (first time only)
npm start
```

Then open http://localhost:4000. One server runs both the website and the API. Press Ctrl+C to stop it.

`npm test` runs the backend tests.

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

2. Add the environment variable `ADMIN_KEY` with a long random value.
3. To keep saved requests, choose a paid instance, add a disk with the mount path `/var/data`, and add the environment variable `DB_FILE` with the value `/var/data/rental.db`. The free instance has no disk: requests are deleted on every deploy or restart, and whenever the service goes to sleep after 15 minutes without visitors. Use it only for a demo.
4. Deploy, then open `https://<your service>.onrender.com/api/health`. It should show `{"ok":true}`.

**2. Website on Vercel**

1. Import the same repository and set the root directory to `landing-page`.
2. Add the environment variable `VITE_API_URL` with the Render address, for example `https://example.onrender.com`.
3. Deploy. The page says "The shop couldn't load" until the next step is done.

**3. Let the website call the backend**

In Render, add the environment variable `SITE_ORIGIN` with the website's address, for example `https://example.vercel.app`. Separate several addresses with commas. Vercel preview links have their own addresses, so they don't work unless you add them too.

If you change `VITE_API_URL` later, redeploy the website. It is read only when the site is built.
