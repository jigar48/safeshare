# Safeshare

[![Test and publish](https://github.com/jigar48/safeshare/actions/workflows/site.yml/badge.svg)](https://github.com/jigar48/safeshare/actions/workflows/site.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-16181d)](LICENSE)

Built by **Jigar Prajapati** | [Portfolio](https://jigar48.github.io/automatewithjigar) | [LinkedIn](https://www.linkedin.com/in/buildaiwith-jigar-prajapati/)

**Hide what's private. Share the rest.** Drop in a photo, a scan or a PDF. AI running on your own device finds the private parts and covers them before you share the file. The file never leaves the device.

### [Try it: jigar48.github.io/safeshare](https://jigar48.github.io/safeshare/)

[![Boxes appear on a desk photo, a missed signature is covered by hand, and everything turns solid black](docs/demo.gif)](docs/safeshare-demo.mp4)

**[Watch the full demo (82 seconds, with music)](docs/safeshare-demo.mp4).** The app is recorded at real speed; the preview above is sped up.

## What it finds

| | How |
|---|---|
| Faces, including small ones in the background | A face model |
| Names, addresses, phone numbers, emails, birth dates | A text-reading model, then plain code: patterns, labels and name lists |
| Card, bank and ID numbers | The same, with check digits where the number has them |
| QR codes and barcodes | A barcode reader |

**Signatures and car number plates are left out.** I found no real examples with a license that let me test them properly, so I can't say how well they would work. The app reminds you to look for them, and you can cover them by hand.

## Measured results

**It found 424 of 504 private details (84%)** in 122 pictures it had never seen. It missed 80 and drew 37 wrong boxes. This is the first and only run on this set ([full report with every mistake](reports/final.md)).

| Type | Private details | Found | Missed | Of those, partly covered | Wrongly covered |
|---|---|---|---|---|---|
| Faces | 62 | 53 (85%) | 9 | 2 | 19 |
| Names | 202 | 163 (81%) | 39 | 0 | 13 |
| Addresses | 48 | 43 (90%) | 5 | 5 | 0 |
| Phone numbers | 49 | 43 (88%) | 6 | 6 | 0 |
| Emails | 30 | 29 (97%) | 1 | 1 | 0 |
| Birth dates | 26 | 24 (92%) | 2 | 0 | 0 |
| Card, bank and ID numbers | 64 | 47 (73%) | 17 | 5 | 5 |
| QR codes and barcodes | 23 | 22 (96%) | 1 | 0 | 0 |
| **All** | **504** | **424 (84%)** | **80** | **19** | **37** |

| | |
|---|---|
| Pictures where every private detail was found | 59 of 108 |
| Pictures with nothing private, left alone | 11 of 14 |
| Ordinary words covered by mistake | 54 of 3,054 (1.8%) |
| Time per picture | 3.3 seconds in the middle, 7.9 at most, on a 4-core server processor |

<details><summary>Results by kind of picture</summary>

| Picture | Pictures | Found | Wrongly covered | Pictures with every detail found |
|---|---|---|---|---|
| Clean scans | 12 | 47 of 55 (85%) | 2 | 7 |
| Phone photos | 12 | 46 of 52 (88%) | 0 | 8 |
| Tilted | 12 | 51 of 61 (84%) | 3 | 6 |
| Dark | 12 | 49 of 56 (88%) | 9 | 7 |
| Blurry | 12 | 43 of 55 (78%) | 3 | 6 |
| Folded | 12 | 47 of 55 (85%) | 1 | 6 |
| Small text | 12 | 48 of 58 (83%) | 2 | 7 |
| Busy background | 12 | 49 of 56 (88%) | 2 | 7 |
| Several faces | 12 | 44 of 56 (79%) | 12 | 5 |
| Nothing private | 14 | nothing to find | 3 | - |

</details>

**On the pictures I tuned it with, it scored 99%** ([report](reports/tune.md)). The drop to 84% is the reason to keep a separate set. The usual misses:

- **Names on ID cards and passports**, where the label sits above the name in small print, or has a number instead of a word.
- **Driver licence and employee numbers** with no label it knows.
- **The "1-" before 1-800 numbers.** The rest of the number is covered, but a partly covered detail counts as missed.
- **First names alone**, such as a signature on a postcard, and names that are not on its lists.
- **Small, blurred or half-hidden faces.** In dark pictures it sometimes sees faces that aren't there.

I left these as they are. Fixing them after seeing the answers would make the 84% untrue for this version.

**How the test was made.** The documents are drawn by code, with invented details, so every answer is known. The document photos are simulated: tilt, shadow, blur, folds, noise and busy tables are added by code. The several-faces group uses 12 real photos whose faces were marked by Open Images annotators, plus three name badges I marked by hand. The answers were saved in the [commit before the run](https://github.com/jigar48/safeshare/commit/b462f37). A detail counts as found only when boxes cover at least 95% of its length, or 90% of a face or code. I wrote the test and the app, so real pictures may well score lower.

## Privacy

| Rule | How it is kept |
|---|---|
| Nothing is sent | There is no server, account or tracking. The AI models are served by the site itself. The page also tells the browser to block every other site |
| It is tested | A test sends all browser traffic through a recorder and fails if any request goes to another site or carries data ([`e2e/run.mjs`](e2e/run.mjs)) |
| Covered means gone | Solid blocks replace the pixels. The test opens the saved file and looks for the hidden text |
| PDFs are rebuilt | Each page is saved as a picture. Hidden text, links, notes and author names are left behind. The text can no longer be selected |
| Hidden photo data is removed | GPS location, camera details and comments are not copied |
| You decide | The app shows the covered copy and asks you to look before it saves |

GitHub hosts the page, so like any web host it can see that your browser loaded it. It never sees your file.

## How it works

```mermaid
flowchart LR
  A[Photo, scan or PDF] --> B[Drawn as pixels on your device]
  B --> C[Face model]
  B --> D[Text finder and reader]
  B --> E[QR and barcode reader]
  D --> F[Plain code: patterns, check digits, labels, names]
  C --> G[Boxes with reasons]
  E --> G
  F --> G
  G --> H[You check, add, move or remove]
  H --> I[New file with solid blocks]
```

After the first visit the site is kept on your device, so it also works without internet. The first visit downloads about 45 MB.

**Stack:** TypeScript, Vite, ONNX Runtime Web, ZXing, PDF.js, a web worker and a service worker. No framework and no paid service.

## Limits to know about

- **It misses things**, about one detail in six in my test. Look at the whole picture yourself before you share it.
- **Built for English and Latin letters.** Address patterns cover the US and UK. Names from anywhere can be missed when they are not on the name lists.
- **It does not understand meaning.** "My neighbour the dentist" can identify someone, and no box will appear.
- **Not covered automatically:** signatures, number plates, screens seen at an angle, tattoos, uniforms, places.
- **Damaged Data Matrix codes** are skipped, because the reader sees too many that aren't there.
- **Saved PDFs are pictures**, so they are larger and can't be searched.
- **Speed depends on the device.** I tested in Chromium on a computer and at phone size, not on a real phone, and not in Safari or Firefox.

## Run it yourself

You need Node 22.

```bash
git clone https://github.com/jigar48/safeshare.git
cd safeshare
npm install
npm run dev
```

Run the checks:

```bash
npm test                                  # the rules and check digits
npm run build && npm run test:browser     # privacy, saving, mouse, keyboard, phone and offline
```

Repeat the measurement, or make the video:

```bash
node bench/run.mjs final && node bench/score.mjs final --misses
node video/make.mjs
```

| Folder | Contents |
|---|---|
| `src` | The app. `src/detect` holds the AI steps and the rules |
| `tests`, `e2e` | Unit tests and browser tests |
| `bench` | The test pictures, their answers, and the code that draws and scores them |
| `reports` | The results, with every mistake listed |
| `video` | Video recorder, brand cards and music |

## Credits

Every person, address and number in the test documents is invented.

| | Made by | License |
|---|---|---|
| Text finder and reader, [PP-OCRv6 small](https://github.com/PaddlePaddle/PaddleOCR) | PaddlePaddle, ONNX files from [RapidOCR](https://github.com/RapidAI/RapidOCR) | Apache-2.0 |
| Face finder, [YuNet](https://github.com/ShiqiYu/libfacedetection.train) | Shiqi Yu and others | BSD-3-Clause |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | Microsoft | MIT |
| [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) and [zxing-cpp](https://github.com/zxing-cpp/zxing-cpp) | Ze-Zheng Wu, the ZXing-C++ authors | MIT, Apache-2.0 |
| [PDF.js](https://github.com/mozilla/pdf.js) | Mozilla | Apache-2.0 |
| Name and word lists | [zxcvbn](https://github.com/dropbox/zxcvbn), [Faker](https://github.com/faker-js/faker), [word-list](https://github.com/sindresorhus/word-list) | MIT |
| Hanken Grotesk, and the fonts in the test documents | [Fontsource](https://fontsource.org) packages | SIL OFL 1.1 |

The text reader was cut down to Latin letters ([`scripts/models.py`](scripts/models.py)). Its remaining weights are unchanged. The face model was trained by its authors on the WIDER Face pictures, which are not included here.

**Photos.** The real photos come from Open Images under CC BY 2.0, and the faces on the invented ID cards from paintings in the Metropolitan Museum of Art (CC0). Every title and photographer is listed in [`bench/photos/CREDITS.md`](bench/photos/CREDITS.md). The group photo sample is [Bedanga, Lee, Hans-Georg, and Lokesh](https://www.flickr.com/photos/posk/2736607511) by Art Poskanzer.

The music is original, composed by [`video/music.py`](video/music.py).

## Contact

Built by Jigar Prajapati. For questions or work, get in touch:

- Portfolio: [jigar48.github.io/automatewithjigar](https://jigar48.github.io/automatewithjigar)
- LinkedIn: [buildaiwith-jigar-prajapati](https://www.linkedin.com/in/buildaiwith-jigar-prajapati/)

## License

[MIT](LICENSE) for the code. Models, fonts and photos keep their own licenses, listed above. The full texts are in [`public/third-party.txt`](public/third-party.txt).
