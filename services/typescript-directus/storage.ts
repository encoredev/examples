import { Readable } from 'node:stream'
import type { ReadableStream } from 'node:stream/web'
import { Bucket } from '@encore.dev/sdk/storage/objects'

/** Files uploaded to Directus, stored in a bucket Encore provisions. */
export const files = new Bucket('{{kebab}}-files')

type Range = { start?: number; end?: number }

/** A Directus storage driver that keeps files in the Encore bucket. */
export class EncoreBucketDriver {
  async read(path: string, options?: { range?: Range }) {
    const { start, end } = options?.range ?? {}
    const range =
      start !== undefined || end !== undefined
        ? { offset: start ?? 0, length: end === undefined ? undefined : end - (start ?? 0) + 1 }
        : undefined
    const download = await files.download(path, { range })
    return Readable.fromWeb(download.stream() as ReadableStream)
  }

  async write(path: string, content: Readable, type?: string) {
    await files.uploadStream(path, content, { contentType: type })
  }

  async delete(path: string) {
    await files.remove(path)
  }

  async stat(path: string) {
    const attrs = await files.attrs(path)
    return { size: attrs.size, modified: attrs.lastModified ?? new Date() }
  }

  async exists(path: string) {
    return files.exists(path)
  }

  async copy(src: string, dest: string) {
    const download = await files.download(src)
    await files.uploadStream(dest, download.stream(), { contentType: download.contentType })
  }

  async move(src: string, dest: string) {
    await this.copy(src, dest)
    await files.remove(src)
  }

  async *list(prefix = '') {
    for await (const entry of files.list({ prefix })) yield entry.name
  }
}
