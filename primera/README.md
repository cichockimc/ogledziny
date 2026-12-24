# Primera P10 – podgląd modelu

Roboczy model 3D: Nissan Primera 2.0 D sedan (P10), 1992, bordowy metalik, stalowe felgi z kołpakami,
czarne zderzaki i lusterka, czarne tablice WSY 521A (wzór 1976).

Strona: https://cichockimc.github.io/ogledziny/primera/

Bryła jest zbudowana od zera kodem, bez gotowego modelu. Wymiary główne są katalogowe
(4400 × 1700 × 1390 mm, rozstaw osi 2550, rozstaw kół 1470/1460), a linie nadwozia odczytane
z czterorzutowego rysunku wymiarowego. Detale wykończenia są nakładane przez Three.js podczas ładowania modelu.

Przycisk „Miejsce kierowcy” (albo adres z `#kierowca`) przenosi do środka; wraca się przyciskiem
„Na zewnątrz”, klawiszem Esc albo cofnięciem w przeglądarce. „Lab” prowadzi na https://lab.cichocki.co.uk/, skąd jest link z powrotem.

## Oświetlenie

Przycisk z symbolem lampy lub dotknięcie lewej manetki przełącza kolejno światła
wyłączone, pozycyjne i mijania. Pozycyjne włączają podświetlenie wskaźników,
konsoli i tylnej tablicy. Mijania dodają światło reflektorów na podłożu.
Przycisk z księżycem przełącza dzień i noc niezależnie od świateł.
Przejście między kabiną i widokiem nadwozia zachowuje oba ustawienia.

Przykładowe widoki po otwarciu strony

