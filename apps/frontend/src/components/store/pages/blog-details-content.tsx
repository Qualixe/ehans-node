import {
  BLOG_CATEGORIES,
  BLOG_CATEGORY_KEYS,
  type BlogCard,
  type ProductCard,
  type PublicBlogPost,
} from '@ehans/shared';
// Markup from design/ehans-mart/blog-details.html (classes kept); the article comes from
// Content → Blog posts, comments from Content → Comments.
import Link from 'next/link';
import { formatPrice, productUrl } from '@/lib/format';
import { BlogCommentForm } from '../blog/comment-form';
import { blogDate, initials } from './blog-content';

const postUrl = (slug: string) => `/blog/${slug}`;

/** A product card written into the article (<div data-product="slug"></div>). */
const PRODUCT_BLOCK = /<div data-product="([a-z0-9-]+)"><\/div>/;

function InlineProduct({ product }: { product: ProductCard }) {
  const href = productUrl(product.slug);
  return (
    <div className="blog-details-product ehans-blog-product">
      {product.image ? (
        <Link href={href} tabIndex={-1} aria-hidden="true">
          <img src={product.image.url} alt={product.image.alt || product.name} loading="lazy" />
        </Link>
      ) : null}
      <div className="blog-details-product-info">
        <p className="blog-details-product-title">
          <Link href={href}>{product.name}</Link>
        </p>
        <p className="blog-details-product-text ehans-blog-product-price">
          <strong>{formatPrice(product.price)}</strong>
          {product.compareAtPrice && product.compareAtPrice > product.price ? (
            <>
              {' '}
              <s>{formatPrice(product.compareAtPrice)}</s>
            </>
          ) : null}
          {product.discountPercent ? <span> -{product.discountPercent}%</span> : null}
        </p>
      </div>
      <Link href={href} className="btn blog-details-product-btn">
        {product.inStock ? 'Order now' : 'View product'}
      </Link>
    </div>
  );
}

/** The article (sanitized by the API) with its product cards drawn in place. */
function ArticleBody({ html, products }: { html: string; products: ProductCard[] }) {
  const parts = html.split(PRODUCT_BLOCK);
  if (parts.length === 1) {
    return <div className="blog-details-content" dangerouslySetInnerHTML={{ __html: html }} />;
  }
  // split() with a group: html, slug, html, slug, …, html
  return (
    <div className="blog-details-content">
      {parts.map((part, i) => {
        if (i % 2 === 0) {
          return part.trim() ? (
            <div key={i} className="ehans-blog-part" dangerouslySetInnerHTML={{ __html: part }} />
          ) : null;
        }
        const product = products.find((p) => p.slug === part);
        return product ? <InlineProduct key={i} product={product} /> : null;
      })}
    </div>
  );
}

