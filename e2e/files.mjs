// Files with secrets in awkward places, for the tests.

/** A one-page PDF with visible text, invisible text, a link, an author and a form-like note. */
export function secretPdf() {
  const text = ["BT /F 20 Tf 60 740 Td (Dear Hannah Brandt,) Tj ET", "BT /F 20 Tf 60 700 Td (Card 4539 1488 0343 6467) Tj ET", "BT /F 20 Tf 60 660 Td (Email hannah.brandt@example.com) Tj ET",
    "BT /F 20 Tf 60 620 Td (The meeting starts at noon.) Tj ET", "BT 3 Tr /F 12 Tf 60 580 Td (INVISIBLE-LAYER-7741) Tj ET"].join("\n");
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 5 0 R >> >> /Contents 4 0 R /Annots [7 0 R] >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", "<< /Author (AUTHOR-SECRET-5520) /Title (TITLE-SECRET-1893) >>",
    "<< /Type /Annot /Subtype /Link /Rect [60 655 400 680] /A << /S /URI /URI (https://link-secret.example.com/9917) >> >>"];
  let body = "%PDF-1.4\n";
  const at = objects.map((o, i) => { const p = body.length; body += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}
export const PDF_SECRETS = ["Hannah", "Brandt", "4539", "6467", "hannah.brandt", "INVISIBLE", "7741", "AUTHOR-SECRET", "TITLE-SECRET", "link-secret", "9917"];

/** Adds an EXIF block with a GPS position and a maker's note, and a comment, to a JPEG. */
export function withHiddenData(jpeg) {
  const t = Buffer.alloc(200);
  t.write("Exif\0\0", 0, "latin1"); t.write("MM\0*", 6, "latin1"); t.writeUInt32BE(8, 10); // Header, then the first list of entries.
  const o = 6, entry = (p, tag, type, count, value) => { t.writeUInt16BE(tag, o + p); t.writeUInt16BE(type, o + p + 2); t.writeUInt32BE(count, o + p + 4); typeof value === "string" ? t.write(value, o + p + 8, "latin1") : t.writeUInt32BE(value, o + p + 8); };
  t.writeUInt16BE(2, o + 8); entry(10, 0x010f, 2, 16, 100); entry(22, 0x8825, 4, 1, 40); // Camera maker, and where the GPS list is.
  t.writeUInt16BE(2, o + 40); entry(42, 1, 2, 2, "N\0"); entry(54, 2, 5, 3, 120);
  t.write("CAMERA-SECRET-01", o + 100, "latin1");
  [[51, 1], [30, 1], [2674, 100]].forEach(([a, b], i) => { t.writeUInt32BE(a, o + 120 + i * 8); t.writeUInt32BE(b, o + 124 + i * 8); });
  const block = (id, data) => { const h = Buffer.from([0xff, id, 0, 0]); h.writeUInt16BE(data.length + 2, 2); return Buffer.concat([h, data]); };
  return Buffer.concat([jpeg.subarray(0, 2), block(0xe1, t), block(0xfe, Buffer.from("COMMENT-SECRET-3318")), jpeg.subarray(2)]);
}
export const JPEG_SECRETS = ["Exif", "CAMERA-SECRET", "COMMENT-SECRET", "GPS"];
