import { test } from "node:test";
import assert from "node:assert/strict";
import { analyticsCsv } from "../../src/lib/analytics-csv";

test("analytics exports preserve UTF-8 and quote untrusted spreadsheet cells", () => {
  assert.equal(analyticsCsv([['São, "Paulo"', 2], [" =1+2", "\t@cmd"]]),
    "\uFEFF\"São, \"\"Paulo\"\"\",\"2\"\r\n\"' =1+2\",\"'\t@cmd\"\r\n");
  for (const value of ["=1", "-1", "+1", "@cmd", "\r\nformula", "  ＝1"]) {
    assert.ok(analyticsCsv([[value]]).startsWith("\uFEFF\"'"));
  }
});
