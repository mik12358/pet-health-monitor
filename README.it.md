# Pet health monitor: il diario della salute del gatto, sul tuo server

**Pasti, medicine, pipì, cacche, peso e qualche giornata storta: pochi tocchi al giorno, e una risposta chiara quando il veterinario chiede "da quando?".**

Pet health monitor è un'app web per chi si prende cura di un gatto, soprattutto se ha bisogno di medicine o di una dieta speciale. Il diario si tiene dal telefono o dal PC, in italiano o in inglese. L'app lo trasforma in grafici, storico e report PDF. Funziona con Docker su un server di casa, e il diario resta lì.

[**Per iniziare**](#per-iniziare) ·
[Sito](https://mik12358.github.io/pet-health-monitor/it/) ·
[Importa il vecchio diario](#import-ed-export) ·
[Backup](#dati-e-backup) ·
[English version](README.md)

<a href="https://buymeacoffee.com/mich12358"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Offrimi un caffè" height="50"></a>

L'app è gratuita. Se ti aiuta a prenderti cura del tuo gatto, un caffè aiuta a portarla avanti. ☕

![Oggi sul PC: medicine, pipì, cacche, peso, note ed episodi a sinistra, pasti a destra](docs/images/today-computer-it.png)

| Oggi                                                                                                               | Cure                                                                                       | Grafici                                                                          | Storico                                                                                  |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| ![Oggi sul telefono, con le medicine, le pipì, le cacche e il peso della giornata](docs/images/today-phone-it.png) | ![Cure, con il giorno raggiunto e quelli che mancano](docs/images/treatments-phone-it.png) | ![Grafici, con il peso sopra i periodi di cura](docs/images/charts-phone-it.png) | ![Storico, con il calendario del mese e i suoi giorni](docs/images/history-phone-it.png) |

_Mochi e tutti i dati di queste immagini sono inventati._

## Cosa offre

- **Una giornata in pochi tocchi.** I pasti, le medicine e le note di sempre sono già lì, ognuno con la sua ora. Cambi solo ciò che è andato diversamente: ogni modifica si salva da sola.
- **Zero non è "non lo so".** "Oggi niente cacca" e "nessuno l'ha scritto" sono due cose diverse, nel diario e nei grafici.
- **Cure facili da seguire.** Dosi, orari e durata di ogni ciclo, con il giorno a cui sei e quanti ne mancano. Anche le dosi saltate vengono contate. Scegli tu se una medicina è già spuntata in Oggi, da confermare o al bisogno.
- **Episodi con un tocco.** Vomito, starnuti o quello che scegli tu, con l'ora già scritta. Intensità e note si possono aggiungere dopo.
- **Grafici che rispondono alle domande.** Il peso accanto ai periodi di cura, il cibo, le pipì, le cacche e gli episodi, per una settimana, un anno o tutto.
- **Un PDF per il veterinario.** Scegli i mesi e ottieni grafici, storico e medicine giorno per giorno.
- **Il vecchio diario viene con te.** Lo importi da Excel o CSV con un'anteprima, e annulli se qualcosa non va.
- **Funziona senza connessione.** Con l'app installata sul telefono, Oggi continua a registrare e invia tutto quando il server risponde.
- **Per tutta la famiglia.** Ognuno entra con il proprio utente, sullo stesso diario.

La guida all'uso è nell'app, in **Altro → Guida**.

## Per iniziare

Servono un server con Debian, Docker e il plugin Compose.

```sh
git clone https://github.com/mik12358/pet-health-monitor.git
cd pet-health-monitor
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

## Buono a sapersi

- **È un diario, non un veterinario.** L'app mostra i dati e non fa diagnosi. Per ogni dubbio chiedi al veterinario.
- **Un solo gatto.** Per ora ogni installazione segue un gatto.
- **I dati sono tuoi.** Il diario resta sul tuo server. Esce solo quando lo esporti, e scegli tu a chi darlo.

## ☕ Sostieni il progetto

Pet health monitor è gratuito, senza pubblicità e senza abbonamenti. Se rende un po' più semplice prenderti cura del tuo gatto e vuoi sostenerne lo sviluppo, **[offrimi un caffè](https://buymeacoffee.com/mich12358)**. Grazie!

<a href="https://buymeacoffee.com/mich12358"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Offrimi un caffè" height="50"></a>

## Licenza

Pet health monitor è open source con [licenza MIT](LICENSE).

## Per chi sviluppa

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
