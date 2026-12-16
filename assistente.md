# Documento per l'assistente: app "Nanna" (versione 1.3.1)

Questo documento serve a te, assistente AI, per modificare l'app senza doverla ricostruire da zero. Leggilo tutto prima di rispondere. L'utente allegherà i file attuali dell'app (o l'ultimo ZIP): lavora su quelli, non reinventarli.

## 1. Chi è l'utente e come aiutarlo

- Progetto **personale e familiare**: tracker del sonno di un bambino di circa 5 mesi all'avvio del progetto, usato da due genitori. Nessun collegamento con account di lavoro.
- L'utente **non sa programmare**. Servono procedure passo passo, in italiano, con indicazioni precise su dove cliccare (GitHub e Firebase da browser, non da riga di comando).
- **Budget zero**: solo strumenti gratuiti (GitHub Pages, Firebase piano Spark, nessuna libreria a pagamento, nessun servizio AI esterno).
- Entrambi i genitori usano **Android**, quasi sempre da **telefono**. L'app è una PWA installata dalla home. Interfaccia pensata per il pollice, anche al buio.
- Stile: **scuro**, sobrio. Di notte, quando c'è una notte in corso, l'app si attenua ancora (classe `body.night`) per non svegliare il bambino.
- **Privacy**: sono dati di un minore. Accesso solo con email e password per le due email autorizzate. Nell'app compare solo il nome del bambino, mai il cognome o altri dati identificativi. Non proporre di rendere pubblici i dati.
- Preferenze di risposta: dare **file completi** pronti da caricare (mai frammenti da incollare a mano), consegnare uno **ZIP** scaricabile, rispondere in modo diretto e senza giri di parole. Negli aggiornamenti piccoli basta lo ZIP con **solo i file cambiati**, indicando chiaramente quali sono. Se le richieste sono ampie, prima fai poche domande con un valore predefinito per ciascuna, poi costruisci.
- **Attenzione alla versione**: l'utente a volte non carica subito un aggiornamento. Prima di lavorare chiedi o verifica quale versione ha online (si vede in *Altro → Novità*). Se manca una versione intermedia, includi nel nuovo aggiornamento anche le sue modifiche (è già successo con la 1.1.1, inclusa nella 1.2.0).

## 2. Regole di aggiornamento (da rispettare sempre)

1. Ad **ogni modifica** aumenta `VERSION` in `app.js` (1.3.1 → 1.3.2 per correzioni, 1.4.0 per nuove funzioni) e aggiungi **in cima** all'array `NOTES` una voce con le novità. Le release note sono visibili nell'app in *Altro → Novità*.
2. **Aggiorna questo documento** (`assistente.md`) se cambiano funzioni, dati, regole o file. Aggiorna anche la sezione "Storico versioni" in fondo e il numero di versione nel titolo.
3. Se cambi qualunque file in cache, incrementa `CACHE` in `sw.js` (es. `nanna-v6` → `nanna-v7`) così i telefoni scaricano la versione nuova. Se aggiungi un file all'app, inseriscilo anche in `SHELL`.
4. **Non toccare mai `config.js`**: contiene le chiavi Firebase dell'utente. Non includerlo nello ZIP degli aggiornamenti, oppure includilo identico e avvisa di non sovrascriverlo.
5. Non toccare `firestore.rules` se non serve. Se serve, spiega esattamente dove incollare le nuove regole in Firebase.
6. Non cambiare la struttura dei dati in modo incompatibile. Se serve, scrivi una migrazione che legga anche il formato vecchio. I dati già inseriti dai genitori non devono andare persi. I campi nuovi devono essere **opzionali** (esempio: i pisolini vecchi non hanno `wakes` e vanno trattati come senza risvegli).
7. Prima di consegnare, **verifica** che `app.js` abbia sintassi corretta (`node --check`) e prova l'app in modalità prova (vedi sezione 9).
8. Alla fine di ogni aggiornamento indica all'utente: cosa è cambiato, quali file sostituire su GitHub, se serve fare altro (di solito niente).
9. **Non dare a funzioni o variabili di primo livello i nomi di oggetti del browser** (`history`, `location`, `navigator`, `document`, `window`, `event`, `name`…): nel modulo li nasconderebbero e le funzioni del browser smetterebbero di funzionare. È già successo: una funzione `history()` ha impedito per un po' di registrare i passaggi per il tasto indietro (ora si chiama `napHistory()`).

