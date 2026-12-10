import { clockLabel, keyChange, pct, pp } from "./format";

test("pct never rounds small odds to a flat zero or hundred", () => {
  expect(pct(0.4567)).toBe("46%");
  expect(pct(0.001)).toBe("<0.5%");
  expect(pct(0.9991)).toBe(">99.5%");
  expect(pct(0)).toBe("0%");
  expect(pct(1)).toBe("100%");
});

test("pp uses a real minus sign", () => {
  expect(pp(0.023)).toBe("+2.3");
  expect(pp(-0.5)).toBe("−50.0");
  expect(pp(0.00001)).toBe("0.0");
});

test("clock labels match the API timeline", () => {
  expect(clockLabel(12.4)).toBe("12'");
  expect(clockLabel(47)).toBe("45+2'");
  expect(clockLabel(49)).toBe("46'");
  expect(clockLabel(97)).toBe("90+4'");
});

test("keyChange treats a rise in elimination odds as bad news", () => {
  const k = keyChange({ r16: 0.1, playoff: 0.6, out: 0.3 }, { r16: 0, playoff: 0.3, out: 0.7 }, [
    "r16",
    "playoff",
    "out",
  ]);
  expect(k.key).toBe("out");
  expect(k.change).toBeCloseTo(0.4);
  expect(k.good).toBe(false);
});
