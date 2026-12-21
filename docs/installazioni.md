# Configurazione delle installazioni

Fase 2 del [piano multiaziendale](architettura-multiaziendale.md). Una distribuzione carica un solo profilo installation.json al momento della build. Il browser non seleziona la connessione.

| kind | Funzione |
| --- | --- |
| legacy | Profilo esplicito nella radice del repository per l'installazione esistente. Mantiene i comportamenti storici. Non usarlo per preparare un cliente. |
| company | Un solo ambiente operativo e un progetto Supabase dedicato. Profilo storico per Supabase dedicato. |
| central | scripts/central.json, at_central, schema central. Console di verifica in sola lettura. Le API aziendali sono escluse. |
| development | scripts/collaudo.json, at_development, schema development. Solo engineering. |

## Cloud consolidato · 16 dicembre 2026

Tre progetti Vercel distinti usano Supabase Auth di second-brain e tre ruoli PostgreSQL. Il Personale usa at_personal su public. Le sessioni dei tre domini sono distinte. Il vecchio database Supabase agentic-tailor-collaudo è sospeso. L'applicazione Vercel omonima resta attiva.

Il profilo legacy personale su Vercel usa il pooler Supabase in modalità session (porta 5432), con al massimo una connessione PostgreSQL per istanza serverless e chiusura delle connessioni inattive dopo 5 secondi. Non forzare la modalità transaction (porta 6543) senza verificare l'intero flusso autenticato. Central e development mantengono la porta 5432 e la modalità sessione.

Per central e development usare il pooler di sessione sulla porta 5432 e il ruolo specifico del profilo. Le credenziali operative non eseguono migrazioni. Usare il profilo central con il parametro -Profile central di scripts/prepare-collaudo.ps1, il profilo development con -Profile collaudo. Controllare sempre che il progetto Vercel coincida con quello nel manifesto prima di distribuire.

Prima del prossimo rilascio del Personale da Git integrare la gestione del certificato della build personale verificata. Non riutilizzare i pacchetti di collaudo per il Personale.

## Profilo aziendale

Nel profilo indicare id dell'installazione, client applicativo, project Supabase, host del pooler e vercel (ID progetto). I valori di client supportati in questa fase sono engineering, dentist e writer. Il codice non crea ancora identificativi Sigma o Ortofrutta.

Configurare nell'hosting CLIENT_ID uguale a client, AUTH_REQUIRE_LOGIN=true, ADMIN_EMAIL, NEXT_PUBLIC_SUPABASE_URL del progetto, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY e DATABASE_URL segreta del relativo pooler. Usare il database postgres e la porta 6543 o 5432. Non impostare SECOND_BRAIN_DATABASE_URL o SECOND_BRAIN_SAME_DATABASE=true. Il controllo confronta VERCEL_PROJECT_ID quando disponibile. Verificare anche la destinazione prima di pubblicare.

Il proxy e il pool applicano la configurazione lato server. Il pool imposta verify-full con database/supabase-ca.crt e scarta gli override nella query della URL. Un errore non abilita l'archivio locale. Il profilo attuale supporta il pooler Supabase. L'adattamento a PostgreSQL aziendale locale resta futuro.

## Installer Windows per aziende · prototipo locale di collaudo

Requisiti approvati il 21 dicembre 2026: il consulente accede alla console Vercel con il proprio account amministratore e da lì avvia un installer locale sul nuovo server Windows. L'installer usa la stessa identità, senza codici temporanei o password salvate in chiaro. Configura l'applicazione e il database aziendale isolato; non copia dati da BREDIG26 o dal Personale. L'amministratore dell'azienda accede solo alla propria installazione.

Il registro centrale distingue `pending`, `active` e `inactive`. Una nuova installazione parte in attesa; diventa attiva solo dopo il completamento e la verifica dell'installazione. Se risultano attivi più server per la stessa azienda, la console mostra un'anomalia: il consulente disattiva manualmente quelli non necessari. Non si applica un vincolo che disattivi server in automatico. La sospensione temporanea e la disattivazione permanente restano operazioni distinte.

La disinstallazione deve rimuovere soltanto l'applicazione e il suo database, mantenere PostgreSQL e gli altri servizi condivisi e registrare quell'installazione come `inactive`. La cancellazione del database richiede una conferma esplicita; l'operazione deve essere idempotente. Non eseguire `scripts/company-provision.ps1`: è uno script di collaudo preesistente, non l'installer.

