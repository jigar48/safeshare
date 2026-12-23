// Which pictures are in each set. The order and the seeds are fixed, so the sets can be made again exactly.
const cycle = (list, n, from = 0) => Array.from({ length: n }, (_, i) => list[(from + i) % list.length]);

export const SETS = {
  tune: {
    seed: 1000,
    clean: ["clinic", "statement", "application", "invoice", "order", "signup"],
    phone: ["idcard", "label", "business", "chat", "boarding", "sticky"],
    tilted: ["clinic", "label", "invoice", "idcard", "order", "business"],
    dark: ["statement", "boarding", "application", "sticky", "label", "signup"],
    blurry: ["order", "idcard", "clinic", "chat", "invoice", "boarding"],
    folded: ["application", "statement", "clinic", "signup", "order", "invoice"],
    small: ["signup", "invoice", "statement", "application", "chat", "clinic"],
    busy: ["business", "sticky", "label", "idcard", "boarding", "order"],
  },
  final: { seed: 5000, ...(() => {
    const all = ["prescription", "payslip", "passport", "parcel", "permission", "badge", "booking", "insurance", "taxletter", "ticket", "delivery", "cv", "thread", "lab", "licence", "postcard", "transfer", "door"];
    // Each kind of picture gets twelve documents, starting five further along the list each time.
    return Object.fromEntries(["clean", "phone", "tilted", "dark", "blurry", "folded", "small", "busy"].map((c, i) => [c, cycle(all, 12, i * 5)]));
  })() },
};
