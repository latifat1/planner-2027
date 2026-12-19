// npm test (node --test, native TypeScript type stripping: no dependency).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  AVAILABLE_CHANNELS,
  DEFAULT_CHANNELS,
  availableChannels,
  describeSchedule,
  formatNextRun,
  nextRunAt,
  parseSchedule,
} from "./reminder-schedule.ts";

const ABIDJAN = "Africa/Abidjan"; // UTC+0, no DST
const PARIS = "Europe/Paris"; // UTC+1 / UTC+2 (DST from 28 March 2027)
// Friday 4 December 2026, 10:00 UTC
const NOW = new Date("2026-12-04T10:00:00Z");

describe("nextRunAt — once", () => {
  it("future date → that instant", () => {
    assert.equal(nextRunAt({ type: "once", at: "2027-01-15T08:00" }, ABIDJAN, NOW), "2027-01-15T08:00:00.000Z");
  });
  it("past date → null", () => {
    assert.equal(nextRunAt({ type: "once", at: "2026-12-04T09:59" }, ABIDJAN, NOW), null);
  });
  it("exactly now → null (strictly after now)", () => {
    assert.equal(nextRunAt({ type: "once", at: "2026-12-04T10:00" }, ABIDJAN, NOW), null);
  });
  it("is read in the profile timezone", () => {
    assert.equal(nextRunAt({ type: "once", at: "2027-01-15T08:00" }, PARIS, NOW), "2027-01-15T07:00:00.000Z");
  });
});

describe("nextRunAt — daily", () => {
  it("later today", () => {
    assert.equal(nextRunAt({ type: "daily", time: "18:00" }, ABIDJAN, NOW), "2026-12-04T18:00:00.000Z");
  });
  it("time passed → tomorrow", () => {
    assert.equal(nextRunAt({ type: "daily", time: "07:00" }, ABIDJAN, NOW), "2026-12-05T07:00:00.000Z");
  });
  it("across the year end", () => {
    const now = new Date("2026-12-31T22:00:00Z");
    assert.equal(nextRunAt({ type: "daily", time: "08:00" }, ABIDJAN, now), "2027-01-01T08:00:00.000Z");
  });
});

describe("nextRunAt — weekly", () => {
  it("next Sunday 18:00", () => {
    assert.equal(nextRunAt({ type: "weekly", time: "18:00", days: [7] }, ABIDJAN, NOW), "2026-12-06T18:00:00.000Z");
  });
  it("same weekday, time passed → next week", () => {
    // Friday 4 Dec 06:30 is past → Friday 11 Dec
    assert.equal(nextRunAt({ type: "weekly", time: "06:30", days: [5] }, ABIDJAN, NOW), "2026-12-11T06:30:00.000Z");
  });
  it("same weekday, time to come → today", () => {
    assert.equal(nextRunAt({ type: "weekly", time: "20:00", days: [5] }, ABIDJAN, NOW), "2026-12-04T20:00:00.000Z");
  });
  it("several days → the closest (Mon/Wed/Fri on Friday afternoon → Monday)", () => {
    const now = new Date("2026-12-04T15:00:00Z");
    assert.equal(nextRunAt({ type: "weekly", time: "06:30", days: [1, 3, 5] }, ABIDJAN, now), "2026-12-07T06:30:00.000Z");
  });
});

describe("nextRunAt — monthly", () => {
  it("1st of the month", () => {
    assert.equal(nextRunAt({ type: "monthly", time: "09:00", day: 1 }, ABIDJAN, NOW), "2027-01-01T09:00:00.000Z");
  });
  it("day still to come this month", () => {
    assert.equal(nextRunAt({ type: "monthly", time: "09:00", day: 15 }, ABIDJAN, NOW), "2026-12-15T09:00:00.000Z");
  });
  it("last day: 31 December", () => {
    assert.equal(nextRunAt({ type: "monthly", time: "20:00", day: "last" }, ABIDJAN, NOW), "2026-12-31T20:00:00.000Z");
  });
  it("last day passed → 31 January", () => {
    const now = new Date("2026-12-31T21:00:00Z");
    assert.equal(nextRunAt({ type: "monthly", time: "20:00", day: "last" }, ABIDJAN, now), "2027-01-31T20:00:00.000Z");
  });
  it("last day of February 2027 = 28", () => {
    const now = new Date("2027-02-01T00:00:00Z");
    assert.equal(nextRunAt({ type: "monthly", time: "20:00", day: "last" }, ABIDJAN, now), "2027-02-28T20:00:00.000Z");
  });
  it("last day of February 2028 (leap year) = 29", () => {
    const now = new Date("2028-02-10T00:00:00Z");
    assert.equal(nextRunAt({ type: "monthly", time: "20:00", day: "last" }, ABIDJAN, now), "2028-02-29T20:00:00.000Z");
  });
  it("last day of April = 30", () => {
    const now = new Date("2027-04-02T00:00:00Z");
    assert.equal(nextRunAt({ type: "monthly", time: "20:00", day: "last" }, ABIDJAN, now), "2027-04-30T20:00:00.000Z");
  });
});

