# Pet health monitor

Diario quotidiano della salute del gatto: pasti, medicine, pipì, cacche, peso, note ed episodi. App web in italiano e inglese, pensata per il telefono e comoda anche da PC.

[English version](README.md)

Si registrano le giornate anche senza connessione, si seguono i cicli di cura, si importa un diario da Excel o CSV e si rivede tutto nei grafici e nello storico. La guida all'uso è nell'app, in **Altro → Guida**.

## Avvio su Debian

Servono Docker e il plugin Compose.

```sh
cp .env.example .env    # scegli porte, indirizzo e fuso orario
docker compose up -d --build
```

- `http://<indirizzo-del-server>:8080` funziona subito.
- `https://<APP_HOST>:8443` serve per installare l'app sul telefono. `APP_HOST` deve essere il nome o l'IP che scrivi nel browser.

### Primo utente

Al primo avvio l'app chiede di creare il primo utente: fallo subito, perché chi apre la pagina per primo sceglie la password. Gli altri si aggiungono da **Altro → Utenti e password**.

Se apri una porta a internet, apri solo quella HTTPS e solo dopo aver creato il primo utente.

Password dimenticata? Questo comando ne crea una nuova:

```sh
docker compose exec app node scripts/reset-password.js <nome-utente>
```

### Aggiornamento

```sh
git pull
docker compose up -d --build
```

### App sul telefono

Il telefono installa l'app solo da un indirizzo HTTPS di cui si fida. Caddy crea un certificato valido solo per la tua rete:

1. In `.env` scrivi in `APP_HOST` l'indirizzo IP del server, poi esegui `docker compose up -d`.
2. Dal telefono apri `http://<indirizzo-del-server>:8080` e vai in **Altro → Installa sul telefono**. La pagina scarica il certificato e spiega i passaggi per iPhone e Android.

Da quell'indirizzo l'app si apre anche senza connessione: il pannello Oggi continua a registrare e invia tutto quando il server risponde.

Da telefono si scarica solo la parte pubblica del certificato. La chiave privata resta nel volume `caddy`: se cancelli il volume, i dispositivi devono installare un certificato nuovo.

## Dati e backup

Database e foto sono nel volume `data`. `docker compose down -v` cancella tutti i dati, backup compresi.

Ogni notte, dalle 3, l'app copia database e foto in `/data/backups/daily` e conserva gli ultimi 30 giorni. Da **Altro → Backup** puoi vedere le copie e crearne una subito. Prima di ogni aggiornamento della struttura del database l'app salva una copia anche in `/data/backups`.

Le copie stanno sullo stesso server, quindi portale ogni tanto altrove. Contengono anche i dati di accesso, protetti ma da non condividere:

```sh
docker compose cp app:/data/backups ./backups
```

Per ripristinare un giorno, per esempio il 30 dicembre:

```sh
docker compose stop app
docker compose run --rm app node scripts/restore.js 2026-12-30
docker compose up -d
```

I dati presenti prima del ripristino restano in `/data/backups/before-restore-…`.

## Import ed export

- **Altro → Importa da Excel o CSV** legge file `.xlsx` e `.csv` fino a 10 MB. L'app propone che cosa contiene ogni colonna, mostra un'anteprima e segnala le righe con problemi. Una colonna chiamata "Medicine" diventa cure con le dosi date. L'ultimo import si può annullare. Dalla stessa pagina si scarica un modello vuoto.
- **Altro → Esporta** crea un report PDF dei mesi scelti, con grafici, storico e medicine giorno per giorno. Crea anche un testo Markdown per un assistente AI o per il veterinario, e scarica lo storico in CSV o JSON.

## Sviluppo

Serve Node.js 26 (o almeno 22.17).

| Comando                             | Cosa fa                                             |
| ----------------------------------- | --------------------------------------------------- |
| `npm install`                       | Installa le dipendenze                              |
| `npm run dev`                       | Avvia l'app in sviluppo, con i dati in `./data`     |
| `npm run lint` e `npm run check`    | Controllano stile e tipi                            |
| `npm run test:unit -- --run`        | Test di calcoli e database                          |
| `npm run build && npm run test:e2e` | Test nel browser                                    |
| `npm run db:generate`               | Crea una migrazione dopo una modifica a `schema.ts` |

I testi sono in `messages/it.json` e `messages/en.json`, la guida in `src/lib/guide.ts`.
