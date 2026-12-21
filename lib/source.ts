import { loader } from "fumadocs-core/source";

import { docs } from "@/.source/server";

// The docs pages, read the same way craftUI's lib/source.ts reads its own.
export const source = loader({
  baseUrl: "/docs",
  source: docs.toFumadocsSource(),
});
