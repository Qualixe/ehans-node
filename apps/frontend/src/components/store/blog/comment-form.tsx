'use client';

import { BLOG_LIMITS } from '@ehans/shared';
import { type FormEvent, useState, useTransition } from 'react';
import { postBlogComment } from '@/lib/blog-actions';

/** Leave a comment (it appears after the team approves it; the message says so honestly). */
export function BlogCommentForm({ slug }: { slug: string }) {
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [sent, setSent] = useState(false);
  const [sending, startSending] = useTransition();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problems: string[] = [];
    if (name.trim().length < 2) problems.push('Please enter your name.');
    if (body.trim().length < 3) problems.push('Please write a comment.');
    setErrors(problems);
    if (problems.length) return;
    startSending(async () => {
      const result = await postBlogComment(slug, { name: name.trim(), body: body.trim() });
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      setSent(true);
      setBody('');
    });
  };

  if (sent) {
    return (
      <div className="blog-comment-sent" role="status">
        <p>
          <strong>Thank you, {name.trim().split(/\s+/)[0]}!</strong> Your comment will appear here
          once our team has checked it.
        </p>
        <button type="button" className="blog-comment-again" onClick={() => setSent(false)}>
          write another comment
        </button>
      </div>
    );
  }

  return (
    <form className="blog-comment-form" onSubmit={submit} noValidate>
      <p className="blog-comment-form-title">Leave a comment</p>
      <div className="buy-now-popup-field">
        <label htmlFor="comment_name">Name*</label>
        <input
          id="comment_name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={100}
          autoComplete="name"
        />
      </div>
      <div className="buy-now-popup-field">
        <label htmlFor="comment_body">Comment*</label>
        <textarea
          id="comment_body"
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={BLOG_LIMITS.comment}
        />
      </div>
      {errors.length ? (
        <div role="alert">
          {errors.map((m) => (
            <p key={m} className="buy-now-popup-error checkout-alert">
              {m}
            </p>
          ))}
        </div>
      ) : null}
      <button type="submit" className="btn primary-btn" disabled={sending} aria-busy={sending}>
        {sending ? 'Sending…' : 'post comment'}
      </button>
      <p className="blog-comment-note">Comments are checked by our team before they appear.</p>
    </form>
  );
}
