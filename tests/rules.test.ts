import { expect, test } from "vitest";
import { findPrivateText } from "../src/detect/rules";
import type { Line } from "../src/types";

/** Lays text out like a page: each entry is one line, and a tab starts a new column. */
function page(...rows: string[]): Line[] {
  return rows.flatMap((row, i) => {
    let x = 0;
    return row.split("\t").map((text) => {
      const w = text.length * 10, line = { text, x: x + w / 2, y: 20 + i * 30, w, h: 20, angle: 0, score: 1, at: [...text].map((_, k) => (k + 0.5) / text.length) };
      x = Math.max(x + w + 60, 240);
      return line;
    });
  });
}
const find = (...rows: string[]) => findPrivateText(page(...rows)).map((f) => `${f.kind}: ${f.text}`).sort();

test("finds numbers by shape and check digit", () => {
  expect(find("Pay with 4539 1488 0343 6467 today")).toEqual(["number: 4539 1488 0343 6467"]);
  expect(find("IBAN GB82 WEST 1234 5698 7654 32")).toEqual(["number: GB82 WEST 1234 5698 7654 32"]);
  expect(find("Her number is 912-34-5678 ok")).toEqual(["number: 912-34-5678"]);
});
test("reads a card number with one letter misread as a digit", () => {
  expect(find("Card 4539 1488 O343 6467")).toEqual(["number: 4539 1488 O343 6467"]);
});
test("finds phones and emails", () => {
  expect(find("Call (415) 555-0134 or 020 7946 0321")).toEqual(["phone: (415) 555-0134", "phone: 020 7946 0321"]);
  expect(find("Write to mei.chow@example.com please")).toEqual(["email: mei.chow@example.com"]);
});
test("takes the value beside or below a label", () => {
  expect(find("Date of birth\t12/04/1987")).toEqual(["birth: 12/04/1987"]);
  expect(find("Account number", "00412298")).toEqual(["number: 00412298"]);
  expect(find("Full name:\tOluchi Zzyvek")).toEqual(["name: Oluchi Zzyvek"]);
});
test("finds names by title, by list and under a sign-off", () => {
  expect(find("We met Dr. Hartley there")).toEqual(["name: Dr. Hartley"]);
  expect(find("Then Hannah Brandt spoke")).toEqual(["name: Hannah Brandt"]);
  expect(find("Kind regards,", "Priya")).toEqual(["name: Priya"]);
});
test("finds the same name again later on the page", () => {
  expect(find("From: Hannah Brandt", "I saw Hannah yesterday")).toEqual(["name: Hannah", "name: Hannah Brandt"]);
});
test("follows an address over several lines", () => {
  expect(find("1429 Maple Hollow Road", "Apt 4B", "Dayton, OH 45402", "Thank you for your order")).toEqual(["address: 1429 Maple Hollow Road", "address: Apt 4B", "address: Dayton, OH 45402"]);
});
test("leaves ordinary text alone", () => {
  expect(find("Total price $1,272.40", "Order 118-4471902 placed 3 October 2026", "Open Monday to Friday 9:00 to 17:00", "Heat the oven to 200 C for 45 minutes",
    "Line 7: Central Station to Victoria Park", "Version 3.2.1 of 2026-07-30", "Growth 41,200,310 to 43,870,055")).toEqual([]);
});
test("covers only the private part of a line", () => {
  const [box] = findPrivateText(page("Phone: 415-555-0134"));
  expect(box.x - box.w / 2).toBeGreaterThan(60);
  expect(box.x + box.w / 2).toBeLessThan(200);
});
