import { describe, expect, it } from "vitest";
import { headHtml, pageHead, robotsTxt, sitemapXml } from "./seo";

const SITE = "https://footconnect.example";

describe("pageHead", () => {
  it("gives the French home page its own title, description and share image", () => {
    const head = pageHead({ route: { page: "home", locale: "fr" }, locale: "fr" }, SITE);

    expect(head.lang).toBe("fr");
    expect(head.title).toBe("FootConnect : trouvez une équipe à battre");
    expect(head.description).toContain("Alger");
    expect(head.canonical).toBe("https://footconnect.example/");
    expect(head.image).toBe("https://footconnect.example/share/home-fr.jpg");
    expect(head.indexable).toBe(true);
  });

  it("gives the English Pitch Owner page a different title, description and share image", () => {
    const head = pageHead({ route: { page: "pitchOwners", locale: "en" }, locale: "en" }, SITE);

    expect(head.title).toBe("FootConnect for Pitch Owners");
    expect(head.description).toContain("Pitch");
    expect(head.canonical).toBe("https://footconnect.example/en/pitch-owners");
    expect(head.image).toBe("https://footconnect.example/share/pitch-owners-en.jpg");
  });

  it("links each page to the same page in every language, with French as the default", () => {
    const head = pageHead({ route: { page: "pitchOwners", locale: "en" }, locale: "en" }, SITE);

    expect(head.alternates).toEqual([
      { hreflang: "fr", href: "https://footconnect.example/pitch-owners" },
      { hreflang: "en", href: "https://footconnect.example/en/pitch-owners" },
      { hreflang: "x-default", href: "https://footconnect.example/pitch-owners" },
    ]);
  });

  it("keeps a missing page out of search results", () => {
    const head = pageHead({ route: null, locale: "en" }, SITE);

    expect(head.title).toBe("Page not found | FootConnect");
    expect(head.indexable).toBe(false);
    expect(head.canonical).toBeNull();
    expect(head.alternates).toEqual([]);
  });

  it("keeps the Join page out of search results, and gives it no address without its Team code", () => {
    const head = pageHead({ route: { page: "join", locale: "en" }, locale: "en" }, SITE);

    expect(head.title).toBe("You're invited to a Team | FootConnect");
    expect(head.image).toBe("https://footconnect.example/share/join-en.jpg");
    expect(head.indexable).toBe(false);
    expect(head.canonical).toBeNull();
    expect(head.alternates).toEqual([]);
  });

  it("ignores a trailing slash on the site URL", () => {
    const head = pageHead({ route: { page: "home", locale: "en" }, locale: "en" }, `${SITE}/`);
    expect(head.canonical).toBe("https://footconnect.example/en");
  });
});

describe("headHtml", () => {
  it("writes the tags search engines and link previews read", () => {
    const html = headHtml(
      pageHead({ route: { page: "home", locale: "en" }, locale: "en" }, SITE),
    );

    expect(html).toContain("<title>FootConnect: find a Team to beat</title>");
    expect(html).toContain('<link rel="canonical" href="https://footconnect.example/en" />');
    expect(html).toContain('<link rel="alternate" hreflang="fr" href="https://footconnect.example/" />');
    expect(html).toContain('<meta property="og:image" content="https://footconnect.example/share/home-en.jpg" />');
    expect(html).toContain('<meta property="og:locale" content="en_US" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).not.toContain("noindex");
  });

  it("escapes copy so a quote or ampersand cannot break a tag", () => {
    const head = pageHead({ route: { page: "home", locale: "en" }, locale: "en" }, SITE);
    const html = headHtml({ ...head, title: 'A & B <"c">', description: 'Say "hi" & go' });

    expect(html).toContain("<title>A &amp; B &lt;&quot;c&quot;&gt;</title>");
    expect(html).toContain('<meta name="description" content="Say &quot;hi&quot; &amp; go" />');
  });

  it("marks a missing page noindex", () => {
    const html = headHtml(pageHead({ route: null, locale: "fr" }, SITE));
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).not.toContain('rel="canonical"');
  });
});

describe("sitemapXml", () => {
  it("lists every route but the Join page once, each with its language alternates", () => {
    const xml = sitemapXml(SITE);

    const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    expect(locations).toEqual([
      "https://footconnect.example/",
      "https://footconnect.example/pitch-owners",
      "https://footconnect.example/privacy",
      "https://footconnect.example/delete-account",
      "https://footconnect.example/en",
      "https://footconnect.example/en/pitch-owners",
      "https://footconnect.example/en/privacy",
      "https://footconnect.example/en/delete-account",
    ]);
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="en" href="https://footconnect.example/en/pitch-owners" />',
    );
  });
});

describe("robotsTxt", () => {
  it("allows crawling and points to the sitemap", () => {
    expect(robotsTxt(SITE)).toBe(
      "User-agent: *\nAllow: /\n\nSitemap: https://footconnect.example/sitemap.xml\n",
    );
  });
});
