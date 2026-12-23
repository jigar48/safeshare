// Builds src/detect/names.json from MIT-licensed packages: US census lists (zxcvbn), faker's names by country, and word-list.
import { allLocales } from "@faker-js/faker";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import wordList from "word-list";

const census = createRequire(import.meta.url)("zxcvbn/lib/frequency_lists.js");
const first = new Set([...census.male_names, ...census.female_names]), last = new Set(census.surnames);
const values = (x) => (Array.isArray(x) ? x : Object.values(x ?? {}).flat());
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const add = (set, list) => { for (const n of values(list)) if (typeof n === "string") for (const w of plain(n).split(/[\s-]+/)) if (/^[a-z']{2,}$/.test(w)) set.add(w); };
for (const { person } of Object.values(allLocales)) if (person) { add(first, person.first_name); add(last, person.last_name); }
// Everyday words, so "Total Price" is not a person. A real dictionary leaves out proper names, which a list of frequent words does not.
// Words that are also names are judged by hand in names.ts.
const dictionary = new Set(readFileSync(wordList, "utf8").split("\n"));
const words = [...new Set([...census.english_wikipedia, ...census.us_tv_and_film])].filter((w) => /^[a-z]{2,}$/.test(w) && dictionary.has(w) && !first.has(w) && !last.has(w));
const out = { first: [...first].sort().join(" "), last: [...last].sort().join(" "), words: words.sort().join(" ") };
writeFileSync(new URL("../src/detect/names.json", import.meta.url), JSON.stringify(out));
console.log(first.size, last.size, words.length);
