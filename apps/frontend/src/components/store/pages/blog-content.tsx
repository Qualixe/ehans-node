import { BLOG_CATEGORIES, BLOG_CATEGORY_KEYS, type BlogCard } from '@ehans/shared';
// Markup from design/ehans-mart/blog.html (classes kept); the articles come from Content → Blog posts.
import Link from 'next/link';

export const blogDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', {
    timeZone: 'Asia/Dhaka',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

/** Initials for the author circle ("Ehans Mart" → EM). */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

const postUrl = (slug: string) => `/blog/${slug}`;

/** The blog page: featured article, category tabs (client-side filter), article cards. */
export function BlogContent({ posts, storeName }: { posts: BlogCard[]; storeName: string }) {
  const featured = posts.find((p) => p.isFeatured) ?? posts[0] ?? null;
  return (
    <>
      <section className="about-hero-section about-hero-compact blog-hero-section">
        <div className="container">
          <div className="about-hero-inner">
            <h1 className="about-hero-title">
              Our <span>Blog</span>
            </h1>
            <form className="blog-search" role="search">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7"></circle>
                <path d="m20 20-3.5-3.5"></path>
              </svg>{' '}
              <input
                type="search"
                className="blog-search-input"
                placeholder="Search articles… e.g. kitchen, baby"
                aria-label="Search articles"
              />
            </form>
          </div>
        </div>
      </section>
      {featured ? (
        <section className="blog-featured-section">
          <div className="container">
            <article className="blog-featured">
              <Link href={postUrl(featured.slug)} className="blog-featured-img">
                {featured.coverImage ? (
                  <img src={featured.coverImage} alt={featured.title} loading="lazy" />
                ) : null}{' '}
                <span className="blog-featured-badge">featured</span>
              </Link>
              <div className="blog-featured-content">
                <p className="blog-meta">
                  <span className="blog-meta-cat">{BLOG_CATEGORIES[featured.category]}</span>
                  <span>{blogDate(featured.publishedAt)}</span>
                  <span>{featured.readMinutes} min read</span>
                </p>
                <h2 className="blog-featured-title">
                  <Link href={postUrl(featured.slug)}>{featured.title}</Link>
                </h2>
                <p className="blog-featured-text">{featured.excerpt}</p>
                {featured.highlights.length ? (
                  <ul className="blog-featured-points">
                    {featured.highlights.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                ) : null}
                <div className="blog-author">
                  <span className="blog-author-avatar">{initials(storeName)}</span>
                  <div>
                    <p className="blog-author-name">{storeName} Team</p>
                    <p className="blog-author-role">{BLOG_CATEGORIES[featured.category]}</p>
                  </div>
                  <Link href={postUrl(featured.slug)} className="btn blog-featured-btn">
                    read article
                  </Link>
                </div>
              </div>
            </article>
          </div>
        </section>
      ) : null}
      <section className="blog-section">
        <div className="container">
          <div className="about-heading about-heading-row">
            <div>
              <p className="about-subtitle">latest articles</p>
              <h2 className="about-title">From Our Blog</h2>
            </div>
            <div className="blog-tabs" role="tablist" aria-label="Blog categories">
              <button type="button" className="blog-tab active" data-blog-tab="all">
                All
              </button>
              {BLOG_CATEGORY_KEYS.map((key) => (
                <button key={key} type="button" className="blog-tab" data-blog-tab={key}>
                  {BLOG_CATEGORIES[key]}
                </button>
              ))}
            </div>
          </div>
          <div className="blog-items">
            {/* every article; the featured one (already shown above) only appears when filtering */}
            {posts.map((p) => (
              <article
                key={p.slug}
                className="blog-card"
                data-blog-cat={p.category}
                data-blog-featured={p === featured ? '' : undefined}
                hidden={p === featured}
              >
                <Link href={postUrl(p.slug)} className="blog-card-img">
                  {p.coverImage ? <img src={p.coverImage} alt={p.title} loading="lazy" /> : null}{' '}
                  <span className="blog-card-tag">{BLOG_CATEGORIES[p.category]}</span>
                </Link>
                <div className="blog-card-content">
                  <p className="blog-meta">
                    <span>{blogDate(p.publishedAt)}</span>
                    <span>{p.readMinutes} min read</span>
                  </p>
                  <h3 className="blog-card-title">
                    <Link href={postUrl(p.slug)}>{p.title}</Link>
                  </h3>
                  <p className="blog-card-text">{p.excerpt}</p>
                  <Link href={postUrl(p.slug)} className="blog-read-more">
                    read more <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </article>
            ))}
          </div>
          <div className="blog-empty" hidden={posts.length > 0}>
            <p className="blog-empty-title">
              {posts.length ? 'No articles found' : 'No articles yet'}
            </p>
            <p className="blog-empty-text">
              {posts.length
                ? 'Try another word or category.'
                : 'New guides and tips are on the way.'}
            </p>
          </div>
          <div className="blog-more" hidden>
            <button type="button" className="btn blog-more-btn">
              load more articles
            </button>
          </div>
        </div>
      </section>
      <section className="blog-newsletter-section">
        <div className="container">
          <div className="blog-newsletter">
            <div className="blog-newsletter-content">
              <p className="about-subtitle">stay updated</p>
              <h2 className="about-title">Get New Tips & Offers First</h2>
              <p className="about-text">
                Join our list for helpful guides, new arrivals and special discounts. No spam — only
                useful stuff, once a week.
              </p>
            </div>
            <form className="blog-newsletter-form" noValidate>
              <div className="blog-newsletter-field">
                <input
                  type="email"
                  name="email"
                  placeholder="Enter your email address"
                  aria-label="Email address"
                  autoComplete="email"
                />{' '}
                <button type="submit" className="btn blog-newsletter-btn">
                  subscribe
                </button>
              </div>
              <p className="blog-newsletter-msg" aria-live="polite"></p>
            </form>
          </div>
        </div>
      </section>
    </>
  );
}