/** One article: the template's layout plus approved comments and the comment form. */
export function BlogDetailsContent({
  post,
  posts,
  storeName,
}: {
  post: PublicBlogPost;
  /** every published article (sidebar: categories and recent posts) */
  posts: BlogCard[];
  storeName: string;
}) {
  const recent = posts.filter((p) => p.slug !== post.slug).slice(0, 3);
  return (
    <>
      <div className="blog-details-progress" aria-hidden="true">
        <span></span>
      </div>
      <section className="about-hero-section about-hero-compact blog-details-hero-section">
        <div className="container">
          <div className="about-hero-inner">
            <p className="about-hero-title">
              Blog <span>Details</span>
            </p>
          </div>
        </div>
      </section>
      <section className="blog-details-section">
        <div className="container">
          <div className="blog-details-wrapper">
            <article className="blog-details-article">
              <header className="blog-details-head">
                <span className="blog-details-cat">{BLOG_CATEGORIES[post.category]}</span>
                <h1 className="blog-details-title">{post.title}</h1>
                <div className="blog-details-meta">
                  <span className="blog-author-avatar">{initials(storeName)}</span>{' '}
                  <span>
                    <strong>{storeName} Team</strong>
                  </span>{' '}
                  <span>{blogDate(post.publishedAt)}</span> <span>{post.readMinutes} min read</span>
                </div>
              </header>
              {post.coverImage ? (
                <div className="blog-details-cover">
                  <img src={post.coverImage} alt={post.title} />
                </div>
              ) : null}
              <ArticleBody html={post.bodyHtml} products={post.products ?? []} />
              {post.product ? (
                <div className="blog-details-product">
                  {post.product.image ? (
                    <img src={post.product.image} alt={post.product.name} loading="lazy" />
                  ) : null}
                  <div className="blog-details-product-info">
                    <p className="blog-details-product-label">used in this article</p>
                    <p className="blog-details-product-title">{post.product.name}</p>
                    <p className="blog-details-product-text">{formatPrice(post.product.price)}</p>
                  </div>
                  <Link
                    href={productUrl(post.product.slug)}
                    className="btn blog-details-product-btn"
                  >
                    shop now
                  </Link>
                </div>
              ) : null}
              <div className="blog-details-footer">
                <div className="blog-details-tags">
                  <span>Category:</span> <Link href="/blog">{BLOG_CATEGORIES[post.category]}</Link>
                </div>
                <div className="blog-details-share">
                  <span>Share:</span>{' '}
                  <a
                    href="#"
                    className="blog-share-link"
                    data-share="facebook"
                    aria-label="Share on Facebook"
                  >
                    <svg viewBox="0 0 320 512" aria-hidden="true">
                      <path d="M279.14 288l14.22-92.66h-88.91v-60.13c0-25.35 12.42-50.06 52.24-50.06h40.42V6.26S260.43 0 225.36 0c-73.22 0-121.08 44.38-121.08 124.72v70.62H22.89V288h81.39v224h100.17V288z"></path>
                    </svg>
                  </a>{' '}
                  <a
                    href="#"
                    className="blog-share-link"
                    data-share="whatsapp"
                    aria-label="Share on WhatsApp"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M17.5 14.4c-.3-.1-1.8-.9-2-1s-.5-.1-.7.2l-.9 1.1c-.2.2-.3.2-.6.1a8 8 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.2.2 2.1 3.2 5 4.5 1.9.8 2.6.9 3.6.7.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4l-.7-.4ZM12 2a10 10 0 0 0-8.6 15L2 22l5.1-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-3-.2-.3A8.2 8.2 0 1 1 12 20.2Z"></path>
                    </svg>
                  </a>{' '}
                  <button
                    type="button"
                    className="blog-share-link blog-share-copy"
                    aria-label="Copy link"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"></path>
                      <path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"></path>
                    </svg>
                  </button>{' '}
                  <span className="blog-share-msg" aria-live="polite"></span>
                </div>
              </div>
              <div className="blog-details-author">
                <span className="blog-author-avatar">{initials(storeName)}</span>
                <div>
                  <p className="blog-author-name">{storeName} Team</p>
                  <p className="blog-details-author-text">
                    We test and use the products we sell every day. Our team shares simple, honest
                    tips to make life at home safer and easier for every Bangladeshi family.
                  </p>
                </div>
              </div>
              {post.previous || post.next ? (
                <nav className="blog-details-nav" aria-label="more articles">
                  {post.previous ? (
                    <Link href={postUrl(post.previous.slug)} className="blog-details-nav-link">
                      <span className="blog-details-nav-label">← previous article</span>{' '}
                      <span className="blog-details-nav-title">{post.previous.title}</span>
                    </Link>
                  ) : (
                    <span />
                  )}{' '}
                  {post.next ? (
                    <Link
                      href={postUrl(post.next.slug)}
                      className="blog-details-nav-link blog-details-nav-next"
                    >
                      <span className="blog-details-nav-label">next article →</span>{' '}
                      <span className="blog-details-nav-title">{post.next.title}</span>
                    </Link>
                  ) : null}
                </nav>
              ) : null}
              <section className="blog-comments" aria-labelledby="blog-comments-title">
                <h2 id="blog-comments-title" className="blog-comments-title">
                  Comments {post.comments.length ? <span>({post.comments.length})</span> : null}
                </h2>
                {post.comments.length ? (
                  <ul className="blog-comments-list">
                    {post.comments.map((c) => (
                      <li key={c.id} className="blog-comment">
                        <span className="blog-author-avatar">{initials(c.name)}</span>
                        <div>
                          <p className="blog-comment-head">
                            <strong>{c.name}</strong> <span>{blogDate(c.createdAt)}</span>
                          </p>
                          <p className="blog-comment-body">{c.body}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="blog-comments-empty">
                    No comments yet. Be the first to share your thoughts.
                  </p>
                )}
                <BlogCommentForm slug={post.slug} />
              </section>
            </article>
            <aside className="blog-details-sidebar">
              <form className="blog-sidebar-box blog-sidebar-search" action="/blog" role="search">
                <input
                  type="search"
                  name="q"
                  placeholder="Search articles…"
                  aria-label="Search articles"
                />{' '}
                <button type="submit" aria-label="Search">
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
                  </svg>
                </button>
              </form>
              {post.toc.length ? (
                <div className="blog-sidebar-box blog-sidebar-toc">
                  <p className="blog-sidebar-title">In this article</p>
                  <nav className="blog-toc-links" aria-label="table of contents">
                    {post.toc.map((t, i) => (
                      <a
                        key={t.id}
                        href={`#${t.id}`}
                        className={`blog-toc-link${i === 0 ? ' active' : ''}`}
                      >
                        {t.text}
                      </a>
                    ))}
                  </nav>
                </div>
              ) : null}
              <div className="blog-sidebar-box">
                <p className="blog-sidebar-title">Categories</p>
                <ul className="blog-sidebar-cats">
                  {BLOG_CATEGORY_KEYS.map((key) => (
                    <li key={key}>
                      <Link href="/blog">
                        {BLOG_CATEGORIES[key]}{' '}
                        <span>{posts.filter((p) => p.category === key).length}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              {recent.length ? (
                <div className="blog-sidebar-box">
                  <p className="blog-sidebar-title">Recent Posts</p>
                  <ul className="blog-sidebar-posts">
                    {recent.map((p) => (
                      <li key={p.slug}>
                        <Link href={postUrl(p.slug)} className="blog-sidebar-post">
                          {p.coverImage ? <img src={p.coverImage} alt="" loading="lazy" /> : null}{' '}
                          <span>
                            <span className="blog-sidebar-post-title">{p.title}</span>{' '}
                            <span className="blog-sidebar-post-date">
                              {blogDate(p.publishedAt)}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <Link href="/collections" className="blog-sidebar-promo">
                <img src="/assets/images/category-baby-safety.jpg" alt="" loading="lazy" />{' '}
                <span className="blog-sidebar-promo-content">
                  <span className="blog-sidebar-promo-label">shop</span>{' '}
                  <span className="blog-sidebar-promo-title">Everything From The Guides</span>{' '}
                  <span className="blog-sidebar-promo-btn">shop collections →</span>
                </span>
              </Link>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
