import { describe, expect, it } from "vitest";
import { formatMinutes } from "./duration";

describe("formatMinutes", () => {
  const units = { hour: "h", minute: "min" };
  it.each([
    [30, "30 min"],
    [60, "1 h"],
    [90, "1 h 30 min"],
    [120, "2 h"],
  ])("formats %i minutes without rounding hours", (minutes, expected) => {
    expect(formatMinutes(minutes, units)).toBe(expected);
  });
});
