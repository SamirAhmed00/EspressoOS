import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { Switch } from "@/components/ui/switch";
import { apiEndYmd, rangeFor, startOfDay, ymd, DAY } from "@/components/owner/scope";

describe("single-day dashboard range", () => {
  it("sends an exclusive end date after the start", () => {
    const r = rangeFor("today");
    expect(ymd(r.from)).toBe(ymd(startOfDay(Date.now())));
    expect(apiEndYmd(r)).toBe(ymd(startOfDay(Date.now()) + DAY));
    expect(apiEndYmd(r) > ymd(r.from)).toBe(true);
  });
});

describe("switch in RTL", () => {
  it("moves the thumb left when checked in Arabic", () => {
    const { container } = render(
      <div dir="rtl">
        <Switch checked aria-label="مفعّل" />
      </div>,
    );
    const thumb = container.querySelector("[data-state='checked'] > span, [data-state='checked'] span");
    expect(thumb?.className).toContain("rtl:data-[state=checked]:-translate-x-4");
  });
});

import { tableUrl } from "@/components/owner/tableUrl";
describe("guest table link", () => {
  it("uses the frontend origin, not the backend domain", () => {
    const url = tableUrl({
      path: "/t/demo-nagma/q/abc123",
      url: "https://cafehub-backend.runasp.net/t/demo-nagma/q/abc123",
    });
    expect(url).toBe(`${window.location.origin}/t/demo-nagma/q/abc123`);
    expect(url).not.toContain("runasp.net");
  });
});
