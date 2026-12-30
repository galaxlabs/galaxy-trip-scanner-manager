import test from "node:test";
import assert from "node:assert/strict";
import { cleanMobile, mobileState } from "../services/portalPassword.ts";

test("a mobile number is written without country code", () => {
  for (const good of ["0512345678", "512345678", "051 234 5678", "٠٥١٢٣٤٥٦٧٨", "۰۵۱۲۳۴۵۶۷۸", "03001234567", "3001234567"]) assert.equal(mobileState(good), "complete", good);
  for (const part of ["", "0", "05", "5", "051234567", "0300123456"]) assert.equal(mobileState(part), "typing", part);
  for (const bad of ["966512345678", "+966512345678", "00966512345678", "9", "07", "05123456789", "923001234567"]) assert.equal(mobileState(bad), "wrong", bad);
  assert.equal(cleanMobile("۰۵-1a"), "051");
});
