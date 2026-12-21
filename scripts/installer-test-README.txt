Agentic Tailor - prototipo installer Windows per collaudo isolato

Questo pacchetto non installa Sigma e non si collega a Vercel, Supabase o a
registri aziendali. Usa un registro simulato locale e un database dedicato.
Non usarlo in produzione o su un PC con dati aziendali.

1. Estrai l'intero ZIP in una cartella locale.
2. Apri PowerShell come amministratore con il tuo normale account Windows.
3. Dalla cartella estratta esegui:

   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\company-installer-prototype.ps1

4. Conferma digitando INSTALLERTEST. Se richiesto, completa il wizard PostgreSQL
   con percorso predefinito e porta 5432 e annota la password di postgres.
5. Scegli un'email e una password temporanee per il login locale di test.
   L'app si apre su http://127.0.0.1:4313/.

Per rimuovere app e database test, usa lo stesso account Windows e una console
amministrativa dalla cartella estratta:

   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\company-installer-prototype.ps1 -Uninstall

La rimozione richiede conferma esplicita e la password locale di postgres.
PostgreSQL resta installato.
