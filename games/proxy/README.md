# PROXY

Besplatna tekstualna igra zagonetki u simuliranom terminalu: 11 nivoa, tri kraja, srpski i engleski. Sve je simulirano i nijedna komanda ne pravi mrežni zahtev.

```bash
npm install
npm run dev       # razvoj
npm test          # testovi, uključujući prolazak kroz sve nivoe i krajeve
npm run build     # dist/, statički fajlovi sa offline podrškom (PWA)
npm run preview   # pregled builda
```

`dist/` može da se postavi na bilo koji statički hosting. Offline rad traži HTTPS ili `localhost`.

## Raspored

| Folder | Sadržaj |
| --- | --- |
| `src/shell` | parser, izvršavanje, virtuelni fajl sistem, mreža, SQL |
| `src/commands` | jedan fajl po komandi |
| `src/engine` | nivoi, hintovi, poeni, krajevi, čuvanje |
| `src/ui` | terminal, čet, meni i dijalozi |
| `src/content` | nivoi i tekstovi (JSON) |

## Novi nivo

Dodaj `src/content/levels/12.json` po tipu `Level` iz `src/types.ts`. Nivo se učitava sam i nasleđuje svet iz prethodnog. Komanda koja još ne postoji je nov fajl u `src/commands` uz `man` i `explain` tekst u `src/content/i18n`.

Odluke koje specifikacija ne pokriva su u `DECISIONS.md`.
