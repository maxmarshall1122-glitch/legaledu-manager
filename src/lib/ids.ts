import { createHash, randomUUID } from "node:crypto";

/**
 * Record / storage-key ID source. Normally random UUIDs. While the fictional
 * demo seed is being built it is switched to a deterministic sequence, so
 * every server instance (e.g. several serverless instances on Vercel) builds
 * byte-identical demo data with the same IDs.
 */
let generator: () => string = randomUUID;

export function newId(): string {
  return generator();
}

/** UUID-shaped, deterministic IDs derived from a namespace and a counter. */
export function deterministicIds(namespace: string): () => string {
  let n = 0;
  return () => {
    const h = createHash("sha256").update(`${namespace}:${n++}`).digest("hex");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
  };
}

/** Runs `fn` with a temporary ID generator (used only by the demo seed). */
export async function withIdGenerator<T>(gen: () => string, fn: () => Promise<T>): Promise<T> {
  const previous = generator;
  generator = gen;
  try {
    return await fn();
  } finally {
    generator = previous;
  }
}
