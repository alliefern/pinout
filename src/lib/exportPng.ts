"use client";

import type { ReactElement } from "react";

/**
 * Render a React element off-screen, rasterize it with html-to-image and
 * trigger a PNG download. Everything happens in the browser, so it works
 * the same in demo mode and with Supabase.
 */
export async function exportElementToPng(
  element: ReactElement,
  filename: string,
  opts: { width: number; height: number; pixelRatio?: number; theme?: "paper" | "pcb" } = { width: 1080, height: 1350 },
) {
  const [{ createRoot }, { flushSync }, { toPng }] = await Promise.all([
    import("react-dom/client"),
    import("react-dom"),
    import("html-to-image"),
  ]);

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  if (opts.theme) host.dataset.theme = opts.theme;
  Object.assign(host.style, {
    position: "fixed",
    left: "-20000px",
    top: "0",
    width: `${opts.width}px`,
    height: `${opts.height}px`,
    pointerEvents: "none",
  });
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(element));
    await document.fonts.ready;
    // let images decode
    await Promise.all(
      Array.from(host.querySelectorAll("img")).map((img) =>
        img.complete ? Promise.resolve() : new Promise((r) => ((img.onload = r), (img.onerror = r))),
      ),
    );
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const node = host.firstElementChild as HTMLElement;
    const url = await toPng(node, {
      width: opts.width,
      height: opts.height,
      pixelRatio: opts.pixelRatio ?? 1,
      cacheBust: true,
    });
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
  } finally {
    root.unmount();
    host.remove();
  }
}
