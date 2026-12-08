export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function sortPhotos(list, sortBy) {
  const copy = [...list];
  switch (sortBy) {
    case "size_desc":
      return copy.sort((a, b) => (b.size_bytes || 0) - (a.size_bytes || 0));
    case "size_asc":
      return copy.sort((a, b) => (a.size_bytes || 0) - (b.size_bytes || 0));
    case "sharpness_desc":
      return copy.sort((a, b) => (b.sharpness_score || 0) - (a.sharpness_score || 0));
    case "sharpness_asc":
      return copy.sort((a, b) => (a.sharpness_score || 0) - (b.sharpness_score || 0));
    case "name_asc":
      return copy.sort((a, b) => (a.filename || "").localeCompare(b.filename || ""));
    default:
      return copy;
  }
}

export function matchesSearch(photo, query) {
  if (!query || !query.trim()) return true;
  return (photo.filename || "").toLowerCase().includes(query.trim().toLowerCase());
}
