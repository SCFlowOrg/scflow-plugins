import { ACTOR_ACTIONS } from "./actors.js";
import { CONVERSION_ACTIONS } from "./conversions.js";
import { FLOW_ACTIONS } from "./flows.js";
import { INSPECT_ACTIONS } from "./inspect.js";
import { ITEM_ACTIONS } from "./items.js";
import { NOTE_ACTIONS } from "./notes.js";
import { TAG_ACTIONS } from "./tags.js";
import { TRANSFORMATION_ACTIONS } from "./transformations.js";
/**
 * The model actions of `scflow-core`, in catalog order (`docs/actions.md`).
 *
 * The package exports them as data. The host registers them on its runtime, for
 * example with `registerModelActions(ACTIONS)` in `@scfloworg/core-plugin-core`.
 */
export const ACTIONS = [
    ...ACTOR_ACTIONS,
    ...FLOW_ACTIONS,
    ...ITEM_ACTIONS,
    ...TRANSFORMATION_ACTIONS,
    ...CONVERSION_ACTIONS,
    ...NOTE_ACTIONS,
    ...TAG_ACTIONS,
    ...INSPECT_ACTIONS,
];
//# sourceMappingURL=index.js.map