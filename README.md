# TennisClub Hub

**TennisClub Hub** è una Progressive Web App (PWA) sviluppata per la gestione operativa e sociale di un circolo tennis. L'applicazione supporta due profili principali (**Socio** e **Gestore**), permettendo la prenotazione dei campi, la gestione del locker racchette, l'invio e l'evasione delle richieste di incordatura con controllo delle scorte di corde, la consultazione della bacheca con commenti e l'invio di notifiche push in tempo reale.

---

## Architettura del Repository (Monorepo)

Il progetto è organizzato come monorepo in un'unica repository:

```text
TennisClub_Hub/
├── public/                    # Asset statici, icone e manifest PWA
├── src/                       # Front-end PWA (Svelte 5 + Vite + Firebase)
│   ├── lib/
│   │   ├── components/        # Componenti UI (prenotazioni, locker, incordature, bacheca, profilo...)
│   │   └── stores/            # Stato reattivo autenticazione e ruolo utente (authStore.js)
│   ├── app.css                # Stili globali dell'applicazione
│   ├── firebase.js            # Inizializzazione Auth e Cloud Firestore (con persistenza multi-tab)
│   ├── App.svelte             # Shell applicativa, navigazione, safe-area mobile e push setup
│   └── main.js                # Entry point dell'applicazione
├── tennisclub-push-server/    # Servizio backend Node.js/Express per notifiche Web Push
│   ├── cred.env.example       # Template variabili d'ambiente (senza segreti)
│   ├── index.js               # Listener Firestore su eventi chiave + invio notifiche Web Push (VAPID)
│   ├── package.json           # Dipendenze del push server
│   └── package-lock.json
├── .firebaserc                # Alias del progetto Firebase (se presente nel repository)
├── firebase.json              # Configurazione Firebase Hosting (public: "dist", rewrite SPA)
├── firestore.rules            # Riferimento regole Cloud Firestore (gestite direttamente da console Firebase)
├── index.html                 # Documento HTML principale, meta PWA/iOS e link al manifest
├── jsconfig.json              # Configurazione JS/Svelte tooling
├── package-lock.json          # Lockfile dipendenze del front-end
├── package.json               # Dipendenze e script del front-end
├── svelte.config.js           # Configurazione del compilatore Svelte
└── vite.config.js             # Configurazione Vite + vite-plugin-pwa (Workbox)
```

> **Nota su `firestore.rules`**: il file `firestore.rules` è incluso nella cartella radice esclusivamente a scopo documentativo per mostrare il modello di permessi (isSignedIn(), isManager(), proprietà userId/authorId); non viene caricato né utilizzato automaticamente durante l'avvio o la build del progetto perché le regole di sicurezza sono configurate e gestite direttamente nella sezione Regole di Cloud Firestore sulla console Firebase.

### Stack Tecnologico
* **Front-end:** Svelte 5 (runes `$state`, `$derived`, `$effect`), Vite, `vite-plugin-pwa` (Workbox).
* **Backend / Servizi Cloud:** Firebase Authentication, Cloud Firestore (con `persistentLocalCache` e `persistentMultipleTabManager`).
* **Push Server:** Node.js, Express, `firebase-admin` (per leggere/aggiornare Firestore), `web-push` (Web Push nativo tramite chiavi VAPID) e `dotenv`.

---

## Prerequisiti

* **Node.js** (consigliata versione **v20 LTS** o superiore) e **npm**.
* Un browser moderno (Chrome, Edge, Firefox o Safari) con supporto a Service Worker; per testare le notifiche push del browser occorre concedere i permessi di notifica.

---

## Configurazione delle Credenziali

Per motivi di sicurezza, i file sensibili non sono versionati su GitHub (sono esclusi tramite `.gitignore`).

1. Prendere i file **`cred.env`** e **`serviceAccountKey.json`** allegati alla mail di consegna.
2. Inserire **entrambi** i file all'interno della cartella **`tennisclub-push-server/`**:
    * `tennisclub-push-server/cred.env`
    * `tennisclub-push-server/serviceAccountKey.json`

*(In `tennisclub-push-server/cred.env.example` è presente un esempio della struttura delle variabili richieste.)*

> **Nota:** il front-end è già configurato per collegarsi al progetto Firebase tramite `src/firebase.js`, quindi non richiede un file `.env` separato per avviarsi in locale.

---

## Installazione e Avvio in Locale

Per utilizzare l'intera applicazione in locale (front-end + notifiche push), aprire **due terminali** (o eseguire i due processi separatamente).

### 1. Front-end PWA (dalla cartella radice `TennisClub_Hub`)

```bash
npm install
npm run dev
```

