# Pet health monitor: your cat's health diary, on your own server

**Meals, medicines, pee, poop, weight and the odd bad day: a few taps a day, and a clear answer when the vet asks "since when?".**

Pet health monitor is a web app for anyone who looks after a cat, above all one that needs medicines or a special diet. You keep the diary from your phone or your computer, in English or Italian. The app turns it into charts, a history and a PDF report. It runs in Docker on a server at home, and the diary stays there.

[**Get started**](#get-started) ·
[Website](https://mik12358.github.io/pet-health-monitor/) ·
[Import your old diary](#import-and-export) ·
[Backups](#data-and-backups) ·
[Versione italiana](README.it.md)

<a href="https://buymeacoffee.com/mich12358"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy me a coffee" height="50"></a>

The app is free. If it helps you take care of your cat, a coffee helps keep it going. ☕

![Today on a computer: medicines, pee, poop, weight, notes and episodes on the left, meals on the right](docs/images/today-computer-en.png)

| Today                                                                                                    | Treatments                                                                                 | Charts                                                                                     | History                                                                                 |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| ![Today on a phone, with the medicines, pee, poop and weight of the day](docs/images/today-phone-en.png) | ![Treatments, with the day reached and the days left](docs/images/treatments-phone-en.png) | ![Charts, with the weight above the periods of treatment](docs/images/charts-phone-en.png) | ![History, with a calendar of the month and its days](docs/images/history-phone-en.png) |

_Mochi and all the data in these pictures are made up._

## What you get

- **A day in a few taps.** Your usual meals, medicines and notes are already there, each with its time. Change only what went differently: every change is saved by itself.
- **Zero is not "I don't know".** "No poop today" and "nobody wrote it down" are two different things, in the diary and in the charts.
- **Treatments you can follow.** Doses, times and length of each course, with the day you are on and how many are left. Skipped doses are counted too. You choose whether a medicine is already ticked in Today, waits for your confirmation, or is given only when needed.
- **Episodes with one tap.** Vomiting, sneezing or whatever you choose, with the time already filled in. Severity and notes can follow.
- **Charts that answer questions.** Weight next to the periods of treatment, food, pee, poop and episodes, for a week, a year or everything.
- **A PDF for the vet.** Choose the months and get charts, history and the medicines of each day.
- **Your old diary comes along.** Import it from Excel or CSV with a preview, and undo it if it is not right.
- **It works without a connection.** Installed on the phone, Today goes on recording and sends everything when the server answers.
- **For the whole family.** Everyone signs in with their own user, on the same diary.

The user guide is in the app, under **More → Guide**.

## Get started

You need a server with Debian, Docker and its Compose plugin.

```sh
git clone https://github.com/mik12358/pet-health-monitor.git
cd pet-health-monitor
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

## Good to know

- **It is a diary, not a vet.** The app shows data and makes no diagnosis. For any doubt ask your vet.
- **One cat.** For now the app follows one cat for each installation.
- **Your data is yours.** The diary stays on your server. It leaves only when you export it, and you choose who gets it.

## ☕ Support the project

Pet health monitor is free, with no ads and no subscriptions. If it makes looking after your cat a little easier and you would like to support its development, **[buy me a coffee](https://buymeacoffee.com/mich12358)**. Thank you!

<a href="https://buymeacoffee.com/mich12358"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy me a coffee" height="50"></a>

## License

Pet health monitor is open source under the [MIT License](LICENSE).

## For developers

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
