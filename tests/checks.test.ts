import { expect, test } from "vitest";
import { iban, luhn, routing } from "../src/detect/checks";

test("card check digit", () => {
  expect(luhn("4539148803436467")).toBe(true);
  expect(luhn("4539148803436468")).toBe(false);
  expect(luhn("378282246310005")).toBe(true);
  expect(luhn("0000000000000000")).toBe(false);
});
test("IBAN check digits", () => {
  expect(iban("GB82 WEST 1234 5698 7654 32")).toBe(true);
  expect(iban("DE89370400440532013000")).toBe(true);
  expect(iban("GB83 WEST 1234 5698 7654 32")).toBe(false);
});
test("routing number check digit", () => {
  expect(routing("021000021")).toBe(true);
  expect(routing("021000022")).toBe(false);
});
