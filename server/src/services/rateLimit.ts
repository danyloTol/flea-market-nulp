const minute = 60_000;
const buckets = new Map<string, { end: number; hits: number }>();

export function limited(key: string, max: number) {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || bucket.end <= now) {
    if (buckets.size >= 10000) {
      for (const [id, entry] of buckets) if (entry.end <= now) buckets.delete(id);
      if (buckets.size >= 10000) return true;
    }
    bucket = { end: now + 15 * minute, hits: 0 };
    buckets.set(key, bucket);
  }
  return ++bucket.hits > max;
}
