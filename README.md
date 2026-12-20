# Oględziny

Gra 3D na telefon: garaż, jedno auto, sześć ukrytych usterek. Chodzisz wokół samochodu, otwierasz maskę, drzwi i tył, zaglądasz pod spód. Każda znaleziona usterka zbija cenę.

Strona: https://cichockimc.github.io/ogledziny/

## Sterowanie

- Telefon: lewy kciuk chodzi, prawy się rozgląda, stuknięcie w auto otwiera element albo zaznacza usterkę. Przycisk „Kucnij” pozwala zajrzeć pod auto.
- Komputer: WASD, przeciąganie myszą, klik, `C` kuca.

## Budowanie

```
npm install
npm run build     # src/ -> game.js
npm run serve     # http://localhost:8765
```

`?dbg&faults=all` włącza tryb testowy bez pętli renderowania (używa go `tools/shot.py`).

## Model auta

„Car Concept”, © 2024 Darmstadt Graphics Group GmbH, autor Eric Chadwick, licencja [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Źródło: [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept). Model powstał na bazie „Free Concept Car 004” autora Unity Fan (CC0).

Zmiany względem oryginału: tekstury zmniejszone do 1024 px i zapisane jako WebP, kompresja Meshopt, usunięte logotypy Khronos i 3D Commerce, własna tablica rejestracyjna, szyby bez transmisji, dodane usterki. Siatka nie była upraszczana.

Reszta (garaż, usterki, kod) jest napisana od zera na three.js (MIT). Ceny i usterki są zmyślone.