- [Dzień, światła wyłączone](./?pitch=-.41#kierowca)
- [Noc, światła pozycyjne](./?night&lights=1&pitch=-.41#kierowca)
- [Noc, światła mijania](./?night&lights=2&pitch=-.41#kierowca)

Barwa podświetlenia jest przybliżona. Punktem odniesienia jest zdjęcie zestawu wskaźników
w [katalogu Nissana z 1990 r., s. 20](https://autocatalogarchive.com/wp-content/uploads/2017/07/Nissan-Primera-1990-NL.pdf#page=20).
Wiązki świateł mijania na podłożu to symulacja wizualna.

## Co zostało sprawdzone

Model był porównywany z rysunkiem po każdym etapie pracy. Kryterium: średnio do 8 mm i 95% punktów
do 20 mm dla obrysów, do 15 mm dla pojedynczych linii.

| Obrys | średnio | 95% punktów | najwięcej |
|---|---|---|---|
| z boku | 4,5 mm | 12 mm | 39 mm |
| z góry | 5,8 mm | 16 mm | 38 mm |
| z przodu | 4,5 mm | 12 mm | 20 mm |
| z tyłu | 5,6 mm | 16 mm | 28 mm |

| Linie i detale | pozycji | średnio | najwięcej |
|---|---|---|---|
| szyby, słupki, drzwi | 53 | 2,4 mm | 10 mm |
| przód: lampy, atrapa, zderzak | 32 | 4,4 mm | 12 mm |
| tył: lampy, klapa, zderzak | 31 | 3,0 mm | 12 mm |
| koła, nadkola, detale boczne | 34 | 3,2 mm | 14 mm |

Surowe wyniki są w `pomiary/`. Ograniczenia tego sprawdzenia:

- Tabele porównują model z tym samym rysunkiem, z którego brane były wymiary. Sprawdzają wykonanie,
  nie sam rysunek.
- Rzuty rysunku nie zgadzają się ze sobą co do 1–4% (każdy jest osobno skalowany do wymiarów
  katalogowych), a lewa i prawa strona różnią się o 6–9 mm. Dokładniej niż ok. 20 mm rysunek nie pozwala.
- Największe odchyłki obrysów wypadają na lusterkach (rzuty z góry, przodu i tyłu) i przy styku opon
  z podłożem (rzut z boku).
- Rozstaw osi jest katalogowy (2550 mm); z rysunku wychodzi 2563 mm.
- Wnętrze jest poglądowe: układ deski według zdjęć P10, wymiary i opisy zegarów nie są mierzone.
- Bazowy GLB ma umowne kołpaki. Na stronie zastępuje je wariant ze zdjęcia LX.
- Strona była sprawdzana w Chrome na komputerze i w oknie o rozmiarze telefonu, nie na fizycznym telefonie.

## Pliki

- `index.html`, `viewer.js`, `primera.glb` – gotowa strona (three.js w paczce, model z kompresją Meshopt)
- `src/build.py` – generator modelu (Blender jako moduł Pythona, `pip install bpy`)
- `src/plate.py` – tekstura tablicy rejestracyjnej (cairo)
- `src/deska.py` – tekstury zegarów i konsoli (cairo)
- `src/viewer.js`, `src/index.dev.html` – źródło strony
- `src/shot.cjs` – zrzuty kontrolne w headless Chrome, `src/klik.cjs` – test przycisków
- `src/measure.py`, `src/overlay.py`, `src/probe.py`, `src/table5.py`…`table8.py`, `src/check_grid.py` –
  pomiary względem rysunku. Wymagają pliku `ref/rysunek.jpg`, którego nie ma w repozytorium
  (rysunek nie jest mój).
- `pomiary/` – wyniki pomiarów

## Budowanie

```
cd src
pip install bpy scipy cairocffi pillow
python3 plate.py out
python3 deska.py out
python3 build.py out/primera_raw.glb
npm install
npm run build
npx gltf-transform meshopt out/primera_raw.glb ../primera.glb
```

`?dbg&view=fl|rr|side|front|rear|top|plate|wheel` wyłącza pętlę renderowania i ustawia kamerę (do zrzutów).
`?cam=x,y,z&tgt=x,y,z` ustawia dowolne zbliżenie.

## Szczegóły modelu w przeglądarce

`src/parts.js` udostępnia siatki parametryczne i tekstury. `src/front.js`, `src/rear.js`
i `src/finish.js` korzystają z krawędzi lamp i punktów mocowania w bazowym GLB.
Wygenerowane detale są częścią strony. Sam eksport z Blendera zawiera bazowy model.
Tryb pomiaru sylwetki (`?sil`) pozostaje przy geometrii pierwotnej.

Wzorzec nadwozia to [sedan z 1991 r.](https://archive.classiccar-auctions.com/en/nissan-primera-2-0-lx-1991/).
Kształt oznaczenia 2.0 D jest przybliżony. Test wizualny po przebudowie powinien objąć oba
narożniki, lampy na wprost i przejście między widokiem kierowcy a obrotem samochodu.

`src/studio.js` generuje liniową panoramę HDR z panelami rozpraszającymi. `src/ground.js` tworzy podłoże oraz cienie pod nadwoziem i oponami. Materiały lakieru i tworzyw są w `src/coatings.js`. Parametr `?room` nadal pozwala porównać odbicia.

`src/wheels.js` i `src/tyre.js` tworzą komplet kół. Punktem odniesienia dla 12 otworów kołpaka jest zdjęcie nr 16 sedana LX. Nie ma potwierdzenia wzoru dla tego konkretnego diesla.

`src/body.js` koryguje odbicia na blasze i tworzy obudowy lusterek. `src/glass.js` dopasowuje wycieraczki, uszczelki i ogrzewanie do powierzchni szyb. `src/doors.js` odpowiada za klamki, zamki i pozostałe detale poszycia.

`src/dash.js`, `src/cabin.js`, `src/console.js` i `src/seats.js` tworzą wyposażenie kabiny. W tej wersji 2.0 D po prawej stronie prędkościomierza jest analogowy zegar Quartz. Pokazuje lokalną godzinę urządzenia i odświeża się co minutę. Wzór tapicerki i detale wyposażenia są przybliżone. `src/mirrors.js` generuje trzy odbicia z geometrii sceny przy pierwszym wejściu za kierownicę i odświeża je po zmianie oświetlenia studia. Obrót głowy i zoom nie przesuwają oczu, więc ponowne renderowanie lusterek w każdej klatce jest zbędne.

### Zestaw wskaźników 2.0 D

Układ pionowych wskaźników po lewej i położenie kontrolek opierają się na
[zdjęciu zegarów 2.0 D CD20 z 1992 r.](https://www.desguacesvinagre.com/piezas-vehiculos/18148-cuadro_instrumentos_nissan_primera_2_0_d_cd20_4p.html).
Przebieg 148 206,0 km i wyzerowany licznik dzienny są elementami modelu.
Symbole ostrzegawcze i trzpienie nie są interaktywne. Podświetlenie tarcz
włącza się ze światłami pozycyjnymi. [Porównanie](pomiary/P10-A.webp).

### Tył sedana

W podglądzie 3D tylne lampy mają osobne sekcje po obu stronach szczeliny klapy.
Profil kloszy, obrzeża i wnęka tablicy powstały z pomocą zdjęć [tyłu sedana LX](https://archive.classiccar-auctions.com/wp-content/uploads/img/2023/2023-2159/2023-2159-16.jpg)
oraz [wersji 2.0 D](https://auta5p.eu/katalog/nissan/primera_06a.jpg).
Położenie zamka i kształt emblematów są oszacowane ze zdjęć.
[Porównanie](pomiary/P10-B.webp).

### Konsola i deska

Wzorem były zdjęcia [deski](https://archive.classiccar-auctions.com/wp-content/uploads/img/2023/2023-2159/2023-2159-25.jpg)
i [konsoli](https://archive.classiccar-auctions.com/wp-content/uploads/img/2023/2023-2159/2023-2159-26.jpg)
europejskiego LX z 1991 r. Model zachowuje ręczną skrzynię biegów i dotychczasową
częstotliwość na wyświetlaczu. Radio kasetowe, przyciski i panel ogrzewania
są wizualną rekonstrukcją. Wyposażenie konkretnego egzemplarza 2.0 D mogło się różnić.
[Porównanie](pomiary/P10-C.webp).
