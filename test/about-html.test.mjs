// The About box allowlist (src/lib/aboutHtml.ts). Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { aboutText, ourImage, parseAbout, parseStyle, safeHref } from "../src/lib/aboutHtml.ts";

const SB = "https://abc.supabase.co";
const OK_IMG = `${SB}/storage/v1/object/public/avatars/u1/pic.webp`;
const parse = (h) => parseAbout(h, { imageOk: (s) => ourImage(s, SB) });

/** Every tag and attribute anywhere in the tree, for "nothing slipped through" checks. */
function walk(nodes, out = { tags: new Set(), keys: new Set(), hrefs: [], srcs: [] }) {
  for (const n of nodes) {
    if (typeof n === "string") continue;
    out.tags.add(n.tag);
    for (const k of Object.keys(n)) out.keys.add(k);
    if (n.href) out.hrefs.push(n.href);
    if (n.src) out.srcs.push(n.src);
    walk(n.children, out);
  }
  return out;
}
const ALLOWED_KEYS = new Set(["tag", "children", "href", "src", "alt", "style"]);

test("formatting survives, mapped to the small set", () => {
  const t = parse("<b>bold</b> <strong>also</strong> <em>it</em> <u>u</u> <del>gone</del> <h1>Big</h1>");
  assert.deepEqual([...walk(t).tags].sort(), ["b", "h2", "i", "s", "u"]);
  assert.equal(aboutText(t), "bold also it u gone Big");
});

test("scripts, styles and frames vanish with their contents", () => {
  const t = parse(`hi<script>alert(1)</script><style>body{display:none}</style><iframe src="https://evil.example"></iframe><svg><script>x</script></svg>there`);
  assert.equal(aboutText(t), "hithere");
  assert.equal(walk(t).tags.size, 0);
});

test("unclosed script swallows the rest instead of leaking it", () => {
  assert.equal(aboutText(parse("a<script>alert(1)")), "a");
});

test("event handlers, ids, classes and unknown attributes never get through", () => {
  const t = parse(`<b onclick="alert(1)" class="x" id="y" data-a="1" style="color:red">hi</b><img src="${OK_IMG}" onerror="alert(1)" width="9999">`);
  const w = walk(t);
  for (const k of w.keys) assert.ok(ALLOWED_KEYS.has(k), `unexpected key ${k}`);
  assert.deepEqual(t[0].style, { color: "red" });
});

test("links: http, https and mailto only", () => {
  assert.equal(safeHref("javascript:alert(1)"), undefined);
  assert.equal(safeHref("JaVaScRiPt:alert(1)"), undefined);
  assert.equal(safeHref("java\tscript:alert(1)"), undefined);
  assert.equal(safeHref("&#106;avascript:alert(1)"), undefined);
  assert.equal(safeHref("data:text/html,<script>alert(1)</script>"), undefined);
  assert.equal(safeHref("vbscript:x"), undefined);
  assert.equal(safeHref("//evil.example"), undefined);
  assert.equal(safeHref("https://user:pw@evil.example"), undefined);
  assert.equal(safeHref("https://ok.example/a?b=c"), "https://ok.example/a?b=c");
  assert.equal(safeHref("mailto:hi@ok.example"), "mailto:hi@ok.example");
  const t = parse(`<a href="javascript:alert(1)">click</a> <a href="https://ok.example">ok</a>`);
  assert.deepEqual(walk(t).hrefs, ["https://ok.example/"]);
  assert.equal(aboutText(t), "click ok");
});

test("no links inside links", () => {
  const t = parse(`<a href="https://a.example"><a href="https://b.example">x</a></a>`);
  assert.deepEqual(walk(t).hrefs, ["https://a.example/"]);
});

test("pictures only from our own storage", () => {
  const t = parse(`<img src="https://evil.example/track.gif"><img src="${OK_IMG}" alt="me"><img src="${SB}/storage/v1/object/public/attachments/x.png"><img src="${SB}/storage/v1/object/public/avatars/../quarantine/x">`);
  assert.deepEqual(walk(t).srcs, [OK_IMG]);
  assert.equal(ourImage(`${OK_IMG}" onerror="x`, SB), false);
  assert.equal(ourImage(OK_IMG, undefined), false);
});

test("styles: colors, alignment, font and size presets; nothing else", () => {
  assert.deepEqual(parseStyle("color: #FF00aa; background-color: black; text-align: center; font-family: 'Comic Sans MS'; font-size: 30px"), {
    color: "#ff00aa",
    background: "black",
    align: "center",
    font: "hand",
    size: "xlarge",
  });
  assert.equal(parseStyle("position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:9999"), undefined);
  assert.equal(parseStyle("background:url(https://evil.example/x.png)"), undefined);
  assert.equal(parseStyle("color: expression(alert(1))"), undefined);
  assert.equal(parseStyle("color: \\72 ed"), undefined);
  assert.equal(parseStyle("color: rgb(1,2,3)"), undefined);
});

test("old-school <font> and <center> work", () => {
  const [f] = parse(`<font color="hotpink" face="Comic Sans MS" size="6">hey</font>`);
  assert.deepEqual(f.style, { color: "hotpink", font: "hand", size: "xlarge" });
  const [c] = parse(`<center>mid</center>`);
  assert.deepEqual(c, { tag: "div", style: { align: "center" }, children: ["mid"] });
});

test("unknown tags unwrap and keep their words", () => {
  assert.equal(aboutText(parse("<blink>still</blink> <custom-thing>here</custom-thing>")), "still here");
});

test("entities decode as text, never as markup", () => {
  const t = parse("&lt;script&gt;alert(1)&lt;/script&gt; &hearts; &#x1F680;");
  assert.equal(walk(t).tags.size, 0);
  assert.equal(aboutText(t), "<script>alert(1)</script> ♥ 🚀");
});

test("comments and doctypes disappear", () => {
  assert.equal(aboutText(parse("a<!-- <script>x</script> -->b<!doctype html>c")), "abc");
});

test("deep nesting is capped instead of blowing the stack", () => {
  const t = parse("<b>".repeat(1000) + "deep" + "</b>".repeat(1000));
  let depth = 0;
  let n = t[0];
  while (n && typeof n !== "string") {
    depth++;
    n = n.children[0];
  }
  assert.ok(depth <= 12, `depth ${depth}`);
  assert.equal(aboutText(t), "deep");
});

test("input past the cap is cut, not crashed on", () => {
  const t = parse("x".repeat(20000));
  assert.equal(aboutText(t).length, 5000);
});

test("a marquee can't nest inside a marquee", () => {
  const t = parse("<marquee>a<marquee>b</marquee></marquee>");
  assert.equal(walk(t).tags.size, 1);
  assert.equal(aboutText(t), "ab");
});
