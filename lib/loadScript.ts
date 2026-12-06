const pending = new Map<string, Promise<void>>();

/**
 * Appends a third-party <script> once per page lifetime. Later callers (e.g. a
 * component remounting after client navigation) share the same promise; a
 * failed load is forgotten so it can be retried.
 */
export function loadScript(src: string): Promise<void> {
  const cached = pending.get(src);
  if (cached) return cached;
  const promise = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      pending.delete(src);
      s.remove();
      reject(new Error(`script failed: ${src.split("?")[0]}`));
    };
    document.head.appendChild(s);
  });
  pending.set(src, promise);
  return promise;
}
