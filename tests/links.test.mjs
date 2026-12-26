import test from "node:test";
import assert from "node:assert/strict";
import { linkify } from "../src/links.mjs";

const link = (url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
const hrefs = (html) => [...html.matchAll(/<a href="([^"]*)"/g)].map(([, url]) => url);

test("https addresses become links and punctuation stays out", () => {
  assert.equal(linkify("See https://example.org/a."), `See ${link("https://example.org/a")}.`);
  assert.equal(linkify("请看https://example.org/a。谢谢"), `请看${link("https://example.org/a")}。谢谢`);
  assert.equal(linkify("（https://example.org/a）"), `（${link("https://example.org/a")}）`);
  assert.equal(linkify("(https://example.org/a)"), `(${link("https://example.org/a")})`);
  assert.equal(linkify("https://example.org/a_(b)"), link("https://example.org/a_(b)"));
});

test("nothing else becomes a link, and everything is escaped", () => {
  for (const text of ["javascript:alert(1)", "http://example.org", "https://", "www.example.org", "data:text/html,x", "https://.", "https:///a", "https://例子.org"])
    assert.doesNotMatch(linkify(text), /<a/, text);
  assert.equal(linkify("<b>&</b>"), "&lt;b&gt;&amp;&lt;/b&gt;");
  const html = linkify('https://a.example/?q=1&b="><img src=x onerror=alert(1)>');
  assert.match(html, /href="https:\/\/a\.example\/\?q=1&amp;b="/);
  assert.doesNotMatch(html, /<img/);
});

test("Chinese text ends an address with no space or punctuation between them", () => {
  assert.equal(linkify("https://example.org/a报名"), `${link("https://example.org/a")}报名`);
  assert.equal(linkify("https://example.org/a，https://example.org/b；"), `${link("https://example.org/a")}，${link("https://example.org/b")}；`);
  assert.equal(linkify("https://example.org/a(见附件)"), `${link("https://example.org/a")}(见附件)`);
});

test("closing punctuation and quote marks stay out, however many", () => {
  for (const tail of [",", ";", ":", "!", "?", "...", "?!", "'", ").", "],", "”", "…", ")。"])
    assert.equal(linkify(`https://example.org/a${tail}`), `${link("https://example.org/a")}${tail.replace("'", "&#39;")}`, tail);
  assert.equal(linkify('"https://example.org/a"'), `&quot;${link("https://example.org/a")}&quot;`);
  assert.equal(linkify("https://example.org/a/?x=1.5#top"), link("https://example.org/a/?x=1.5#top"));
});

test("an address ends at the first closing bracket it did not open", () => {
  assert.equal(linkify("(https://example.org/a_(b))"), `(${link("https://example.org/a_(b)")})`);
  assert.equal(linkify("(https://example.org/a_(b).)"), `(${link("https://example.org/a_(b)")}.)`);
  assert.equal(linkify("[https://example.org/a](https://example.org/b)"), `[${link("https://example.org/a")}](${link("https://example.org/b")})`);
  assert.equal(linkify("https://example.org/?a[]=1"), link("https://example.org/?a[]=1"));
});

test("capitals, a user name and a port are kept as typed", () => {
  for (const url of ["HTTPS://EXAMPLE.ORG/A", "https://sam@example.org/a", "https://example.org:8443/a", "https://example.org/@sam"])
    assert.equal(linkify(url), link(url));
});

test("line breaks stay, and each address in a message is its own link", () => {
  assert.equal(linkify("One\n\nhttps://example.org/a\nhttps://example.org/b\r\nTwo"), `One\n\n${link("https://example.org/a")}\n${link("https://example.org/b")}\r\nTwo`);
  const many = Array.from({ length: 100 }, (_, i) => `https://e.org/${i}`);
  assert.deepEqual(hrefs(linkify(many.join(" "))), many);
});

test("no text at all is no text", () => {
  for (const text of ["", null, undefined]) assert.equal(linkify(text), "");
});

test("a message that is one long address is one link, and hostile text is quick", () => {
  const long = `https://example.org/${"a".repeat(1980)}`;
  assert.equal(linkify(long), link(long));
  const started = performance.now();
  for (const text of ["https://a)", "https://a(", "https://", "https://a.", "(", "."]) linkify(text.repeat(20_000));
  linkify(`https://a${".".repeat(200_000)}`);
  linkify(`https://a${"(".repeat(200_000)}`);
  assert.ok(performance.now() - started < 3_000, "slow on hostile text");
});

test("each link can have an id of its own, so a redraw finds it again", () => {
  assert.match(linkify("https://a.org https://b.org", { id: 'x"1' }), /^<a [^>]* id="x&quot;1-0">https:\/\/a\.org<\/a> <a [^>]* id="x&quot;1-1">/);
});
