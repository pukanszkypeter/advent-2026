# Advent calendar 2026

24 doors, one unlocks each day of December 2026 (Hungarian time). The UI is in Hungarian.
Photos and texts are committed only in encrypted form: AES-256-GCM, with the key derived
from a passphrase (PBKDF2-SHA256, 600,000 iterations).

## Content

1. Photos: `content/photos/01.jpg`, `02.heic`, ... `24.jpg` (the file name is the day number).
2. Texts: `content/calendar.json` (`title`, `text` and optional photo `date` as `YYYY-MM-DD` per day; `passphraseHint` is **public**).
3. `npm run build` (Node 20+). Asks for the passphrase (min. 12 characters, case-insensitive).

To add content later: edit, `npm run build`, commit, push.
`content/` is not in git, so **back it up yourself**.

## Local preview

    npm run preview

- http://localhost:8000/?day=24 behaves like December 24 (all doors unlocked)
- http://localhost:8000/?day=0 behaves like the day before December (all doors locked)

`?day=` works on localhost only.

The Advent wreath above the doors lights one candle on November 29 and one more on December 6, 13 and 20.

## Publishing (GitHub Pages)

    npm run build
    git init -b main
    git add .
    git status        # content/ and personal photos must NOT be listed
    git commit -m "Add advent calendar 2026"
    gh repo create advent-2026 --public --source=. --push

On GitHub: Settings -> Pages -> Deploy from a branch -> `main` / `(root)`.
URL: https://pukanszkypeter.github.io/advent-2026/

## iPhone / iPad

Open in Safari -> Share -> Add to Home Screen. The home screen app may ask for the
passphrase once more, then remembers it.

## Limitations

The daily lock runs in the browser, so changing the device clock bypasses it.
Anyone who knows the passphrase can technically decrypt every uploaded day.
