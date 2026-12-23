// Invented people, places and numbers for the test pictures. Card and bank numbers have valid check digits but belong to nobody.
export function random(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  r.pick = (list) => list[Math.floor(r() * list.length)];
  r.digits = (n) => Array.from({ length: n }, () => r.int(0, 9)).join("");
  return r;
}

const sum = (s) => [...s].reverse().reduce((t, c, i) => { let d = +c; if (i % 2 === 0 && (d *= 2) > 9) d -= 9; return t + d; }, 0);

export const POOLS = {
  tune: {
    names: ["Priya Raman", "Tomasz Wierzbicki", "Grace Okonkwo", "Daniel Hartley", "Lucía Fernández", "Mei Lin Chow", "Aaron Whitlock", "Fatima Al-Sayed", "Peter van Dijk", "Hannah Brandt", "Rosa Delgado", "Kwame Mensah", "Julia Novak", "Samuel Ortiz", "Ingrid Solberg", "Will Prentiss", "Amara Nwosu", "Noah Feldman"],
    streets: ["Maple Hollow Road", "Birchwood Avenue", "Kestrel Lane", "Old Mill Street", "Harbor View Drive", "Juniper Court", "Tannery Way", "Larkspur Boulevard"],
    towns: ["Dayton, OH 45402", "Boise, ID 83702", "Asheville, NC 28801", "Tucson, AZ 85701", "Salem, OR 97301", "Madison, WI 53703"],
    uk: [["Priory Close", "Leeds LS6 2QT"], ["Station Road", "Exeter EX4 6PN"], ["Albion Terrace", "Bristol BS3 4DL"]], hosts: ["example.com", "mail.example.org"],
  },
  final: {
    names: ["Oluwaseun Adeyemi", "Siobhán O'Rourke", "Wen Huang", "Björn Åkesson", "Marguerite Delacroix", "Ravi Subramaniam", "Elena Petrova", "Joaquín Morales", "Chloe Abernathy", "Tariq Haddad", "Nguyen Thi Hoa", "Derek Lundqvist", "Yuki Tanabe", "Beatriz Carvalho", "Ian McAllister", "Zanele Dube", "Florian Weiss", "Rose Pemberton", "Mark Castellano", "Anjali Deshmukh", "Leila Farahani", "Owen Gallagher", "Dmitri Sokolov", "Hope Winslow"],
    streets: ["Quarry Bend", "Foxglove Lane", "Ninth Avenue", "Sawmill Road", "Cedar Ridge Drive", "Copperfield Court", "Bellweather Street", "Pelican Way", "Thistle Circle", "Orchard Hill Road"],
    towns: ["Duluth, MN 55802", "Reno, NV 89501", "Savannah, GA 31401", "Portland, ME 04101", "Lubbock, TX 79401", "Fresno, CA 93721", "Akron, OH 44308"],
    uk: [["Weavers Row", "Norwich NR2 1TF"], ["Castle Street", "Cardiff CF10 1BT"], ["Lomond Crescent", "Stirling FK9 5QE"], ["Riverside", "York YO1 7HU"]], hosts: ["example.net", "post.example.com", "example.org"],
  },
};

export function person(r, pool) {
  const name = r.pick(pool.names), parts = name.split(" "), bare = (s) => s.normalize("NFD").replace(/[^A-Za-z]/g, "").toLowerCase();
  const user = r.pick([`${bare(parts[0])}.${bare(parts.at(-1))}`, `${bare(parts[0])[0]}${bare(parts.at(-1))}${r.int(2, 98)}`, `${bare(parts.at(-1))}_${bare(parts[0])}`]);
  const usPhone = `${r.int(201, 989)}`, last = `555${r.pick(["-", "-", "."])}01${r.digits(2)}`, uk = r.pick(pool.uk);
  const d = [r.int(1, 28), r.int(1, 12), r.int(1948, 2004)], pad = (n) => String(n).padStart(2, "0"), MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return {
    name, first: parts[0], last: parts.slice(1).join(" "), email: `${user}@${r.pick(pool.hosts)}`,
    phone: r.pick([`(${usPhone}) ${last}`, `${usPhone}-${last}`, `+1 ${usPhone} ${last}`]), ukPhone: r.pick([`020 7946 0${r.digits(3)}`, `07700 900${r.digits(3)}`, `+44 7700 900${r.digits(3)}`]),
    street: `${r.int(3, 9899)} ${r.pick(pool.streets)}`, town: r.pick(pool.towns), ukStreet: `${r.int(2, 180)} ${uk[0]}`, ukTown: uk[1],
    born: r.pick([`${pad(d[1])}/${pad(d[0])}/${d[2]}`, `${d[0]} ${MON[d[1] - 1]} ${d[2]}`, `${d[2]}-${pad(d[1])}-${pad(d[0])}`, `${pad(d[0])}.${pad(d[1])}.${d[2]}`, `${MON[d[1] - 1].slice(0, 3)} ${d[0]}, ${d[2]}`]),
    bornYmd: `${pad(d[2] % 100)}${pad(d[1])}${pad(d[0])}`,
  };
}

export function card(r) {
  const start = r.pick(["4539", "4716", "5425", "5212", "6011"]), body = start + r.digits(11), n = body + ((10 - (sum(body) % 10)) % 10);
  return n.replace(/(\d{4})(?=\d)/g, "$1 ");
}
export const ssn = (r) => `${r.int(900, 999)}-${r.digits(2)}-${r.digits(4)}`; // Numbers from 900 up are never issued.
export const nino = (r) => `QQ ${r.digits(2)} ${r.digits(2)} ${r.digits(2)} ${r.pick(["A", "B", "C", "D"])}`; // QQ is only used in examples.
export function iban(r) {
  const bban = `ZZZZ${r.digits(14)}`, n = [...`${bban}GB00`].map((c) => parseInt(c, 36)).join("");
  let rest = 0;
  for (const c of n) rest = (rest * 10 + +c) % 97;
  return `GB${String(98 - rest).padStart(2, "0")}${bban}`.replace(/(.{4})(?=.)/g, "$1 ");
}
export function routing(r) {
  const s = `0${r.int(1, 9)}${r.digits(6)}`, t = [...s].reduce((a, d, i) => a + +d * [3, 7, 1][i % 3], 0);
  return s + ((10 - (t % 10)) % 10);
}
