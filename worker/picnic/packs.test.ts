import { describe, expect, it } from "vitest";
import { guessPieceGrams, packCount, packSize, packsFor, piecesPerPack } from "./packs.ts";

describe("packSize", () => {
  it("reads Picnic's pack text into an amount of grams, millilitres or pieces", () => {
    expect(packSize("500 gram")).toEqual({ amount: 500, base: "g" });
    expect(packSize("1 kilo")).toEqual({ amount: 1000, base: "g" });
    expect(packSize("1,5 kg")).toEqual({ amount: 1500, base: "g" });
    expect(packSize("400 ml")).toEqual({ amount: 400, base: "ml" });
    expect(packSize("1.5 liter")).toEqual({ amount: 1500, base: "ml" });
    expect(packSize("2 x 125 gram")).toEqual({ amount: 250, base: "g" });
    expect(packSize("10 stuks")).toEqual({ amount: 10, base: "piece" });
    expect(packSize("Per stuk")).toEqual({ amount: 1, base: "piece" });
    expect(packSize("1 bos")).toBeNull();
    expect(packSize("")).toBeNull();
  });
});

describe("packCount", () => {
  it("rounds the packs up from the amount and unit", () => {
    expect(packCount({ min: 400, max: null }, "g", "500 gram")).toBe(1);
    expect(packCount({ min: 750, max: null }, "g", "500 gram")).toBe(2);
    expect(packCount({ min: 500, max: 750 }, "g", "250 gram")).toBe(3);
    expect(packCount({ min: 1.2, max: null }, "kg", "500 gram")).toBe(3);
    expect(packCount({ min: 1, max: null }, "l", "400 ml")).toBe(3);
    expect(packCount({ min: 3, max: null }, null, "Per stuk")).toBe(3);
    expect(packCount({ min: 12, max: null }, null, "10 stuks")).toBe(2);
  });

  it("is one when it cannot be done reliably", () => {
    expect(packCount(null, null, "500 gram")).toBe(1);
    expect(packCount({ min: 2, max: null }, "el", "500 gram")).toBe(1);
    expect(packCount({ min: 200, max: null }, "g", "1 bos")).toBe(1);
    expect(packCount({ min: 200, max: null }, "g", "400 ml")).toBe(1);
    expect(packCount({ min: 2, max: null }, null, "500 gram")).toBe(1);
  });

  it("counts every pack it needs; the preview caps the total", () => {
    expect(packCount({ min: 10, max: null }, "kg", "100 gram")).toBe(100);
  });
});

describe("a product sold per piece against grams (TASK-113)", () => {
  it("counts the pieces from the weight per piece, rounded up", () => {
    expect(packsFor({ min: 1400, max: null }, "g", "Per stuk", 450)).toBe(4);
    expect(packsFor({ min: 1.4, max: null }, "kg", "1 stuk", 450)).toBe(4);
    expect(packsFor({ min: 900, max: null }, "g", "1 stuk", 450)).toBe(2);
    expect(packsFor({ min: 600, max: null }, "g", "2 stuks", 150)).toBe(2);
  });

  it("cannot count it without a weight", () => {
    expect(packsFor({ min: 1400, max: null }, "g", "Per stuk", null)).toBeNull();
    expect(packsFor({ min: 1400, max: null }, "g", "Per stuk")).toBeNull();
    expect(packsFor({ min: 1400, max: null }, "ml", "Per stuk", 450)).toBeNull();
  });

  it("knows which packs are sold per piece, and how many", () => {
    expect(piecesPerPack("Per stuk")).toBe(1);
    expect(piecesPerPack("1 stuk")).toBe(1);
    expect(piecesPerPack("6 stuks")).toBe(6);
    expect(piecesPerPack("1 stuk (ca. 450 gram)")).toBe(1);
    expect(piecesPerPack("500 gram")).toBeNull();
    expect(piecesPerPack("1 bos")).toBeNull();
  });

  it("guesses the weight from the pack text first, then from the table by name", () => {
    expect(guessPieceGrams("broccoli", "Picnic broccoli", "1 stuk (ca. 500 gram)")).toBe(500);
    expect(guessPieceGrams("avocado", "Picnic avocado's", "2 stuks, 300 g")).toBe(150);
    expect(guessPieceGrams("broccoli", "Picnic broccoli", "Per stuk")).toBe(450);
    expect(guessPieceGrams("groente", "Picnic bloemkool", "Per stuk")).toBe(700);
    expect(guessPieceGrams("rode ui", "Picnic rode uien", "Per stuk")).toBe(100);
    expect(guessPieceGrams("ui", "Picnic uien", "1 stuk")).toBe(120);
    expect(guessPieceGrams("puntpaprika", "Picnic puntpaprika rood", "Per stuk")).toBe(100);
    expect(guessPieceGrams("paprika", "Picnic paprika's rood", "Per stuk")).toBe(150);
    expect(guessPieceGrams("ijsbergsla", "Picnic ijsbergsla", "Per stuk")).toBe(400);
    expect(guessPieceGrams("citroenen", "Picnic citroenen", "Per stuk")).toBe(100);
    expect(guessPieceGrams("gluiplant", "Picnic gluiplant", "Per stuk")).toBeNull();
    expect(guessPieceGrams("broccoli", "Picnic broccoli", "500 gram")).toBeNull();
    // Only what PUT takes back: 1 to 5000 grams.
    expect(guessPieceGrams("pompoen", "Picnic pompoen", "1 stuk (ca. 6 kg)")).toBeNull();
    expect(guessPieceGrams("kers", "Picnic kersen", "100 stuks, 20 g")).toBeNull();
  });
});
