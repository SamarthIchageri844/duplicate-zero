/**
 * Recursive folder scanning & image validation utilities for DuplicateZero.
 * Supports:
 *   - Directory selection (<input webkitdirectory directory multiple>)
 *   - Individual multi-file selection
 *   - Drag-and-drop folders & files via FileSystemEntry recursive traversal
 */

export const SUPPORTED_IMAGE_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".heic",
  ".heif",
];

const SYSTEM_FILENAMES = new Set(["thumbs.db", "desktop.ini", ".ds_store"]);

function isHiddenOrSystemPath(relativePath, filename) {
  const lowerName = (filename || "").toLowerCase();
  if (SYSTEM_FILENAMES.has(lowerName) || lowerName.startsWith(".")) {
    return true;
  }
  const parts = (relativePath || "").split("/");
  return parts.some((seg) => seg.startsWith(".") || seg === "__MACOSX");
}

function getExtension(filename) {
  const idx = (filename || "").lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx).toLowerCase() : "";
}

function getFolderPath(relativePath) {
  const parts = (relativePath || "").split("/").filter(Boolean);
  if (parts.length <= 1) return "";
  return parts.slice(0, -1).join("/");
}

/**
 * Filter and categorize raw { file, relativePath } entries into:
 *   - accepted: valid supported images with folderPath & relativePath metadata
 *   - unsupportedFiles: non-image files (PDF, TXT, MP4, ZIP, EXE, etc.)
 *   - emptyFiles: 0-byte image files
 *   - ignoredSystemCount: OS hidden/system files skipped
 */
export function categorizeUploadedEntries(rawEntries) {
  const accepted = [];
  const unsupportedFiles = [];
  const emptyFiles = [];
  let ignoredSystemCount = 0;

  rawEntries.forEach(({ file, relativePath }) => {
    const cleanRelPath = (
      relativePath ||
      file.webkitRelativePath ||
      file.name ||
      "photo"
    ).replace(/\\/g, "/");
    const filename = file.name || cleanRelPath.split("/").pop() || "photo";

    if (isHiddenOrSystemPath(cleanRelPath, filename)) {
      ignoredSystemCount += 1;
      return;
    }

    const ext = getExtension(filename);
    if (!SUPPORTED_IMAGE_EXTENSIONS.includes(ext)) {
      unsupportedFiles.push({
        filename,
        relativePath: cleanRelPath,
        extension: ext || "unknown",
      });
      return;
    }

    if (file.size === 0) {
      emptyFiles.push({ filename, relativePath: cleanRelPath });
      return;
    }

    accepted.push({
      file,
      relativePath: cleanRelPath,
      folderPath: getFolderPath(cleanRelPath),
      isHeic: ext === ".heic" || ext === ".heif",
    });
  });

  return {
    accepted,
    unsupportedFiles,
    emptyFiles,
    ignoredSystemCount,
  };
}

function readAllDirectoryEntries(directoryReader) {
  return new Promise((resolve, reject) => {
    const allEntries = [];
    const readBatch = () => {
      directoryReader.readEntries(
        (batch) => {
          if (!batch || batch.length === 0) {
            resolve(allEntries);
          } else {
            allEntries.push(...batch);
            readBatch();
          }
        },
        (err) => reject(err)
      );
    };
    readBatch();
  });
}

function fileFromEntry(fileEntry) {
  return new Promise((resolve, reject) => {
    fileEntry.file(resolve, reject);
  });
}

async function traverseFileSystemEntry(entry, parentPath = "") {
  if (!entry) return [];

  if (entry.isFile) {
    try {
      const file = await fileFromEntry(entry);
      const relPath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
      return [{ file, relativePath: relPath }];
    } catch {
      return [];
    }
  }

  if (entry.isDirectory) {
    const currentPath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
    const reader = entry.createReader();
    const children = await readAllDirectoryEntries(reader);
    const nestedResults = [];
    for (const child of children) {
      const childFiles = await traverseFileSystemEntry(child, currentPath);
      nestedResults.push(...childFiles);
    }
    return nestedResults;
  }

  return [];
}

/**
 * Extract all files recursively from a DragEvent's DataTransfer (supports dropped folders and files).
 */
export async function collectDroppedEntries(dataTransfer) {
  const items = dataTransfer?.items ? Array.from(dataTransfer.items) : [];
  const hasEntryApi =
    items.length > 0 && typeof items[0].webkitGetAsEntry === "function";

  if (hasEntryApi) {
    const entries = items
      .map((item) => item.webkitGetAsEntry())
      .filter(Boolean);

    if (entries.length > 0) {
      const collected = [];
      for (const entry of entries) {
        const files = await traverseFileSystemEntry(entry, "");
        collected.push(...files);
      }
      return collected;
    }
  }

  // Fallback for browsers without FileSystemEntry API
  const files = dataTransfer?.files ? Array.from(dataTransfer.files) : [];
  return files.map((file) => ({
    file,
    relativePath: file.webkitRelativePath || file.name,
  }));
}
