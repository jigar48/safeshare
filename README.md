# Safeshare

[![Test and publish](https://github.com/jigar48/safeshare/actions/workflows/site.yml/badge.svg)](https://github.com/jigar48/safeshare/actions/workflows/site.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-16181d)](LICENSE)

Built by **Jigar Prajapati** | [Portfolio](https://jigar48.github.io/automatewithjigar) | [LinkedIn](https://www.linkedin.com/in/buildaiwith-jigar-prajapati/)

**Hide what's private. Share the rest.** Drop in a photo, a scan or a PDF. AI running on your own device finds the private parts and covers them before you share the file. The file never leaves the device.

### [Try it: jigar48.github.io/safeshare](https://jigar48.github.io/safeshare/)

[![Boxes appear on a desk photo, a missed signature is covered by hand, and everything turns solid black](docs/demo.gif)](docs/safeshare-demo.mp4)

**[Watch the full demo (@SECONDS@ seconds, with music)](docs/safeshare-demo.mp4).** The app is recorded at real speed.

## What it finds

| | How |
|---|---|
| Faces, including small ones in the background | A face model |
| Names, addresses, phone numbers, emails, birth dates | A text-reading model, then plain code: patterns, labels and name lists |
| Card, bank and ID numbers | The same, with check digits where the number has them |
| QR codes and barcodes | A barcode reader |

**Signatures and car number plates are left out.** I found no real examples with a license that let me test them properly, so I can't say how well they would work. The app reminds you to look for them, and you can cover them by hand.

## Measured results

@RESULTS@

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

After the first visit the site is kept on your device, so it also works without internet. The first visit downloads about @MB@ MB.

**Stack:** TypeScript, Vite, ONNX Runtime Web, ZXing, PDF.js, a web worker and a service worker. No framework and no paid service.

## Limits to know about

- **It misses things.** Look at the whole picture yourself before you share it.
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
