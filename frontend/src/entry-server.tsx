import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";

import App, { type InitialBlogData } from "./App";
import { buildAbsoluteUrl, ServerSeoContext, type SeoConfig } from "./lib/seo";

function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function SeoHead({ seo }: { seo: SeoConfig }) {
  const url = buildAbsoluteUrl(seo.path);
  const image = buildAbsoluteUrl(seo.imagePath ?? "/images/park-city-ski-resort.webp");
  return <>
    <title>{seo.title}</title>
    <meta name="description" content={seo.description} />
    <meta name="robots" content={seo.noindex ? "noindex, nofollow, noarchive" : "index, follow, max-image-preview:large"} />
    <link rel="canonical" href={url} />
    <meta property="og:title" content={seo.title} />
    <meta property="og:description" content={seo.description} />
    <meta property="og:type" content={seo.ogType ?? "website"} />
    <meta property="og:url" content={url} />
    <meta property="og:image" content={image} />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content={seo.title} />
    <meta name="twitter:description" content={seo.description} />
    <meta name="twitter:image" content={image} />
    {seo.imageAlt ? <meta name="twitter:image:alt" content={seo.imageAlt} /> : null}
    {seo.extraMeta?.map((meta, index) => <meta key={index} {...meta} data-seo-extra="true" />)}
    {seo.jsonLd ? <script id="seo-structured-data" type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(seo.jsonLd) }} /> : null}
  </>;
}

export function renderPage(template: string, data: InitialBlogData): string {
  // Collect metadata from the same page hook used during browser navigation.
  const seo: { current?: SeoConfig } = {};
  const body = renderToString(
    <ServerSeoContext.Provider value={seo}>
      <StaticRouter location={data.path}>
        <App initialBlogData={data} />
      </StaticRouter>
    </ServerSeoContext.Provider>,
  );
  if (!seo.current) throw new Error("Blog page did not provide metadata.");

  // Replace homepage defaults rather than leaving conflicting tags in page source.
  const html = template
    .replace(/<title>[\s\S]*?<\/title>/gi, "")
    .replace(/<meta\b[^>]*>/gi, (tag) =>
      /(?:name|property)=["'](?:description|robots|og:[^"']+|twitter:[^"']+)["']/i.test(tag) ? "" : tag)
    .replace(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi, "");

  return html
    .replace("</head>", () => `${renderToStaticMarkup(<SeoHead seo={seo.current!} />)}</head>`)
    .replace('<body>', '<body class="public-site">')
    .replace('<div id="root"></div>', () => `<div id="root">${body}</div>`)
    .replace("</body>", () => `<script id="initial-blog-data" type="application/json">${safeJson(data)}</script></body>`);
}
