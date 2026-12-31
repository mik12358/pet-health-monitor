# Pet health monitor

A daily diary of a cat's health: meals, medicines, pee, poop, weight, notes and episodes. A web app in Italian and English, made for the phone and comfortable on a computer.

[Versione italiana](README.it.md)

It records days even without a connection, follows courses of treatment, imports a diary from Excel or CSV, and shows everything in charts and in the history. The user guide is in the app, under **More → Guide**.

## Start on Debian

You need Docker and its Compose plugin.

```sh
cp .env.example .env    # choose ports, address and time zone
docker compose up -d --build
```

- `http://<server-address>:8080` works at once.
- `https://<APP_HOST>:8443` is needed to install the app on a phone. `APP_HOST` must be the name or IP that you type in the browser.

### First user

On the first start the app asks you to create the first user. Do it right away, because whoever opens the page first chooses the password. Add the others from **More → Users and password**.

If you open a port to the internet, open only the HTTPS one, and only after you have created the first user.

Forgot a password? This command makes a new one:

```sh
docker compose exec app node scripts/reset-password.js <username>
```

### Update

```sh
git pull
docker compose up -d --build
```

### App on the phone

A phone installs the app only from an HTTPS address that it trusts. Caddy makes a certificate that is valid only for your network:

1. In `.env` set `APP_HOST` to the IP address of the server, then run `docker compose up -d`.
2. On the phone open `http://<server-address>:8080` and go to **More → Install on your phone**. The page downloads the certificate and explains the steps for iPhone and Android.

From that address the app also opens without a connection: the Today panel goes on recording, and sends everything when the server answers.

Only the public part of the certificate can be downloaded. The private key stays in the `caddy` volume: if you delete the volume, every device has to install a new certificate.

## Data and backups

The database and the photos are in the `data` volume. `docker compose down -v` deletes all the data, backups included.

Every night, from 3 o'clock, the app copies the database and the photos to `/data/backups/daily` and keeps the last 30 days. Under **More → Backup** you can see the copies and make one at once. The app also saves a copy in `/data/backups` before each update of the database structure.

The copies are on the same server, so take them elsewhere from time to time. They also hold the sign-in data, protected but not to be shared:

```sh
docker compose cp app:/data/backups ./backups
```

To restore a day, for example 30 December:

```sh
docker compose stop app
docker compose run --rm app node scripts/restore.js 2026-12-30
docker compose up -d
```

The data from before the restore stays in `/data/backups/before-restore-…`.

## Import and export

- **More → Import from Excel or CSV** reads `.xlsx` and `.csv` files up to 10 MB. The app suggests what each column holds, shows a preview and points out rows with problems. A column named "Medicines" becomes treatments with their given doses. The last import can be undone. The same page has an empty template.
- **More → Export** makes a PDF report of the months you choose, with charts, history and the medicines of each day. It also makes a Markdown text for an AI assistant or for the vet, and downloads the history as CSV or JSON.

## Development

You need Node.js 26 (or at least 22.17).

| Command                             | What it does                                    |
| ----------------------------------- | ----------------------------------------------- |
| `npm install`                       | Installs the dependencies                       |
| `npm run dev`                       | Starts the app, with its data in `./data`       |
| `npm run lint` and `npm run check`  | Check style and types                           |
| `npm run test:unit -- --run`        | Tests of calculations and database              |
| `npm run build && npm run test:e2e` | Tests in the browser                            |
| `npm run db:generate`               | Makes a migration after a change to `schema.ts` |

The texts are in `messages/it.json` and `messages/en.json`, the guide in `src/lib/guide.ts`.
