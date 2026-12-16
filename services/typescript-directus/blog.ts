import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import type { ReadableStream } from 'node:stream/web'
import type { DatabaseRef } from '@encore.dev/sdk/storage/postgres'
import sanitizeHtml from 'sanitize-html'
import { files } from './storage.ts'

type Post = { title: string; slug: string; published_on: string | null; cover: string | null; body: string | null }

// Post bodies are HTML written in the Studio. They are cut down to formatting,
// links and images, and the pages allow no scripts on top of that.
const sanitize = (html: string) =>
  sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img'],
    allowedSchemes: ['http', 'https', 'mailto'],
  })

const pageHeaders = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy':
    "default-src 'none'; img-src 'self' https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
}

// Covers are uploads, so they are sent as downloads that can't run, which an
// <img> still displays.
const imageHeaders = {
  'content-disposition': 'attachment',
  'content-security-policy': "default-src 'none'; sandbox",
  'x-content-type-options': 'nosniff',
}

/**
 * Creates the `posts` collection with a few sample posts, the first time
 * Directus starts on an empty database.
 */
export async function seedBlog() {
  const { CollectionsService, RelationsService, ItemsService } = await import('@directus/api/services/index')
  const { getSchema } = await import('@directus/api/utils/get-schema')

  await new CollectionsService({ schema: await getSchema() }).createOne({
    collection: 'posts',
    meta: {
      icon: 'article',
      note: 'Published posts appear on the blog at /{{name}}/blog',
      display_template: '{{title}}',
      sort_field: null,
      archive_field: 'status',
      archive_value: 'archived',
      unarchive_value: 'draft',
    },
    schema: {},
    fields: [
      { field: 'id', type: 'integer', meta: { hidden: true, readonly: true }, schema: { is_primary_key: true, has_auto_increment: true } },
      {
        field: 'status',
        type: 'string',
        schema: { default_value: 'draft', is_nullable: false },
        meta: {
          width: 'half',
          interface: 'select-dropdown',
          display: 'labels',
          options: {
            choices: [
              { text: 'Published', value: 'published' },
              { text: 'Draft', value: 'draft' },
              { text: 'Archived', value: 'archived' },
            ],
          },
        },
      },
      { field: 'published_on', type: 'date', meta: { width: 'half', interface: 'datetime' }, schema: {} },
      { field: 'title', type: 'string', meta: { interface: 'input', required: true }, schema: { is_nullable: false } },
      {
        field: 'slug',
        type: 'string',
        meta: { interface: 'input', required: true, options: { slug: true }, note: 'The last part of the post URL' },
        schema: { is_nullable: false, is_unique: true },
      },
      { field: 'cover', type: 'uuid', meta: { interface: 'file-image', special: ['file'] }, schema: {} },
      { field: 'body', type: 'text', meta: { interface: 'input-rich-text-html' }, schema: {} },
    ],
  })

  await new RelationsService({ schema: await getSchema() }).createOne({
    collection: 'posts',
    field: 'cover',
    related_collection: 'directus_files',
    schema: { on_delete: 'SET NULL' },
  })

  const today = new Date().toISOString().slice(0, 10)
  await new ItemsService('posts', { schema: await getSchema() }).createMany([
    {
      status: 'published',
      published_on: today,
      title: 'Hello from Directus on Encore',
      slug: 'hello',
      body: '<p>This post lives in Postgres and is edited in the Directus Studio. Change it there and reload this page.</p>',
    },
    {
      status: 'published',
      published_on: today,
      title: 'Add a cover image',
      slug: 'cover-images',
      body: '<p>Images you upload in the Studio are stored in an object storage bucket, S3 or Cloud Storage once deployed.</p>',
    },
    {
      status: 'draft',
      title: 'A draft that is not on the blog yet',
      slug: 'draft',
      body: '<p>Set the status to Published to show it on the blog.</p>',
    },
  ])
}

/**
 * Serves the published posts at `<prefix>/blog`, and their cover images from
 * the bucket. Returns false for any other path, which Directus handles.
 */
export function blogHandler(db: DatabaseRef, prefix: string) {
  const page = (title: string, content: string) =>
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title>
<style>body{font:17px/1.6 system-ui,sans-serif;max-width:42rem;margin:3rem auto;padding:0 1rem;color:#222}a{color:#6644ff}img{max-width:100%;border-radius:8px}time{color:#777;font-size:.9em}article{margin-bottom:2.5rem}</style>
</head><body>${content}</body></html>`

  const cover = (post: Post) => (post.cover ? `<img src="${prefix}/blog/images/${post.cover}" alt="">` : '')
  const date = (post: Post) => (post.published_on ? `<time>${post.published_on}</time>` : '')

  return async (req: IncomingMessage, res: ServerResponse) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname
    if (req.method !== 'GET' || (path !== '/blog' && !path.startsWith('/blog/'))) return false

    const image = path.match(/^\/blog\/images\/([0-9a-f-]{36})$/)
    if (image) {
      const file = await db.queryRow<{ filename_disk: string; type: string }>`
        SELECT filename_disk, type FROM directus_files
        WHERE id = ${image[1]} AND id IN (SELECT cover FROM posts WHERE status = 'published')`
      if (!file) return notFound(res)
      const download = await files.download(file.filename_disk)
      res.writeHead(200, { ...imageHeaders, 'content-type': file.type })
      Readable.fromWeb(download.stream() as ReadableStream).pipe(res)
      return true
    }

    const slug = path.match(/^\/blog\/([^/]+)$/)?.[1]
    if (slug) {
      const post = await db.queryRow<Post>`
        SELECT title, slug, published_on::text, cover, body FROM posts
        WHERE slug = ${decodeURIComponent(slug)} AND status = 'published'`
      if (!post) return notFound(res)
      res.writeHead(200, pageHeaders)
      res.end(page(post.title, `<p><a href="${prefix}/blog">← All posts</a></p><h1>${escape(post.title)}</h1>${date(post)}${cover(post)}${sanitize(post.body ?? '')}`))
      return true
    }

    const posts = await db.queryAll<Post>`
      SELECT title, slug, published_on::text, cover, body FROM posts
      WHERE status = 'published' ORDER BY published_on DESC NULLS LAST, id DESC`
    const list = posts
      .map((p) => `<article><h2><a href="${prefix}/blog/${encodeURIComponent(p.slug)}">${escape(p.title)}</a></h2>${date(p)}${cover(p)}</article>`)
      .join('')
    res.writeHead(200, pageHeaders)
    res.end(page('Blog', `<h1>Blog</h1>${list || '<p>No published posts yet.</p>'}<p><a href="${prefix}/admin">Edit posts in the Studio</a></p>`))
    return true
  }
}

function notFound(res: ServerResponse) {
  res.writeHead(404, { 'content-type': 'text/plain' })
  res.end('Not found')
  return true
}

function escape(text: string) {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}