describe("nextRunAt — daylight saving time (Europe/Paris)", () => {
  it("before the change: UTC+1", () => {
    const now = new Date("2027-03-26T12:00:00Z");
    assert.equal(nextRunAt({ type: "daily", time: "09:00" }, PARIS, now), "2027-03-27T08:00:00.000Z");
  });
  it("day of the change (28 March 2027): UTC+2", () => {
    const now = new Date("2027-03-27T12:00:00Z");
    assert.equal(nextRunAt({ type: "daily", time: "09:00" }, PARIS, now), "2027-03-28T07:00:00.000Z");
  });
  it("last day of March in summer time", () => {
    const now = new Date("2027-03-02T00:00:00Z");
    assert.equal(nextRunAt({ type: "monthly", time: "20:00", day: "last" }, PARIS, now), "2027-03-31T18:00:00.000Z");
  });
  it("local midnight decides the day (23:30 Paris = still Friday)", () => {
    const now = new Date("2026-12-04T22:00:00Z"); // 23:00 in Paris
    assert.equal(nextRunAt({ type: "weekly", time: "23:30", days: [5] }, PARIS, now), "2026-12-04T22:30:00.000Z");
  });
});

describe("parseSchedule", () => {
  it("accepts and normalizes valid schedules", () => {
    assert.deepEqual(parseSchedule({ type: "weekly", time: "06:30:00", days: [5, 1, 3, 1] }), {
      type: "weekly",
      time: "06:30",
      days: [1, 3, 5],
    });
    assert.deepEqual(parseSchedule({ type: "monthly", time: "20:00", day: "last" }), { type: "monthly", time: "20:00", day: "last" });
  });
  it("rejects invalid ones", () => {
    assert.equal(parseSchedule({ type: "monthly", time: "09:00", day: 29 }), null);
    assert.equal(parseSchedule({ type: "monthly", time: "09:00", day: 0 }), null);
    assert.equal(parseSchedule({ type: "weekly", time: "09:00", days: [] }), null);
    assert.equal(parseSchedule({ type: "weekly", time: "09:00", days: [8] }), null);
    assert.equal(parseSchedule({ type: "daily", time: "24:00" }), null);
    assert.equal(parseSchedule({ type: "once", at: "2027-02-30T09:00" }), null);
    assert.equal(parseSchedule({ type: "yearly" }), null);
    assert.equal(parseSchedule(null), null);
  });
});

describe("labels", () => {
  it("describeSchedule", () => {
    assert.equal(describeSchedule({ type: "weekly", time: "18:00", days: [7] }), "Chaque dimanche · 18h00");
    assert.equal(describeSchedule({ type: "monthly", time: "09:00", day: 1 }), "Le 1er de chaque mois · 9h00");
    assert.equal(describeSchedule({ type: "monthly", time: "20:00", day: "last" }), "Dernier jour du mois · 20h00");
    assert.equal(describeSchedule({ type: "weekly", time: "06:30", days: [1, 3, 5] }), "Lun., mer., ven. · 6h30");
    assert.equal(describeSchedule({ type: "daily", time: "07:05" }), "Chaque jour · 7h05");
    assert.equal(describeSchedule({ type: "once", at: "2027-01-15T08:00" }), "Le 15 janv. 2027 · 8h00");
  });
  it("formatNextRun in the profile timezone", () => {
    assert.equal(formatNextRun("2026-12-06T18:00:00Z", ABIDJAN, NOW), "Dim. 6 déc. · 18h00");
    assert.equal(formatNextRun("2027-01-01T08:00:00Z", PARIS, NOW), "Ven. 1er janv. 2027 · 9h00");
  });
});

describe("channels", () => {
  it("only channels actually sent can be chosen (push: not yet)", () => {
    assert.deepEqual(AVAILABLE_CHANNELS, ["email"]);
    assert.ok(DEFAULT_CHANNELS.every((c) => AVAILABLE_CHANNELS.includes(c)));
  });
  it("availableChannels drops what is not sent", () => {
    assert.deepEqual(availableChannels(["push"]), []);
    assert.deepEqual(availableChannels(["push", "email", "whatsapp"]), ["email"]);
  });
});
