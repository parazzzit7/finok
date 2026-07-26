import test from "node:test";
import assert from "node:assert/strict";
import { accountingMonthRange, normalizeCalendarSettings, weekRange } from "../src/lib/calendarSettings";

test("week range honors Monday or Sunday as first day",()=>{
  assert.deepEqual(weekRange(new Date(2026,6,26),1),{from:"2026-07-20",to:"2026-07-26"});
  assert.deepEqual(weekRange(new Date(2026,6,26),0),{from:"2026-07-26",to:"2026-07-26"});
});

test("financial month honors custom first day",()=>{
  assert.deepEqual(accountingMonthRange(new Date(2026,6,10),15),{from:"2026-06-15",to:"2026-07-14"});
  assert.deepEqual(accountingMonthRange(new Date(2026,6,20),15),{from:"2026-07-15",to:"2026-08-14"});
});

test("invalid calendar settings are normalized",()=>{
  assert.deepEqual(normalizeCalendarSettings({firstDayOfWeek:8 as 0,firstDayOfMonth:45}),{firstDayOfWeek:1,firstDayOfMonth:28});
});
