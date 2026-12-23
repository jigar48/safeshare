// Checks that need no AI: the check digits built into card, bank and routing numbers.

export function luhn(digits: string): boolean {
  if (!/^\d{12,19}$/.test(digits) || /^0+$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = +digits[digits.length - 1 - i];
    if (i % 2 && (d *= 2) > 9) d -= 9;
    sum += d;
  }
  return sum % 10 === 0;
}

export function iban(text: string): boolean {
  const s = text.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  let rest = 0;
  for (const c of s.slice(4) + s.slice(0, 4)) rest = Number(`${rest}${parseInt(c, 36)}`) % 97;
  return rest === 1;
}

export function routing(digits: string): boolean {
  return /^\d{9}$/.test(digits) && !/^0+$/.test(digits) && [...digits].reduce((s, d, i) => s + +d * [3, 7, 1][i % 3], 0) % 10 === 0;
}
