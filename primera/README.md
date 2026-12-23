# Primera P10 – podgląd modelu

Roboczy model 3D: Nissan Primera 2.0 D sedan (P10), 1990, bordowy metalik, stalowe felgi z kołpakami,
szare zderzaki i lusterka, czarne tablice WSY 521A (wzór 1976).

Strona: https://cichockimc.github.io/ogledziny/primera/

To pierwsza wersja poglądowa. Bryła jest zbudowana od zera kodem, bez gotowego modelu: proporcje są
z rysunku wymiarowego (4400 × 1700 × 1390 mm, rozstaw osi 2550, rozstaw kół 1470/1460), a kształt blach
i detale są uproszczone. Znaczki nie mają logo.

## Pliki

- `index.html`, `viewer.js`, `primera.glb` – gotowa strona (three.js w paczce, model z kompresją Meshopt)
- `src/build.py` – generator modelu (Blender jako moduł Pythona, `pip install bpy`)
- `src/plate.py` – tekstura tablicy rejestracyjnej (cairo)
- `src/viewer.js`, `src/index.dev.html` – źródło strony
- `src/shot.cjs` – zrzuty kontrolne w headless Chrome

## Budowanie

```
cd src
pip install bpy scipy cairocffi pillow
python3 plate.py out
python3 build.py out/primera_raw.glb
npm install
npx esbuild viewer.js --bundle --format=esm --minify --outfile=../viewer.js
npx gltf-transform meshopt out/primera_raw.glb ../primera.glb
```

`?dbg&view=fl|rr|side|front|rear|top|plate|wheel` wyłącza pętlę renderowania i ustawia kamerę (do zrzutów).
