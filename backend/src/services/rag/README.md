# Document loading, chunking, and in-memory embeddings

The document pipeline reads local Markdown, preserves its structure, and produces bounded pieces. The optional `getIndexedChunks()` entry point also embeds those pieces and caches them in memory. The `rag:chunk` command still loads only the tokenizer. Neither path writes to the database or changes chat behavior.

The seven files in `backend/knowledge-base/` describe **Relay Market, a fictional shop**. They are sample source material, not operational promises about a real merchant. The policies distinguish editing an order record from charging money, shipping goods, or issuing a refund. The app has no integrated payment gateway or carrier. Replace these documents with verified company policies before using them for real customer support.

## Providing documents

Put your company documents directly in **`backend/knowledge-base/`** as UTF-8 `.md` files. Use your file manager to copy them there or edit them in your editor. The existing policy documents are examples you can replace; add files such as `product-guide.md` for additional topics. The folder's `README.txt` explains this workflow and is ignored by the loader.

`getIndexedChunks()` reads that folder automatically when the backend needs the index. It accepts no document text from a terminal or request body. Each source file passes through loading, chunking, embedding, and the in-memory cache. New and edited files are picked up on the next index request, unchanged files reuse their vectors, and deleted files are removed.

The backend Docker image includes the folder. Docker Compose additionally mounts the host folder read-only at `/app/knowledge-base`, including when the development override is used. Local file edits are visible to the container without rebuilding. A standalone image needs rebuilding to include later document changes unless the folder is mounted. The terminal `rag:chunk` command is only a way to inspect output; its input is the same folder.

## Files

- `types.ts`: document, chunk, configuration, tokenizer, and source-range interfaces.
- `documents.ts`: independent Markdown file loader.
- `tokenizer.ts`: reusable MiniLM tokenizer adapter and model input limit.
- `markdown.ts`: heading, fence, FAQ, and paragraph boundaries.
- `chunking.ts`: recursive splitting, token checks, packing, and overlap.
- `embedding.ts`: lazily initialized MiniLM embedding model, reused across calls.
- `indexing.ts`: file-content hashes and the process-local embedding cache.
- `../../scripts/chunkDocuments.ts`: terminal inspection command.
- `../../../tests/rag.test.ts`: real-tokenizer tests and source-preservation checks.
- `../../../tests/ragIndexing.test.ts`: unchanged, edited, added, removed, and empty files; concurrent refreshes and failed rebuilds.
- `../../../tests/ragEmbedding.test.ts`: lazy model initialization, reuse, and retries.

The loader and chunker have no dependency on Express, Prisma, or an embedding pipeline. A future PDF reader could return the same `Document` interface without changing `chunkDocument`.

## Running it

Use the project's existing Node version requirement (22.13 or newer). From `backend/`:

```sh
npm ci
npm run rag:chunk
npx vitest run tests/rag.test.ts
npm test
npm run build
```

The first tokenizer initialization needs network access to Hugging Face, unless its tokenizer assets are already cached. Transformers.js caches `tokenizer.json` and `tokenizer_config.json`. The loader does not download model weights. A missing directory, unreadable file, tokenizer initialization failure, or impossible token budget raises an error with useful context; the command exits unsuccessfully on errors.

`rag:chunk` prints each document's original token count and each chunk's index, heading path, complete embedding-input token count, offsets, and original content. Its summary includes documents, chunks, average/minimum/maximum size, elapsed time including initialization, and over-budget chunks.

After a build you can also run `node backend/dist/scripts/chunkDocuments.js` from the repository root. Keep `backend/knowledge-base/` alongside `backend/dist/` when distributing compiled code. The backend Docker image already includes this folder.

## Loading

`loadDocuments()` resolves the default directory relative to its own module, so changing the working directory does not change the source. The source and compiled modules have the same depth below `backend/`.

It reads regular `.md` files, case-insensitively, at the directory's top level. It ignores subdirectories, symlinks, and other extensions. Filenames are sorted using ordinary JavaScript string ordering. The filename without its extension is the document ID; duplicate IDs are rejected. UTF-8 content is returned unchanged, including empty files and CRLF line endings. An empty directory returns an empty list. A whitespace-only document later produces zero chunks.

## How the algorithm works

Call it with a document and the independently initialized tokenizer:

