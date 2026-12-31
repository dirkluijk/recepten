import { describe, expect, it } from "vitest";
import { packCount, packSize } from "./packs.ts";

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
