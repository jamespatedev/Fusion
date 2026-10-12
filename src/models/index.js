// Design registry. Each design is a file in this folder exporting
// { id, name, description, updated, params, build(params) }; list it here.
// The picker shows designs newest first by `updated` (YYYY-MM-DD).
import lampshade from "./lampshade.js";

export const models = [lampshade].sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
