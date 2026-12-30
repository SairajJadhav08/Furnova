# Backend

Express with SQLite, which is built into Node 24. There is no separate database to install. Data is saved in `data/rental.db`.

| Address | What it does |
| --- | --- |
| `GET /api/catalogue` | Products, bundles, offers, areas and terms |
| `GET /api/products/:id` | One product |
| `GET /api/areas/:pin` | Checks whether we deliver to a PIN code |
| `GET /api/delivery-slots` | Open delivery dates and time slots |
| `POST /api/quote` | Works out the bill, with an offer code if given |
| `POST /api/orders` | Saves a rental request |
| `POST /api/orders/find` | Finds a request by number and mobile number |
| `POST /api/orders/cancel` | Cancels a request and returns the stock |
| `POST /api/waitlist` | Saves an email and PIN code |
| `GET /api/admin/orders`, `GET /api/admin/waitlist` | Lists for the team, with the admin key |

## Rules it follows

- Prices are always worked out on the server.
- The last unit of a product can go to only one customer.
- Sending the same form twice makes one request.
- A time slot closes when all its crews are booked.

## Change the products or prices

Edit `seed.js`, stop the server, delete the `data` folder and start again. This also deletes saved requests and waitlist entries.

## See saved requests

Start the server with a key of your choice, in PowerShell:

```
$env:ADMIN_KEY = "choose-a-long-key"; npm start
```

Then, in a second window:

```
Invoke-RestMethod http://localhost:4000/api/admin/orders -Headers @{ "x-admin-key" = "choose-a-long-key" }
```

## Not included

Login, ID checks, payments and an admin screen. On your own computer the server accepts connections only from that computer unless `HOST` is set. On Railway it accepts them from the internet, over HTTPS. Add login and do a privacy review before taking real customers, because requests hold names, phone numbers and addresses.
