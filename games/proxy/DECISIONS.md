# Odluke koje brief ne pokriva

## Arhitektura i podaci

- **Bez Preact-a.** Čet i meni su dovoljno mali za obične DOM funkcije (`src/ui/dom.ts`).
- **Font se isporučuje uz igru** (IBM Plex Mono iz paketa `@fontsource`), a ne sa Google Fonts. Tako igra radi offline i ne šalje zahteve trećoj strani (fiksna odluka 4).
- **Generisani sadržaj.** `auth.log`, `izvod.csv` i baza su prevelike za JSON, pa fajl ima polje `gen`, a mašina `db` sa imenom generatora iz `src/engine/generators.ts`. Svi koriste fiksan seed.
- **Dvojezični fajlovi.** `content` fajla i telo HTTP rute mogu da budu `string` ili `{sr, en}`. Imena fajlova, foldera i lozinke su isti na oba jezika.
- **Dodaci modelu nivoa:** `clock`, `domains`, `discoveries` (tekst u izlazu koji pravi belešku), `outro`, `endings`, `nudge` i `hint1Done` po koraku, uslovi `scan`, `http`, `script`, `any` i `all`. `lesson` ima tri dela jer kartica ima tri dela. `{{nick}}` se menja igračevim nadimkom.
- **Snimak na početku svakog nivoa.** Koriste ga `reset` i izbor nivoa. Povratak na rešen nivo zato ne kvari kasnije nivoe.

## Pravila igre

- **Cilj završava nivo** i kad je igrač preskočio neki međukorak. Neurađeni koraci se tada tiho označe kao završeni.
- **Plaćeni hintovi ostaju plaćeni** posle `reset` i ponovnog igranja, inače bi se poeni za nivo bez hinta mogli dobiti naknadno. Isti stepen se naplaćuje jednom.
- **Besplatan prvi stepen se računa kao hint** za bonus od 200 poena („bez ijednog hinta“).
- **Rang „Učenje“** ostaje do kraja igre ako je režim bio uključen makar jednom.
- **Kraj se računa pri slanju dokaza**, po svemu što je do tada stiglo na server. Otisak zato mora da stigne pre arhive ili zajedno sa njom. Dokazi se prepoznaju po sadržaju, ne po imenu fajla. Priznaje se otisak arhive ili `.gpg` fajla, a mora i da se poklapa.
- **Slanje fajla bez dokaza** na Perićkin server ne završava igru, nego daje poruku.
- **Finale ima šest koraka** (uputstvo, prikupljanje, pakovanje, otisak, šifrovanje, slanje), jer ih brief ne navodi u tabeli.
- **`auth.log` i tri provere.** Tri prijave `d.ilic` padaju 19, 33 i 47 sekundi posle prve igračeve prijave, pa ih je uvek tačno 14.

## Komande

- **Dodate su `bash` (nivo 5) i `chmod` (nivo 9).** Brief ih koristi u rešenjima, a nema ih u tabeli. `grep` ima `-A`, `-E`, a `gpg` ima `-o`.
- **`ssh` pita `ana@10.0.9.14's password:`** kao pravi klijent. `login` pita `Password:`.
- **`mysql` sa preusmerenim izlazom** daje kolone razdvojene tabom, kao pravi klijent. Na ekranu je ASCII tabela.
- **Poređenje teksta u SQL-u** ne razlikuje velika slova ni dijakritike (kao `utf8mb4_general_ci`), pa radi i `'Ana Kovac'`.
- **`sleep`** prima najviše 3600 sekundi.
- **Ispis duži od 1000 redova** prikazuje poslednjih 1000 uz napomenu.

## Interfejs

- **Klik na komandu** u hintu, četu ili istoriji je ubacuje u unos i mišem, ne samo dugim pritiskom.
- **Tab u praznom redu** pomera fokus, da tastatura ne ostane zarobljena u terminalu.
- **SQL tabele na uskom ekranu** smanjuju slova do 11 px ako tako staju bez preloma.
- **Podrazumevani jezik je srpski.** Prekidač je na početnom ekranu.
