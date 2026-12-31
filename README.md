# Pet health monitor

Diario quotidiano della salute del gatto: pasti, medicine, pipì, cacche, peso, note ed episodi. App web in italiano e inglese, pensata per il telefono e comoda anche da PC.

**Stato: fase 0.** Struttura, lingue, database e Docker sono pronti. L'inserimento dei dati arriva con la fase 1.

> L'accesso con password arriva con la fase 1. Fino ad allora non aprire le porte dell'app a internet.

## Avvio su Debian

Servono Docker e il plugin Compose.

```sh
cp .env.example .env    # scegli porte, indirizzo e fuso orario
docker compose up -d --build
```

- `http://<indirizzo-del-server>:8080` funziona subito.
- `https://<APP_HOST>:8443` serve per installare l'app sul telefono. `APP_HOST` deve essere il nome o l'IP che scrivi nel browser.

### Certificato HTTPS sui dispositivi

Caddy crea un certificato valido solo per la tua rete. Esportalo e installalo una volta su ogni dispositivo:

```sh
docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt ./pet-health-root.crt
```

Installa solo questo file, `root.crt`. Le chiavi private restano nel volume `caddy`.

## Dati

Il database è nel volume `data`. Prima di ogni aggiornamento della sua struttura l'app ne salva una copia in `/data/backups`. `docker compose down -v` cancella tutti i dati.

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

I testi sono in `messages/it.json` e `messages/en.json`.
