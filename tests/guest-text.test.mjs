import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { build } from "esbuild";

test("the owner guest directory renders guest names as text", async () => {
  const directory = await mkdtemp(join(tmpdir(), "cosy-guest-render-"));
  const output = join(directory, "guest.cjs");
  try {
    await build({
      stdin: {
        contents: `
          import { renderToStaticMarkup } from "react-dom/server";
          import { GuestDirectory } from "./src/features/owner-dashboard/property.tsx";
          export const renderGuest = (name) => renderToStaticMarkup(
            <GuestDirectory data={{
              guests: [{ id: "guest-1", name, email: "fictional@example.test" }],
              reservations: [],
            }} open={() => {}} reserve={() => {}} save={async () => {}} />,
          );
        `,
        resolveDir: process.cwd(),
        loader: "tsx",
      },
      loader: { ".jpg": "dataurl" },
      bundle: true,
      jsx: "automatic",
      platform: "node",
      outfile: output,
    });
    const { renderGuest } = createRequire(import.meta.url)(output);
    const html = renderGuest("<b>Fictional guest</b>");
    assert.match(html, /&lt;b&gt;Fictional guest&lt;\/b&gt;/);
    assert.doesNotMatch(html, /<b>Fictional guest<\/b>/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
