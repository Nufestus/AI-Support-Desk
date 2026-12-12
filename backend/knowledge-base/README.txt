Embedding source documents

Add your company documents to this folder as UTF-8 Markdown (.md) files.
You can copy them here using your file manager or edit them in your editor.
The existing policy files are fictional examples that you can replace.

Use descriptive filenames such as refund-policy.md or product-guide.md.
Keep the files directly in this folder; subfolders are not scanned.
Only regular .md files are loaded. This README.txt is ignored.

When the backend requests getIndexedChunks(), it reads these files from disk,
chunks their contents, and caches their embeddings in process memory.
Unchanged files reuse their vectors. New or edited files are embedded on the
next index request. Deleted files are removed from the index.

Docker Compose mounts this folder read-only at /app/knowledge-base, so local
file edits are visible to the backend without rebuilding its image.
Standalone backend images also include a copy of this folder.

The terminal chunking command displays diagnostics; document text comes from
the files in this folder. There is no need to paste document text into a command.
Restarting the backend clears its in-memory embeddings.
