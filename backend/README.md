# Backend

Express with SQLite, which is built into Node 24. There is no separate database to install. Data is saved in `data/rental.db`. Settings are listed in `.env.example`.

| Folder or file | What it holds |
| --- | --- |
| `routes/` | The addresses, grouped by who uses them: shop, auth, account, admin |
| `services/` | The rules: accounts, catalogue, orders, billing, returns, support |
| `db.js` | The tables. To change them, add a step at the end of `MIGRATIONS` |
| `sms.js` | Sends the codes. Change this file to use another SMS company |
| `seed.js` | The sample catalogue and the numbers behind the rules |

## Signing in

1. `POST /api/auth/code` texts a 6-digit code to a mobile number.
2. `POST /api/auth/verify` checks it and returns a session token. A new number gets an account.
3. A new customer adds a name and email with `PATCH /api/me`. Orders are refused until then.

A code works once, for 5 minutes, with 5 tries. A number can ask for one every 30 seconds and 5 an hour. Codes and tokens are stored only as hashes. The browser sends the token in the `Authorization` header, because browsers block cookies between a Vercel and a Render address.

## How an order moves

`Requested` (ID check) > `To pay` > `Confirmed` > `Delivered` > `Active` > `Closed`. It can also end as `Cancelled`, or as `Expired` when it isn't paid by the day before delivery.

## Rules it follows

- Prices are always worked out on the server.
- The last unit of a product can go to only one customer, and a time slot closes when all its crews are booked.
- Sending the same form twice makes one order. Paying a bill twice pays it once.
- No money is asked for before the ID check. Rent starts only on pieces accepted at the door.
- Rent is billed a month ahead and stops on the booked pickup date, even if the crew is late.
- A refund settles unpaid bills on the same order first.
- Late deliveries and slow appliance repairs earn credit, which pays the next bill.

## Before real customers

- **Payments are tests.** No money moves. Connect a payment company in `pay()` in `services/billing.js`.
- **ID checks are done by hand** on the team page. Only the type and last 4 characters are stored.
- Do a privacy review, because the database holds names, phone numbers and addresses.