Il prototipo non firmato in `scripts/company-installer-prototype.ps1` serve esclusivamente a provare installazione, accesso locale e rimozione su un PC di test. Il pacchetto ZIP è scaricabile da [agentic-tailor.vercel.app/downloads/installer-prototype-test.zip](https://agentic-tailor.vercel.app/downloads/installer-prototype-test.zip), con checksum SHA-256 nel file affiancato `.zip.sha256`. Il link è pubblico: non implementa ancora il flusso approvato dalla console Vercel, usa un registro simulato su loopback, un account locale temporaneo scelto durante il setup e il database fisso `AgenticTailor_InstallerTest`. Non contatta Vercel o Supabase, non importa dati e non è distribuibile ai clienti.

Per avviare il collaudo su Windows, aprire PowerShell come amministratore con lo stesso account Windows che userà l'app e l'eventuale disinstallazione, quindi eseguire dalla radice del repository:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\company-installer-prototype.ps1
```

Il primo avvio richiede la conferma `INSTALLERTEST`. Scarica Node.js 22.24.0 e, se non trova il servizio PostgreSQL 17 previsto e non rileva altre installazioni PostgreSQL, il relativo installer EDB; entrambi sono verificati con SHA-256 fissato. Il setup EDB resta interattivo: lasciare percorso predefinito e porta 5432 e annotare la password scelta per `postgres`. Lo script crea un database e un ruolo dedicati, salva i segreti applicativi con DPAPI per l'utente Windows corrente e avvia l'app solo su `127.0.0.1:4313`; il registro simulato ascolta solo su `127.0.0.1:4320`. L'email e la password richieste sono credenziali locali di prova, non quelle del consulente. Per riavviare il prototipo, sempre come lo stesso utente, usare `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\AgenticTailor\InstallerPrototype\Avvia-Test.ps1"`.

Per rimuovere l'app e solo il database/ruolo di test, aprire PowerShell come amministratore con lo stesso account Windows, inserire la password di `postgres` quando richiesta e confermare la frase richiesta:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\company-installer-prototype.ps1 -Uninstall
```

L'uninstaller marca inattivo il registro simulato, verifica i processi prima di fermarli, rimuove le sole risorse PostgreSQL di test e lascia installato PostgreSQL. Non eseguirlo su dati reali.

Stato implementato: migrazione centrale additiva `scripts/central-006.sql`, avviso di server attivi duplicati nella console, disattivazione manuale e API autenticate per elencare aziende e registrare/attivare/disattivare installazioni. Le API verificano la sessione amministrativa e sono idempotenti sui retry. La migrazione non è stata applicata e le API non sono state collaudate contro un database. La console contiene ancora il collegamento legacy tramite codice; non usarlo per nuove installazioni. Il collaudo locale non deve collegarsi al registro centrale di produzione.

## Procedura per il collaudo

1. Eseguire npm.cmd test e il controllo TypeScript senza emissione. Lasciare invariati i file .env e .vercel della radice.
2. In PowerShell 7 eseguire scripts/prepare-collaudo.ps1 -Destination <nuova-cartella-esterna>. Lo script seleziona gli asset e copia il profilo, senza riscrivere il codice. Recupera la CA pubblica con hash verificato.
3. Controllare installation.json nel pacchetto, assenza di dati privati e destinazione indicata nella [fase 1](../HANDOFF.md). Distribuire dalla cartella esterna solo con team e progetto di collaudo espliciti. Evitare push su main.
4. Provare accesso, lettura dello stato engineering, rifiuto di personal e accesso anonimo negato. Un 503 richiede la verifica del profilo e delle variabili del solo collaudo.

## Primo avvio

Il registro aziendale conserva le migrazioni numerate. Solo se non esistono ancora tailor_demo_state e versioni registrate, nella transazione di inizializzazione si scarta lo stato sintetico personal della 012 con corrispondenza esatta. Nessuna pulizia dei database preesistenti. Non avviare seed storici. Per un test su PostgreSQL vuoto predisporre i ruoli anon e authenticated senza login richiesti dalle migrazioni Supabase.