```ts
const documents = await loadDocuments()
const tokenizer = await getTokenizer()

for (const document of documents) {
	const chunks = chunkDocument(document, tokenizer, {
		targetSize: 180,
		maxSize: 220,
		overlap: 30,
	})
	console.log(chunks)
}
```

1. **Find sections.** A line scan recognizes ATX headings (`#` through `######`), Setext headings, and explicit FAQ questions (`Q:`, `Question:`, or `سؤال:`). A heading stack retains the parent path. Consecutive parent and child headings share their first content section. Sibling sections remain separate, including heading-only sections. Questions become separate sections with their answer text. Backtick and tilde fences protect code from being mistaken for headings.
2. **Try the largest unit first.** If a complete section fits, keep it. Otherwise split into paragraphs at blank lines outside fences. A contiguous list is one paragraph. Only an oversized paragraph is divided into sentences using `Intl.Segmenter`; oversized sentences are divided at word boundaries with another segmenter.
3. **Apply the token-budget fallback.** If a single word or segment still cannot fit, examine prefixes of the original source at Unicode code-point boundaries. Exponential and binary searches find a prefix whose actual tokenized input fits. Advance to its end and repeat. Never decode token IDs back into source text: MiniLM's tokenizer normalizes case and accents. The public tokenizer does not provide source token offsets, so this fallback uses retokenized source boundaries rather than pretending to recover those offsets.
4. **Pack related units.** Merge adjacent units from the same section while the current chunk is below the soft target and the result fits the hard maximum. A section or intact paragraph can exceed the target while remaining below the maximum. The target is not a minimum. Small final chunks are valid; unrelated sections are never merged just to make them larger.
5. **Add overlap and validate again.** When starting the next chunk, examine suffixes of the previous chunk's body. Prefer a whole-sentence suffix, then a word-boundary suffix, whose content token count is at most `overlap`. Keep it only if the next complete embedding input still fits. Otherwise use a smaller suffix or no overlap. Every new chunk includes a new unit and advances its ending offset, so there are no overlap-only trailing chunks or loops that fail to advance.

An oversized paragraph can therefore become several chunks, while a short FAQ pair stays together. An oversized answer can be split, with its question repeated in the heading context of every resulting embedding input.

## Token accounting

`getTokenizer()` memoizes one initialization promise for `Xenova/all-MiniLM-L6-v2`. Concurrent callers share it. A failed initialization clears the promise so a later call can retry. It uses `AutoTokenizer`, not `pipeline`.

The adapter's `countTokens(text)` uses `encode` with special tokens enabled and without truncation or padding. For this model, `[CLS]` and `[SEP]` add two tokens. Counting a 600-token document returns its full count, rather than a silently truncated count.

The sentence embedding model's input budget is **256 tokens**, even though the tokenizer configuration advertises 512 positions. `maxSize` cannot exceed 256. The default hard maximum of **220 includes heading context, body, overlap, and special tokens**. It is not a 220-token body with additional context added later.

For example, the prepared input for a section might be:

```text
Refund Policy > Return eligibility
Products must be unused and complete.
```

The heading breadcrumb comes from the source headings. Original Markdown heading lines remain in `content` but are omitted from the embedding body when already represented by that breadcrumb. This avoids counting a duplicated heading. Each final `embeddingText` is retokenized and checked before emitting its chunk.

Configuration values must be finite safe integers. Sizes must be positive, `targetSize <= maxSize`, and `0 <= overlap < maxSize`. Heading context that cannot fit raises an error. If even one new source character cannot fit beside the context, the fallback raises an explicit error instead of dropping it.

## Metadata and offsets

`content` is exactly `document.content.slice(startOffset, endOffset)`. It is never trimmed, lowercased, normalized, or reconstructed. `embeddingText` is the separate, heading-aware input for future embedding generation. `tokenCount` measures that prepared input. `headingPath` is a copied array of source heading titles. Indices start at zero separately for each document.

Offsets are **half-open UTF-16 string indices**, matching JavaScript's `slice`. They are not byte offsets, Unicode code-point counts, or grapheme counts. A basic emoji such as 🙂 occupies two UTF-16 units. The fallback does not cut a surrogate pair in half. It may split a multi-code-point grapheme when no larger segment fits. Overlapping chunks intentionally share source offsets. Whitespace-only documents and standalone whitespace-only ranges do not create chunks; all meaningful source characters are retained.

