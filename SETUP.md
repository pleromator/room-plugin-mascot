# Sync Cloudroom su un altro PC

Link setup condiviso (secret-free):

**https://www.cloudroom.dev/setup/W_yFYYTP93vRJmMyXvIalA**

## Sul nuovo PC

1. Installa Cloudroom e accedi con lo stesso account Cloudroom.
2. Apri un thread e scrivi:

   ```text
   Configura Cloudroom usando https://www.cloudroom.dev/setup/W_yFYYTP93vRJmMyXvIalA
   ```

   Oppure, da terminale:

   ```sh
   room-cli setup apply "https://www.cloudroom.dev/setup/W_yFYYTP93vRJmMyXvIalA"
   ```

   Su Windows: `room-cli setup apply "https://www.cloudroom.dev/setup/W_yFYYTP93vRJmMyXvIalA"`.
3. Conferma con **Apply** nella finestra che appare in Cloudroom.

## Cosa viene sincronizzato

- Impostazioni generali, preferenze UI, sidebar, modelli e scorciatoie
- Tema attivo **Ambra CRT** e tema **Matrix** (inclusi nel plugin Cockpit)
- Plugin e relative impostazioni (es. Otto con seed `Otto`)
- Script ambiente Cloud, thread access e nomi delle chiavi richieste

Plugin personali installati dai repo pubblici:

- https://github.com/pleromator/room-plugin-arsenal
- https://github.com/pleromator/room-plugin-blackbox
- https://github.com/pleromator/room-plugin-cockpit
- https://github.com/pleromator/room-plugin-mascot
- https://github.com/pleromator/room-plugin-recon
- https://github.com/pleromator/room-plugin-scope

## Cosa non viene copiato

- Login personali degli agenti (Codex, Claude Code, ecc.)
- Valori di API key e segreti
- File locali dei progetti

## Aggiornare il setup

Il link scade dopo 30 giorni dall'ultimo aggiornamento. Per rinnovarlo e aggiornarlo con le impostazioni attuali, sul PC sorgente:

```sh
room-cli setup share
```

Per aggiornare i plugin personali dopo una modifica al monorepo:

```sh
git push origin main
./publish-public.sh
room-cli plugin update --all --yes
```

Poi rigenera il link con `room-cli setup share`.
