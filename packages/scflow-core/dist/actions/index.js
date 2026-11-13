import { ACTOR_ACTIONS } from "./actors.js";
import { CONVERSION_ACTIONS } from "./conversions.js";
import { FLOW_ACTIONS } from "./flows.js";
import { INSPECT_ACTIONS } from "./inspect.js";
import { ITEM_ACTIONS } from "./items.js";
import { NOTE_ACTIONS } from "./notes.js";
import { TAG_ACTIONS } from "./tags.js";
import { TRANSFORMATION_ACTIONS } from "./transformations.js";
/**
 * The model actions of `scflow-core`, in catalog order (topic `scflow/actions`).
 *
 * The package exports them as data. Their bodies reach an environment through
 * the bundle of the module (`src/module.ts`), and their declarations through
 * `module.yaml`, which a test keeps in agreement.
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
/**
 * The body of each action, by its name: the part of its id after the slash, in
 * the form `defineModule` of `@scfloworg/module` takes: the context, then the parameters.
 */
export const ACTION_BODIES = Object.fromEntries(ACTIONS.map((action) => [
    action.id.slice(action.id.indexOf("/") + 1),
    (context, params) => action.run(params, context),
]));
//# sourceMappingURL=index.js.map