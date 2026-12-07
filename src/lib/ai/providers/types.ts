/**
 * The thin interfaces in front of every AI vendor (brief 5.4). Apps call these,
 * never a vendor SDK, so a vendor can be swapped or routed around in one file.
 * One file per vendor sits next to this one; mock.ts stands in for all of them.
 */
export type ImageMime = "image/svg+xml" | "image/png" | "image/jpeg" | "image/webp";

export type ImageRequest = {
  /** the full prompt the app built */
  prompt: string;
  /** short-lived URLs of reference images, [] for none */
  refUrls: string[];
  /** what the mock draws on its card. Live providers ignore both. */
  mockTitle: string;
  mockCaption: string;
};

export type ImageStatus = { state: "running" } | { state: "done"; bytes: Uint8Array; mime: ImageMime } | { state: "failed"; error: string };

/**
 * Image vendors queue work, and a serverless function can't wait on it, so this is
 * submit-then-poll. `status` gets the request back so a stateless provider (the
 * mock) can redraw it.
 */
export interface ImageProvider {
  readonly provider: string;
  readonly modelKey: string;
  /** queue the job and return the vendor's request id. Never waits for the image. */
  submit(req: ImageRequest): Promise<string>;
  status(requestId: string, req: ImageRequest): Promise<ImageStatus>;
}

export type StructuredRequest<T> = {
  system: string;
  user: string;
  /** JSON schema for the reply */
  schema: Record<string, unknown>;
  /** every reply goes through this before the app sees it. Throw to refuse it. */
  validate: (raw: unknown) => T;
  /** the canned reply mock mode returns, validated like a real one. Live providers ignore it. */
  fixture: () => unknown;
};

export interface StructuredProvider {
  readonly provider: string;
  readonly modelKey: string;
  generateStructured<T>(req: StructuredRequest<T>): Promise<T>;
}
