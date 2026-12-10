import { frameAt } from "./usePlayer";
import type { ReplayFrame } from "../api/types";

const f = (t: number) => ({ t }) as ReplayFrame;

test("frameAt finds the last frame at or before t", () => {
  const frames = [f(0), f(5), f(7.5), f(10)];
  expect(frameAt(frames, 0)).toBe(0);
  expect(frameAt(frames, 4.9)).toBe(0);
  expect(frameAt(frames, 5)).toBe(1);
  expect(frameAt(frames, 9)).toBe(2);
  expect(frameAt(frames, 50)).toBe(3);
});
