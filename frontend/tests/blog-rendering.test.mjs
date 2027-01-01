import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { createBlogServer } from "../server.mjs";

const post = {
  id: 1,
  title: "Best Walk-In & No-Reservation Restaurants in Park City (2027 Guide)",
  slug: "no-reservation-restaurants-park-city",
  summary: "Where to eat in Park City without a reservation: walk-in spots for families and adults, with contact information",
  author: "Test Author",
  body_markdown: "## Family restaurants\n\n[Sammy's Bistro](https://example.com/sammys) welcomes families.\n\n## Adult dining\n\nFull article text at the end.",
  published: true,
  published_at: "2026-10-17T00:00:00Z",
  created_at: "2026-10-17T00:00:00Z",
  updated_at: "2026-10-17T00:00:00Z",
};
let backend;
let renderer;
let base;
let fail = false;
let currentPost = post;
const paths = [];

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return `http://127.0.0.1:${server.address().port}`;
}

before(async () => {
  backend = createServer((request, response) => {
    paths.push(request.url);
    response.setHeader("Content-Type", "application/json");
    if (fail) response.writeHead(500).end('{}');
    else if (request.url === "/api/public/blog-posts") response.end(JSON.stringify([currentPost]));
    else if (request.url === `/api/public/blog-posts/${post.slug}`) response.end(JSON.stringify(currentPost));
    else response.writeHead(404).end('{"detail":"Post not found."}');
  });
  const backendUrl = await listen(backend);
  const template = await readFile(new URL("../dist/client/index.html", import.meta.url), "utf8");
  renderer = createBlogServer({ template, backendUrl });
  base = await listen(renderer);
});
after(async () => {
  await Promise.all([backend, renderer].map((server) => new Promise((resolve) => server.close(resolve))));
});

function initialData(html) {
  return JSON.parse(html.match(/<script id="initial-blog-data" type="application\/json">(.*?)<\/script>/s)[1]);
}

test("initial response has article metadata, canonical and structured data without homepage defaults", async () => {
  const response = await fetch(`${base}/blog/${post.slug}`);
  assert.equal(response.status, 200);
  const html = await response.text();
  const head = html.split("</head>")[0];
  assert.match(head, /<title>Best Walk-In &amp; No-Reservation Restaurants/);
  assert.ok(head.includes(`name="description" content="${post.summary}"`));
  assert.ok(head.includes(`rel="canonical" href="https://parkcityskiout.com/blog/${post.slug}"`));
  assert.equal((head.match(/<title>/g) ?? []).length, 1);
  assert.equal((head.match(/name="description"/g) ?? []).length, 1);
  assert.equal((head.match(/rel="canonical"/g) ?? []).length, 1);
  assert.ok(!head.includes('href="https://parkcityskiout.com/"'));
  assert.ok(!head.includes("Experience a true ski-in/ski-out vacation"));
  const structured = JSON.parse(head.match(/id="seo-structured-data"[^>]*>(.*?)<\/script>/s)[1]);
  assert.equal(structured["@type"], "BlogPosting");
  assert.equal(structured.headline, post.title);
});

test("full article, real H2 headings and clickable names are present outside hydration JSON", async () => {
  const html = await (await fetch(`${base}/blog/${post.slug}`)).text();
  const article = html.match(/<article class="blog-post">(.*?)<\/article>/s)[1];
  assert.match(article, /<h2>Family restaurants<\/h2>/);
  assert.match(article, /<h2>Adult dining<\/h2>/);
  assert.match(article, /<a href="https:\/\/example.com\/sammys">Sammy&#x27;s Bistro<\/a>/);
  assert.match(article, /Full article text at the end\./);
  assert.deepEqual(initialData(html).post, post);
});

test("blog listing contains crawlable article links and its own metadata", async () => {
  const html = await (await fetch(`${base}/blog`)).text();
  assert.match(html, /<title>Park City Blog \| Guides, Trip Notes, and Condo Advice<\/title>/);
  assert.ok(html.includes(`href="/blog/${post.slug}"`));
  assert.deepEqual(initialData(html).posts, [post]);
});

test("edits appear on the next request without a rebuild", async () => {
  currentPost = { ...post, body_markdown: "## Updated article\n\nNewly published text." };
  try {
    const html = await (await fetch(`${base}/blog/${post.slug}`)).text();
    assert.match(html, /<h2>Updated article<\/h2>/);
    assert.match(html, /Newly published text\./);
  } finally { currentPost = post; }
});

test("unpublished or missing posts return a genuine 404 and noindex", async () => {
  const response = await fetch(`${base}/blog/missing-or-draft`);
  assert.equal(response.status, 404);
  const html = await response.text();
  assert.match(html, /name="robots" content="noindex, nofollow, noarchive"/);
  assert.match(html, /<h1 class="page-title">Page Not Found<\/h1>/);
  assert.equal(initialData(html).notFound, true);
  assert.ok(paths.every((path) => path.startsWith("/api/public/blog-posts")));
});

test("API failures return retryable 503 instead of empty indexable content", async () => {
  fail = true;
  try {
    const response = await fetch(`${base}/blog/${post.slug}`);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("retry-after"), "30");
    assert.ok(!(await response.text()).includes('id="root"'));
  } finally { fail = false; }
});

test("article strings cannot break out of hydration or JSON-LD script tags", async () => {
  const attack = '</script><script>alert("injected")</script>';
  currentPost = { ...post, title: attack, body_markdown: `## Safe heading\n\n${attack}\n\n[Unsafe](javascript:alert(1))` };
  try {
    const html = await (await fetch(`${base}/blog/${post.slug}`)).text();
    assert.ok(!html.includes(attack));
    assert.ok(!html.includes('href="javascript:'));
    assert.equal(initialData(html).post.title, attack);
  } finally { currentPost = post; }
});

test("HEAD works and non-blog routes are not rendered", async () => {
  const response = await fetch(`${base}/blog/${post.slug}`, { method: "HEAD" });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "");
  assert.equal((await fetch(`${base}/admin`)).status, 404);
  assert.equal((await fetch(`${base}/blog`, { method: "POST" })).status, 405);
});
