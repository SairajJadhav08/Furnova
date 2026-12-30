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

The backend goes on Railway and the website on Vercel. Both deploy from this repository, and again after every push. Do the backend first, because the website needs its address.

**1. Backend on Railway**

1. Create a project from this GitHub repository.
2. In the service's Settings, set the root directory to `/backend`.
3. Attach a volume to the service with the mount path `/data`. The database is saved there. Without it, saved requests are lost on every deploy.
4. In Variables, add `ADMIN_KEY` with a long random value.
5. In Settings, under Networking, generate a domain. Open `https://<that domain>/api/health`. It should show `{"ok":true}`.

**2. Website on Vercel**

1. Import the same repository and set the root directory to `landing-page`.
2. Add the environment variable `VITE_API_URL` with the Railway address, for example `https://example.up.railway.app`.
3. Deploy. The page says "The shop couldn't load" until the next step is done.

**3. Let the website call the backend**

In Railway, add the variable `SITE_ORIGIN` with the website's address, for example `https://example.vercel.app`. Separate several addresses with commas. Vercel preview links have their own addresses, so they don't work unless you add them too.

If you change `VITE_API_URL` later, redeploy the website. It is read only when the site is built.