## 3. Struttura dei file

| File | Ruolo |
|---|---|
| `index.html` | Pagina unica: contenitori `#app`, `#login`, `#modal`, `#toast`, `#boot`. Carica `app.js` come modulo. |
| `app.js` | Tutta la logica e l'interfaccia (vedi sezione 6). Nessun framework, JavaScript puro. |
| `style.css` | Stile scuro, variabili CSS in `:root`, variante notte in `body.night`. Sezioni: grafico notte (`.nt-*`), grafici a linee (`.lc-*`), calendario (`.cal`), ritmo (`.rh-*`), notti in fila (`.nrow`), obiettivi (`.dots`, `.bigsem`, `.pbar`), ricerca (`.sbox`, `.res`, `.sumbox`), `.chips`, semaforo `.sd`. |
| `config.js` | Configurazione Firebase dell'utente. **Non modificare.** Se contiene `INCOLLA_QUI` l'app parte in modalità prova. |
| `manifest.json` | Dati PWA (nome, icone, colori). |
| `sw.js` | Service worker: rete prima, cache come riserva offline. |
| `firestore.rules` | Regole di sicurezza da incollare in Firebase (solo le due email famiglia). |
| `assistente.md` | Questo documento. L'app lo legge e lo mostra in *Altro → Documento per l'assistente*. |
| `icon-*.png` | Icone dell'app (luna su fondo blu notte). |

## 4. Tecnologie e hosting

- Hosting: **GitHub Pages** (repository pubblico con nome neutro; il codice non contiene dati personali).
- Database e login: **Firebase** (Authentication email/password + Cloud Firestore), SDK caricato da `https://www.gstatic.com/firebasejs/10.14.1/` con import dinamici (versione in `FIREBASE_VERSION`). Cache offline di Firestore attiva (`persistentLocalCache`).
- Nessun build, nessun npm: i file vanno caricati così come sono.
- **Modalità prova**: se `config.js` non è compilato, i dati stanno in `localStorage` (chiave `nanna_demo_v1`) e l'app mostra il badge "modalità prova". Il codice usa lo stesso oggetto `api` in entrambe le modalità.

## 5. Modello dati (Firestore)

Tutti i timestamp sono **millisecondi Unix** (`Date.now()`), nel fuso del telefono.

**`sleeps`** (un documento per ogni pisolino o notte; **hanno la stessa struttura**)
- `type`: `"nap"` | `"night"`
- `start`: numero. Quando si addormenta.
- `end`: numero oppure `null` se sta ancora dormendo. Può esistere **un solo** sonno con `end == null` alla volta (è quello "attivo").
- `wakes`: array di `{ start, end, fed }`. Risvegli durante il sonno, **sia nelle notti sia nei pisolini** (dalla 1.3.0). `end` è `null` mentre è sveglio. `fed` è vero/falso: allattato al seno in quel risveglio. **Opzionale**: i pisolini creati prima della 1.3.0 non hanno il campo. **Caso particolare**: se il sonno viene chiuso mentre è sveglio ("Fine notte" / "Fine pisolino"), l'ultimo risveglio resta con `end: null` e `start` uguale a `end` del sonno: è la **sveglia finale**, non un risveglio vero (`wakesOf()` lo esclude dai conteggi).
- `by`: email di chi ha creato la voce.

**`events`** (contatori istantanei)
- `kind`: `"breast"` (allattamento) | `"meal"` (pasto generico) | `"poop"` (cacca)
- `ts`: numero. `by`: email.