* L'applicazione sarà disponibile all'indirizzo indicato da Vite (in genere **`http://localhost:5173`**).
* Per testare la build di produzione locale con Service Worker e asset generati in `dist/`:
    ```bash
    npm run build
    npm run preview
    ```

### 2. Push Server (dalla cartella `tennisclub-push-server`)

```bash
npm install
node index.js
```

* Il server si avvierà in ascolto sulla porta configurata in `cred.env` (predefinita **`3000`**, es. `http://localhost:3000/health`).
* Avviando `index.js`, il servizio attiva i listener su Firestore per reagire a nuovi eventi (nuove richieste di incordatura, cambi di stato, scorte matasse basse, disdette/promemoria prenotazioni, nuovi annunci/commenti, nuove registrazioni) e invia le relative notifiche Web Push agli utenti con sottoscrizione attiva.

---

## Credenziali di Test e Flussi Principali

È possibile accedere all'applicazione utilizzando gli account di prova predisposti:

| Ruolo | Email | Password |
| :--- | :--- | :--- |
| **Socio** | `socio@gmail.com` | `123456` |
| **Gestore / Incordatore** | `gestore@gmail.com` | `123456` |

> **Nota sulla registrazione (scelta dimostrativa):** nella schermata di registrazione (`Auth.svelte`) è stato mantenuto un selettore libero per scegliere il ruolo (**Socio** o **Gestore**) alla creazione di un nuovo account. Si tratta di una scelta intenzionale pensata per facilitare il test e la valutazione dimostrativa di entrambi i flussi applicativi senza dover intervenire manualmente sul database; in uno scenario di produzione l'assegnazione del ruolo `gestore` sarebbe invece riservata agli amministratori.

## Struttura Dati su Cloud Firestore

Poiché l'accesso diretto alla console Cloud Firestore è riservato al progetto Firebase, questa sezione riassume la struttura logica dei documenti nelle collezioni:

- **`users`:** dati anagrafici e di profilo (`uid`, `nome`, `cognome`, `email`, `role` con valori `socio` o `gestore`, `fitpRank` valorizzato per i soci o `null` per i gestori, `createdAt`) e configurazione notifiche (`pushRegistered`, `pushSubscription` con `endpoint`, `expirationTime`, `keys.p256dh`, `keys.auth`, `notificationUpdatedAt`).
- **`courts`:** anagrafica e caratteristiche dei campi (`name`, `surface`, `type`, `createdAt`, `updatedAt`).
- **`reservations`:** prenotazioni campi (`courtId`, `courtName`, `date`, `timeSlot`, `endTime`, `userId`, `userName`, `userEmail`, `status`, `cancelledBy`, `cancellationReason`, `reminderSent`, `createdAt`).
- **`rackets`:** racchette registrate nel locker personale (`userId`, `brand`, `model`, `weight`, `headSize`, `pattern`, `tension`, `createdAt`).
- **`stringCatalog`:** catalogo delle matasse e gestione scorte (`brand`, `model`, `gauge`, `remainingJobs`, `lowStockNotified`, `createdAt`, `updatedAt`).
- **`stringingRequests`:** richieste di incordatura (`userId`, `userName`, `userEmail`, `racketId`, `racketDetails`, `stringSource` per corda da catalogo o personale, `stringId`, `stringDetails`, `tension`, `notes`, `status`, `cancelledBy`, `createdAt`, `updatedAt`).
- **`announcements`:** comunicazioni in bacheca (`title`, `content`, `type` con valori `member` o `club`, `authorId`, `authorName`, `createdAt`).
  - **`comments` (sottocollezione di `announcements`):** commenti associati agli annunci (`authorId`, `authorName`, `text`, `createdAt`).

### Cosa verificare durante il test
* **Lato Socio:** consultazione/prenotazione campi e disdetta prenotazioni, gestione delle proprie racchette nel Locker, invio/annullamento di richieste di incordatura, lettura/pubblicazione annunci e commenti in bacheca pubblica, visualizzazione ranking del circolo, modifica dei dati personali e attivazione delle notifiche push dal profilo.
* **Lato Gestore:** aggiunta/rimozione/modifica dei campi del circolo, visualizzazione e gestione delle prenotazioni (incluso eventuale annullamento con motivazione), gestione del catalogo matasse/scorte, presa in carico e completamento delle richieste di incordatura con aggiornamento automatico delle scorte, lettura/pubblicazione annunci e commenti in bacheca sia pubblica che riservata al circolo, visualizzazione ranking del circolo, visualizzazione dell'elenco dei soci registrati con possibilità di modifica della classifica FITP.

---

## Hosting e Deployment (Informazioni Aggiuntive)

* **Front-end (Firebase Hosting):** `https://tennisclub-hub.web.app/`