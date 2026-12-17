import { test } from "node:test";
import assert from "node:assert/strict";
import { installedFrom, platformOf } from "./install.ts";

test("distingue iPhone, iPad con aspecto de Mac, Android y escritorio", () => {
  assert.equal(platformOf("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"), "ios");
  assert.equal(platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), "ios");
  assert.equal(platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0), "desktop");
  assert.equal(platformOf("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126"), "android");
});

test("está instalada si algún display-mode coincide o Safari dice standalone", () => {
  assert.equal(installedFrom([false, false], undefined), false);
  assert.equal(installedFrom([false, true], undefined), true);
  assert.equal(installedFrom([false], true), true);
  assert.equal(installedFrom([false], false), false);
});
