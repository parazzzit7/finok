import assert from "node:assert/strict";
import test from "node:test";
import {DATE_PICKER_MAX_YEAR,DATE_PICKER_MIN_YEAR,daysInDateOnlyMonth,formatDateOnly,parseDateOnly,pickerDateOnly,todayDateOnly} from "../src/lib/dateOnly";

test("date-only parser rejects year zero and impossible dates",()=>{
  assert.equal(parseDateOnly("0000-08-25"),undefined);
  assert.equal(parseDateOnly("2027-02-29"),undefined);
  assert.equal(parseDateOnly("2028-02-29")?.day,29);
});

test("picker clamps its year and day without Date normalization",()=>{
  assert.deepEqual(pickerDateOnly("0000-08-25"),pickerDateOnly(undefined));
  assert.equal(pickerDateOnly("1998-12-31").year,DATE_PICKER_MIN_YEAR);
  assert.equal(pickerDateOnly("2223-01-01").year,DATE_PICKER_MAX_YEAR);
  assert.equal(daysInDateOnlyMonth(2027,2),28);
  assert.equal(daysInDateOnlyMonth(2028,2),29);
  assert.equal(formatDateOnly({year:2027,month:2,day:28}),"2027-02-28");
});

test("date-only formatter keeps the local calendar day instead of the UTC day",()=>{
  const local=new Date(2026,7,28,0,15);
  assert.equal(todayDateOnly(local),"2026-08-28");
});