**`notes`** (una nota per giorno)
- ID del documento = data `AAAA-MM-GG`. Campi: `text`, `by`, `updated`. Se il testo viene svuotato il documento è eliminato.

**`settings/main`**: `{ childName, goalNight, goalNap }`. `goalNight` = massimo risvegli accettati per notte (default 3), `goalNap` = massimo risvegli per pisolino (default 0). I due obiettivi sono condivisi tra i telefoni.

**Preferenze solo locali** (`localStorage` del telefono, non su Firebase): `nanna_sugg_off` (suggerimenti disattivati), `nanna_remember` (`"1"`/`"0"`: mantieni l'accesso), `nanna_last_email` (ultima email usata per il login).

## 6. Mappa di `app.js` (un solo file, ~107 KB, in sezioni)

- **Utilità**: formattazione date e durate (`fmtT`, `fmtDur`, `fmtMin`, `fmtHM`, `fmtClock`), `ymd`, `dayStart`, `addDays`, `mondayOf`, `monthStartOf`, `relDay` (oggi/ieri/data), `fold` (minuscolo senza accenti, per la ricerca).
- **Stato**: oggetto `S` (dati `sleeps/events/notes/settings` + schermata `tab`, `stat`, `range`, `month`, `cal`, `q`…).
- **Obiettivi**: `goals()` (legge `goalNight/goalNap`), `sem(n, goal)` → `'g'|'y'|'r'` (verde ≤ obiettivo, giallo +1, rosso oltre), `semDot()`.
- **Layer dati**: `makeDemoApi()` (localStorage) e `initFirebase()`; entrambi espongono `api.add / set / update / remove / saveSettings`. Con Firebase ci sono `onSnapshot` su `sleeps`, `events`, `notes`, `settings/main`, quindi i due telefoni restano allineati in tempo reale.
- **Logica sonno**: `activeSleep()`, `wakesOf(s)`, `sleepIntervals(s, now)` (tratti di sonno effettivo, tolti i risvegli; vale per notti e pisolini), `nightDay()`, `dayStats(d)` (statistiche di un giorno), `aggDays(giorni)` (medie su settimana/mese e conteggi nell'obiettivo).
- **Suggerimento pisolino**: `napHistory()`, `suggestion()`, `suggestionHTML()`.
- **Navigazione e tasto indietro**: oggetto `NAV`, `goTab(v)`, listener `popstate`; `openModal/closeModal/hideModal` (vedi sezione 7).
- **Azioni** (oggetto `A`): richiamate dagli attributi `data-act="..."` nell'HTML tramite un unico listener `click`. Per aggiungere un pulsante: crea il metodo in `A` e usa `data-act` nel template. `endActive()` chiude notte o pisolino.
- **Render**: `render()` ridisegna intestazione, menu in basso (`TABS`) e schermata. `setHTML()` evita di sostituire il DOM se l'HTML è identico. `render()` non fa nulla mentre l'utente scrive in un campo di testo.
- **Schermate**: `todayHTML` (con `heroHTML`, `countersHTML`, `recapHTML`, `timelineHTML`, `noteCardHTML`, `barHTML`), `daysHTML`, `statsHTML` (contenitore con sotto-viste `weekHTML`, `monthHTML`, `trendHTML`, `rhythmHTML`, `nightsHTML`, `goalsHTML`), `searchViewHTML`, `moreHTML`.
- **Grafici**: `lineChart()` (linee con media mobile 7 giorni), `METRICS` (elenco metriche di *Andamenti*: per aggiungerne una basta una riga con `get(statGiorno, èOggi)`), `nightStrip()`, `nightSVG()`, `nightModel()`.
- **Ricerca**: `parseQuery()` (capisce la frase), `chipsOf()` (mostra come è stata capita), `runSearch()` (esegue), `searchHTML()`.
- **Modali**: `openSleepModal`, `openEventModal`, `openChooser`, `openNightModal` (dettaglio notte **e pisolino** con grafico), gestiti da `openModal/closeModal` e dagli attributi `data-m`. I gestori passati a `openModal({...})` con nome diverso da `close/save/del/copy/addwake/rmwake/new` (es. `edit`, `prev`, `next`) vengono richiamati dal fallback generico nel listener `data-m`.
- **Correzione dati**: `napGroups(gapMin)`, `mergeNaps(gruppo)`, `openFixNapsModal(gap)` (vedi sezione 7, «Pisolini spezzati»).
- **Login**: `showLogin()`. **Avvio**: `boot()`.

## 7. Funzioni e regole decise con l'utente

**Menu in basso (5 voci)**: Oggi · Giorni · Statistiche · Cerca · Altro (`S.tab` = `today|days|stats|search|more`).

**Tasto indietro del telefono** (richiesto dall'utente): se c'è una finestra aperta (`#modal`) la chiude; se si è in un'altra schermata torna a *Oggi*; da *Oggi* senza finestre chiude l'app (comportamento normale). Si ottiene con la History API: una voce di cronologia viene aggiunta **solo** quando si apre una finestra (`NAV.modalPushed`) o si lascia *Oggi* (`NAV.tabPushed`) e viene tolta al ritorno (`history.back()` provocato dall'app incrementa `NAV.ignore` per non confondersi con un "indietro" dell'utente). Aprire una finestra sopra un'altra (frecce ◀ ▶, «Modifica», «Aggiungi a mano») **sostituisce il contenuto senza aggiungere voci**: non richiamare `closeModal()` e poi `openModal()` di seguito (la `history.back()` è asincrona e si scontrerebbe con la nuova voce).

**Notte (pulsante unico a stato)**: l'utente sceglie lui quando inizia e finisce la notte (coincidono con addormentamento e risveglio del mattino). Il pulsante grande cambia: *Inizia notte* → *Si è svegliato* → *Si è riaddormentato* → … → *Fine notte*. A ogni risveglio c'è l'interruttore **Allattato sì/no** (solo allattamento al seno, niente durata né quantità). L'app calcola da sola sonno effettivo, numero risvegli e tempo sveglio. "Fine notte" mentre è sveglio chiude la notte all'inizio di quel risveglio.

**Pisolini con risvegli** (dalla 1.3.0, "come per la notte"): *Inizia pisolino* → pulsante grande *Fine pisolino*; in più *Si è svegliato, ma può riprendere* segna un risveglio, poi *Si è riaddormentato* e l'interruttore **Allattato sì/no**, come per la notte. *Fine pisolino* mentre è sveglio chiude il pisolino all'inizio di quel risveglio. Un pisolino "buono" è uno **senza risvegli**. I risvegli dei pisolini contano anche negli allattamenti totali (`feedsTotal`). Un pisolino senza risvegli si modifica direttamente; con risvegli si apre il grafico (come la notte).

**Dettaglio notte/pisolino con grafico**: si apre toccando la riga **Notte** o una riga **Risveglio** nella cronologia, il pulsante **📊 Vedi la notte** nel recap, **📊 Vedi la notte finora** (o *il pisolino finora*) in *Oggi*, un risultato di *Cerca*, un elemento di *Notti* o un pallino di *Obiettivi*. Contiene: grafico a due corsie (sotto *dorme*, sopra *sveglio*, numeri dei risvegli blu se allattato, asse delle ore adattivo 30 min/1 h/2 h), riepilogo (sonno effettivo, risvegli col semaforo, allattato "X su N", primo tratto, tratto più lungo, ora di sveglia), lista dei risvegli, frecce ◀ ▶ tra notti (o tra pisolini) e **✏️ Modifica**.

**Contatori (con ora)**: `Allattamento` e `Pasto` (due scelte distinte, per l'inizio dello svezzamento; cosa mangia il bambino viene tracciato altrove), `Cacca`. Solo contatori: nessuna quantità, nessuna nota per voce. Pulsante "−" per togliere l'ultimo; dopo ogni azione compare **ANNULLA** per 7 secondi.

**Correzioni**: ogni voce della cronologia si tocca per modificare (orari, tipo, risvegli, allattato) o eliminare. La finestra di modifica mostra i risvegli per entrambi i tipi di sonno. In *Giorni → Aggiungi a mano* si inserisce quello che ci si è dimenticati di segnare.

**Notte conteggiata nel giorno del risveglio**: `nightDay(s) = data(start + 12h)`. Una notte 20:00–07:00 compare nel recap del giorno dopo.

**Recap giornaliero**: sonno totale, barra di 24 ore con fasce di sonno e marcatori, **riga obiettivi col semaforo** (notte: risvegli vs massimo; pisolini senza risvegli X/Y), risvegli di notte e nei pisolini, allattamenti, tratto più lungo, pisolino più lungo, pasti, cacche, buonanotte/sveglia, pulsante per aprire la notte, note, cronologia.

**Note del giorno**: campo di testo libero per ogni giorno. Salvataggio automatico dopo 1,2 secondi senza digitare e all'uscita dal campo. Visibili in *Oggi*, in *Giorni* e nel riepilogo settimanale.

**Obiettivi (semaforo)** (richiesti dall'utente): **notte con al massimo 3 risvegli** e **pisolini senza risvegli**. Verde = nell'obiettivo, giallo = un risveglio in più, rosso = di più. Modificabili in *Statistiche → Obiettivi* (salvati in `settings/main`). Nella vista *Obiettivi*: ultima notte, serie in corso e migliore (notti/pisolini consecutivi nell'obiettivo), media degli ultimi 7 con confronto, percentuali a 7/14/30 giorni, pallini degli ultimi 21 (numero = risvegli, tocca per aprire).

**Statistiche (6 viste, sotto-menu a chip)**:
- **Settimana** (da lunedì): medie giornaliere con confronto con la settimana precedente (oggi escluso se in corso), notti nell'obiettivo, pisolini senza risvegli, grafici a barre, tabella, note.
- **Mese**: calendario a colori con tre modalità (🔔 risvegli di notte col semaforo, ☀️ pisolini senza risvegli, 😴 sonno totale a intensità), medie col confronto con il mese precedente, notte migliore e peggiore. Frecce per cambiare mese; toccando un giorno si apre.
- **Andamenti** (ultimi 14/30/90 giorni): un grafico a linee per metrica (risvegli di notte con linea dell'obiettivo, sonno notturno, tratto più lungo, buonanotte, sveglia, allattamenti notturni, risvegli e numero e durata dei pisolini, sonno totale, allattamenti, pasti, cacche), punti giornalieri + media mobile a 7 giorni, media del periodo e confronto con il periodo precedente (verde/rosso dove "meglio/peggio" ha senso). Il giorno in corso è escluso dalle metriche che richiedono la giornata finita.
- **Ritmo**: una riga per giorno (0–24 ore) con notte e pisolini; i vuoti nelle barre sono i risvegli; tocca per aprire il giorno.
- **Notti**: tutte le notti in fila come mini-grafici su un asse comune 18:00→09:00, col numero di risvegli colorato; tocca per aprire.
- **Obiettivi**: vedi sopra.

**Cerca** (ricerca testuale, tutta sul telefono, senza servizi AI esterni): l'utente scrive una frase e l'app mostra come l'ha capita (chip grigi), un riepilogo e i risultati (max 30). Per pisolini e notti ogni risultato mostra la giornata e **la notte dopo** (risvegli, sonno, tratto più lungo; per le notti, i pisolini del giorno prima); il riepilogo confronta la media dei risvegli della notte dopo con quella di tutte le notti ("campione piccolo" sotto 5). Si capisce:
- **cosa**: `pisolino`, `notte`, `cacca`, `pasto`/`pappa`/`svezzamento`, `allattamento`/`poppata`; `allattato` insieme a notte/pisolino = almeno un risveglio con allattamento; altre parole libere cercano nelle **note del giorno** (da sole = ricerca nelle note; insieme a un'entità = filtro sul giorno);
- **durata**: `2 ore`, `90 minuti`, `1h30`, `un'ora e mezza`, `mezz'ora`, con `più di`/`oltre` (>), `almeno` (≥), `meno di`/`sotto` (<), `massimo`/`al massimo` (≤); senza parole = circa (±15 minuti). La durata è il **sonno effettivo** (tolti i risvegli);
- **risvegli**: `senza risvegli`, `3 risvegli`, `più di 3 risvegli`, `massimo 3 risvegli`, `con risvegli`;
- **quale pisolino**: `primo/secondo/terzo/quarto pisolino` (del giorno); **momento**: `mattina`, `pomeriggio`, `sera`;
- **quando**: `ieri`, `oggi`, `ultima settimana`, `ultimo mese`, `ultimi N giorni/mesi`; `ultima volta`/`ultimo` mostra solo il più recente (il riepilogo conta tutti);
- una frase con solo il periodo (es. `ieri`) mostra i riepiloghi dei giorni.
Non esiste una vera "chat" in linguaggio libero: richiederebbe un servizio AI esterno (costi e privacy). Per estendere il vocabolario modifica `parseQuery()`.

**Suggerimento pisolino** (indicativo, **mai bloccante**, nessuna notifica push): usa gli ultimi 7 giorni completi con almeno 2 pisolini; servono almeno 3 giorni, altrimenti mostra un avviso discreto. Calcola con la **mediana** (finestra di veglia tipica prima del pisolino n. K, tempo tipico dall'ultimo pisolino alla buonanotte, durata tipica durante un pisolino; di notte nessun suggerimento). Si disattiva in *Altro* (chiave locale `nanna_sugg_off`). In *Oggi* viene mostrato anche "Sveglio da …" con timer.

**Accesso (mantieni l'accesso)**: il login ha la casella **«Mantieni l'accesso su questo telefono»**, attiva di default. Prima di `signInWithEmailAndPassword` l'app chiama `setPersistence`: `browserLocalPersistence` se attiva (si resta dentro anche dopo aver chiuso l'app, fino a «Esci»), `browserSessionPersistence` se spenta. La scelta è in `localStorage` (`nanna_remember`) e l'email dell'ultimo accesso è precompilata (`nanna_last_email`). All'avvio l'app chiede `navigator.storage.persist()`. «Esci» in *Altro* chiede conferma. Non salvare mai la password nel codice o in `localStorage`.

**Pisolini spezzati** (1.3.1): fino alla 1.2.0 un risveglio durante il pisolino si registrava **staccando il pisolino e riattaccandone uno nuovo**, quindi nei dati vecchi un pisolino reale è spesso 2-3 pisolini separati da una pausa breve (con `wakes` vuoto). Lo strumento in *Altro → 🧩 Cerca pisolini da unire* li trova (pisolini terminati e consecutivi, con tra la fine di uno e l'inizio del successivo al massimo N minuti: 10/20/30/45/60, predefinito 30), mostra l'anteprima con orari, sonno e risvegli risultanti e ha una casella per ogni gruppo. Alla conferma: scarica in automatico un backup JSON, aggiorna il **primo** pisolino del gruppo (`end` = fine dell'ultimo, `wakes` = risvegli già presenti + le pause come nuovi risvegli con `fed: false`) ed **elimina** gli altri; compare **ANNULLA** per 7 secondi (ripristina gli originali, con nuovi ID per quelli eliminati). Il sonno effettivo totale resta identico, cambiano il numero di pisolini e i risvegli. Un pisolino già chiuso "da sveglio" (ultimo risveglio con `end: null`) diventa un risveglio vero che finisce dove inizia il pezzo successivo. Non cancella né modifica notti, contatori, note e impostazioni. È stato verificato che ripetendo la ricerca dopo l'unione non restano gruppi.

**Altro**: nome del bambino, interruttore suggerimenti, account (esci), **pisolini spezzati**, questo documento (copia/leggi), backup JSON di tutti i dati, release note.

## 8. Regole di sicurezza (Firestore)

`firestore.rules` consente lettura e scrittura solo se `request.auth.token.email` è una delle due email della famiglia (in minuscolo). Le regole valgono per tutte le raccolte, quindi nuove raccolte sono già protette. Non usare mai regole aperte (`allow read, write: if true`). Gli utenti sono creati a mano nella console Firebase (nessuna registrazione dall'app).

## 9. Come provare le modifiche

- Senza Firebase: aprire `index.html` da un piccolo server locale (es. `python -m http.server`) e usare la modalità prova. Per riempire dati di prova si può scrivere in `localStorage['nanna_demo_v1']` un oggetto `{ sleeps: {id: {...}}, events: {...}, notes: {...}, settings: {...} }` con la struttura della sezione 5. Conviene generare **60 giorni** di dati con risvegli che diminuiscono nel tempo, per vedere bene grafici, mese, serie e ricerca.
- Per provare il login senza un vero progetto Firebase si possono simulare i tre moduli `firebase-app.js`, `firebase-auth.js`, `firebase-firestore.js` (es. con Playwright `route` su `https://www.gstatic.com/**`) e mettere in `config.js` valori finti.
- Per provare il tasto indietro: con Playwright `page.go_back()` (dopo `page.goto`, l'ultimo "indietro" da *Oggi* porta a `about:blank`).
- Controllo sintassi: `node --check app.js` (copiando prima il file con estensione `.mjs`).
- Per la ricerca confronta i conteggi dell'app con un calcolo indipendente sui dati di prova (è stato fatto per pisolini per durata/risvegli/ordine/periodo, notti, eventi e note: tutti coincidenti).
- Verificare sempre: notte con più risvegli (anche molto ravvicinati), notte senza risvegli, notte chiusa durante un risveglio, notte in corso, **pisolino in corso e pisolino con risvegli**, **pisolini vecchi senza `wakes`**, app **senza alcun dato**, giorno e settimana senza dati, nota vuota, tema notturno, login con casella attiva e spenta, tasto indietro (finestra, tab, uscita).

## 10. Idee in coda (non ancora fatte)

- Collegamenti rapidi dall'icona dell'app (pressione prolungata: *Inizia pisolino*, *Inizia notte*).
- Pulsante "Condividi recap" (testo del giorno o della settimana, per il pediatra).
- Nel dettaglio notte: confronto con la media delle ultime notti.
- Indicazione di chi ha registrato ogni voce (campo `by` già salvato).
- Diario dello svezzamento (alimenti introdotti) e, in seguito, peso e altezza.
- Correlazioni nelle statistiche (es. durata dei pisolini del giorno e risvegli della notte).
- Notifiche vere (richiedono più infrastruttura: valutare prima se servono davvero).

## 11. Storico versioni

- **1.3.1**: strumento «Pisolini spezzati» in *Altro* per unire i pisolini che prima venivano staccati e riattaccati (anteprima, backup automatico, annulla).
- **1.3.0**: tasto indietro del telefono; sezione *Statistiche* con 6 viste (Settimana, Mese, Andamenti, Ritmo, Notti, Obiettivi); obiettivi con semaforo (notte max 3 risvegli, pisolini senza risvegli, modificabili); risvegli anche nei pisolini; sezione *Cerca*; menu a 5 voci.
- **1.2.0**: dettaglio della notte con grafico (sonno, risvegli numerati, allattamenti), riepilogo, lista dei risvegli, navigazione tra le notti; pulsante «Vedi la notte finora» durante la notte; include la 1.1.1.
- **1.1.1**: «Mantieni l'accesso» nel login (attivo di default), email ricordata, richiesta di archiviazione persistente, conferma su «Esci».
- **1.1.0**: note del giorno; suggerimento non vincolante sul prossimo pisolino; "Sveglio da…" in Oggi; documento per l'assistente integrato nell'app.
- **1.0.0**: prima versione: pisolini, notte con risvegli e allattamento, contatori allattamento/pasto/cacche, recap giornaliero e settimanale, modifica manuale, login famiglia, modalità prova, backup.
