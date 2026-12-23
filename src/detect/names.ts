import lists from "./names.json";

const first = new Set(lists.first.split(" ")), last = new Set(lists.last.split(" ")), words = new Set(lists.words.split(" "));

/** Real first names or surnames that are far more often ordinary words, places or months in a document. */
const wordy = new Set(`will may mark grant rose art bill dale dean drew faith hope joy chase june april august summer autumn dawn amber ruby pearl ivy lily
 park price page bank case cash best good long short small young white black brown green gray grey gold silver west north south east street lane road hill
 wood woods stone field fields church hall house home king bishop pope day week winter spring rich star love pay rent fee check order sale store shop market
 center centre city town county state union central great grand royal major minor senior junior master prince duke general sterling carat college school
 virginia georgia carolina florida dakota montana chelsea paris london boston austin houston dallas madison lincoln washington jackson hamilton victoria
 sydney adelaide jordan israel india china asia america holland france ireland england scotland wales burg berg ville port lake river rivers ocean bay
 van de la el al of in on at to the and for from by no not my our your his her me we you us an as is it be do or if so son bell book car card key keys
 lock drive sun moon sky angel christian trinity temple mercy merit sage olive basil ginger cherry berry clay cliff glen heath holly forest reed
 first last name full date birth address phone email number account total tax due box post mail apt unit suite floor room please thank thanks dear hello hi
 list note notes story tale rule rules law laws power powers strong weeks days rate rates cost costs net gross plan plans grade art arts media max min
 pro prime mill mills bean beans rice cook baker coffee tea fish roll rolls bread cream honey sugar salt salad pepper butler mini maxi classic daily
 dish water oil gas light lights fox wolf bird bear lion hunter fisher parker walker miller mason garden gardens grove court square view valley
 doctor nurse teacher patient customer guest member visitor student employee manager director office desk table chair door window gate bridge station line train bus
 print copy paper form forms file files item items detail details amount balance payment paid visa mastercard credit debit savings saving
 thank welcome open closed sales service services support help info contact call visit online web site net com org page pages
 medical health dental clinic hospital care therapy pharmacy trust group ltd inc llc limited company corporation
 monday tuesday wednesday thursday friday saturday sunday january february march july september october november december jan feb mar apr jun jul aug sep sept oct nov dec
 maker makers dates sin invoice issued menu receipt order orders dob ssn mrn nhs iban tel fax mob ref qty exp id statement receipts number numbers no see say way ways fair free fast ready special ticket pass seat row section level class`.split(/\s+/));

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z']/g, "");

export const isWord = (s: string) => { const p = plain(s); return words.has(p) || wordy.has(p) || (p.endsWith("s") && !first.has(p) && !last.has(p) && words.has(p.slice(0, -1))); };
export const isWordy = (s: string) => wordy.has(plain(s));
export const isFirst = (s: string) => first.has(plain(s));
export const isLast = (s: string) => last.has(plain(s));
export const looksLikeName = (s: string) => /^[\p{Lu}]/u.test(s) && !isWordy(s) && (isFirst(s) || isLast(s) || !isWord(s));
