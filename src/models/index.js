// Design registry. Each design is a file in this folder exporting
// { id, name, description, updated, params, build(params) }; list it here.
// The picker shows designs newest first by `updated` (YYYY-MM-DD).
import lampshade from "./lampshade.js";
import saucerSconce from "./saucer-sconce.js";

export const models = [lampshade, saucerSconce].sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
