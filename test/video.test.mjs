// Chat videos (src/lib/video.ts): byte sniffing and reading the scanner's verdict. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isTooLongError, readVideoScan, sniffVideo } from "../src/lib/video.ts";
import { isVideoMime, maxBytesFor, MAX_FILE_BYTES, MAX_VIDEO_BYTES } from "../src/lib/constants.ts";

/** An ftyp box: 4-byte size, "ftyp", then the 4-char brand, padded out. */
const ftyp = (brand) => {
  const b = new Uint8Array(32);
  b.set([0, 0, 0, 0x20], 0);
  b.set([..."ftyp"].map((c) => c.charCodeAt(0)), 4);
  b.set([...brand].map((c) => c.charCodeAt(0)), 8);
  return b;
};

/** An EBML header with a DocType element (0x42 0x82, length, then the name). */
const ebml = (docType) => {
  const name = [...docType].map((c) => c.charCodeAt(0));
  return new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0x82, 0x80 | name.length, ...name, 0, 0, 0, 0]);
};

test("MP4 brands read as video/mp4", () => {
  for (const brand of ["isom", "mp42", "avc1", "iso5", "3gp4"]) assert.equal(sniffVideo(ftyp(brand)), "video/mp4", brand);
});

test("QuickTime reads as video/quicktime", () => {
  assert.equal(sniffVideo(ftyp("qt  ")), "video/quicktime");
});

test("WebM reads as video/webm, plain Matroska doesn't", () => {
  assert.equal(sniffVideo(ebml("webm")), "video/webm");
  assert.equal(sniffVideo(ebml("matroska")), null);
});

test("photos and audio in an ftyp box are not videos", () => {
  for (const brand of ["heic", "heix", "mif1", "avif", "M4A ", "M4B "]) assert.equal(sniffVideo(ftyp(brand)), null, brand);
});

test("junk, short files and other formats are refused", () => {
  assert.equal(sniffVideo(new Uint8Array(0)), null);
  assert.equal(sniffVideo(new Uint8Array([0, 0, 0, 0x20, 0x66])), null);
  assert.equal(sniffVideo(new TextEncoder().encode("just a text file named clip.mp4")), null);
  assert.equal(sniffVideo(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])), null); // PNG
  const weird = ftyp("abcd");
  weird.set([0x01, 0x02, 0x03, 0x04], 8); // unprintable brand
  assert.equal(sniffVideo(weird), null);
});

const frame = (nudity) => ({ info: { id: "x", position: 0 }, nudity: { none: 0.9, suggestive: 0.1, sextoy: 0, ...nudity } });
const ok = (...frames) => ({ status: "success", data: { frames } });

test("a clean video passes, with the top score per category", () => {
  const r = readVideoScan(ok(frame({ sexual_activity: 0.01, erotica: 0.2 }), frame({ sexual_display: 0.1, erotica: 0.05 })));
  assert.equal(r.blocked, false);
  assert.equal(r.frames, 2);
  assert.deepEqual(r.scores, { sexual_activity: 0.01, sexual_display: 0.1, erotica: 0.2 });
});

test("one bad frame blocks the whole video", () => {
  const clean = frame({ sexual_activity: 0, sexual_display: 0, erotica: 0 });
  assert.equal(readVideoScan(ok(clean, clean, frame({ sexual_activity: 0.51 }))).blocked, true);
  assert.equal(readVideoScan(ok(clean, frame({ sexual_display: 0.8 }))).blocked, true);
  assert.equal(readVideoScan(ok(frame({ erotica: 0.61 }))).blocked, true);
  // right at the line still passes, same as images
  assert.equal(readVideoScan(ok(frame({ sexual_activity: 0.5, sexual_display: 0.5, erotica: 0.6 }))).blocked, false);
});

test("anything unexpected throws, so the upload fails closed", () => {
  assert.throws(() => readVideoScan({ status: "failure", error: { type: "media_error", message: "video duration too long" } }), /duration too long/);
  assert.throws(() => readVideoScan(null));
  assert.throws(() => readVideoScan("nope"));
  assert.throws(() => readVideoScan({ status: "success" }), /no frames/);
  assert.throws(() => readVideoScan(ok()), /no frames/);
  assert.throws(() => readVideoScan({ status: "success", data: { frames: [{ info: {} }] } }), /without nudity/);
});

test("too-long errors are told apart from other scanner failures", () => {
  assert.equal(isTooLongError(new Error("video scan failed: media_error video duration too long")), true);
  assert.equal(isTooLongError(new Error("video scan failed: usage_limit")), false);
});

test("only videos get the bigger allowance", () => {
  assert.equal(isVideoMime("video/mp4"), true);
  assert.equal(isVideoMime("video/x-matroska"), false);
  assert.equal(isVideoMime("image/png"), false);
  assert.equal(isVideoMime(""), false);
  assert.equal(maxBytesFor("video/webm"), MAX_VIDEO_BYTES);
  assert.equal(maxBytesFor("application/pdf"), MAX_FILE_BYTES);
});
