# Website

React, React Router and Vite, with a Three.js 3D planner. Products and prices come from the backend.

To run the whole project, see the README in the folder above. To work on the design with live reload, run `npm start` in `backend` and `npm run dev` here, then open http://localhost:5173.

| Page | Address |
| --- | --- |
| Home | `/` |
| Products, with search and filters | `/products` |
| One product | `/products/green-sofa` |
| Bundles | `/bundles` |
| 3D planner | `/plan` |
| Help pages | `/how-it-works`, `/condition`, `/rules`, `/questions` |
| Wishlist, cart, checkout | `/wishlist`, `/cart`, `/checkout` |
| Sign in or sign up with a mobile number | `/login` |
| Rentals, bills, help, profile | `/account`, `/account/bills`, `/account/help`, `/account/profile` |
| Team page | `/admin` |
| Waitlist | `/waitlist` |

| To change | Edit |
| --- | --- |
| Rent, stock and condition | The team page |
| Products, bundles, offers, areas | `../backend/seed.js` |
| Name, rules, steps, questions | `src/data.js` |
| Navbar, location panel and account menu | `src/Header.jsx` |
| Pages | `src/pages/` |
| Colours and layout | `src/styles.css` |
| Photos | `public/photos/` (sources in `CREDITS.md`) |

All products, prices, offers and terms are samples.