## Cost and limitations

Let `n` be the document's UTF-16 length, `u` its recursive units, `k` the emitted chunks, and `p` the total length of the resulting strings including repeated headings and overlap. Structural scanning and segmentation process source text at a fixed number of levels. Packing performs token checks for units and merged candidates; overlap also retokenizes candidate suffixes. The rare within-word fallback probes prefixes logarithmically for each emitted piece.

Tokenization cost depends on the length of every tested string. The practical cost is the sum of those lengths, plus structural scanning. It is **not guaranteed to be linear**: repeated large prefixes or overlap candidates can produce quadratic work on pathological input. Fixed small budgets usually bound this work for ordinary policy documents. Space is `O(n + u + p)` for ranges, segmenter/tokenizer inputs, and returned chunks; loading all documents also holds the complete source corpus in memory. This version favors readable code over a streaming or heavily optimized implementation.

This is a structural Markdown scanner, not a full CommonMark parser. It does not understand every table, HTML block, nested-list variation, or indented-code construct. Large lists, FAQ answers, and code blocks can be split when required by the token limit. Review output when importing unusual Markdown.

Overlap is a best-effort upper bound, not an exact number of tokens. Preserving a whole unit and respecting the hard limit take priority. The within-word search can choose a conservative prefix because WordPiece counts are not always monotonic as characters are appended. Final counts are still checked, and source text is preserved.

Very long words may become a single `[UNK]` token; a low token count does not guarantee a useful embedding or a small character count. English, French, Arabic, emoji, and both line-ending styles are tested for preservation. MiniLM is primarily an English embedding model; preservation does not establish multilingual retrieval quality. A model change should update the tokenizer adapter and input limit and rerun the tests.

## In-memory embedding cache

Use the cache from a backend module:

```ts
import { getIndexedChunks } from './indexing'

const chunks = await getIndexedChunks()
// Each result has the original chunk metadata plus embedding: number[].
```

The first call loads the knowledge base, chunks each nonempty file, and passes each chunk's **`embeddingText`** to `embed`. A `Map` keeps the vectors and metadata by filename, together with a SHA-256 hash of that file's complete UTF-8 content.

Every later call reads the files again and compares their content hashes. Identical files reuse their cached vectors without chunking or embedding again. An edit, even one that keeps the same file size, rebuilds only that file. A timestamp-only change does not rebuild it. New files are embedded, removed files are evicted, and files that become empty lose their old chunks. A changed file is rebuilt as a whole; unchanged chunks inside that changed file are not deduplicated separately.

Concurrent callers share one refresh promise. A file replaces its previous cached entry only after all of its embeddings succeed. Failed refreshes reject the call and can be retried; they do not return stale results or save a partially embedded file. Files are checked when `getIndexedChunks()` is called, with no timer or background watcher. Edits made during a refresh are picked up by a subsequent call.

The model is initialized only when the first nonempty chunk needs embedding. It uses the existing MiniLM model with CPU inference, `q8` weights, mean pooling, and normalization. The first run needs network access for model assets unless they are already cached on disk by Transformers.js. The model instance stays loaded for subsequent calls, and initialization failures can be retried.

**Document vectors live only in this Node process.** A restart clears them and requires rebuilding the index. Separate backend instances have separate caches. The Transformers.js disk cache holds model assets, not your document embeddings. Treat returned chunks and vectors as read-only so callers do not modify the cached data.

Each refresh reads and hashes the source corpus. Unchanged files require no inference; changed files additionally incur chunking and one embedding call per generated chunk. Memory includes source text during loading, cached chunk text and metadata, and the vectors themselves. No external cache, vector storage, retrieval, or chat integration is included.

Run the cache tests without downloading model weights:

```sh
npx vitest run tests/ragIndexing.test.ts tests/ragEmbedding.test.ts
```

The cache tests use the real tokenizer and chunker with mocked embedding inference. The model tests mock the Transformers.js pipeline so they can check initialization and failure behavior independently.

Future retrieval can search these returned vectors or persist them in a vector store. Retain the document ID, chunk index, original text, heading path, and offsets with each vector.

Model and API references: [MiniLM model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), [Transformers.js tokenizers](https://huggingface.co/docs/transformers.js/api/tokenizers).
