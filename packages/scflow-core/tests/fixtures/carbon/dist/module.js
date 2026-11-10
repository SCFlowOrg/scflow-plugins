//#region ../module/dist/index.js
/**
* `defineModule`, the default export of the entry of a module package
* (`src/module.ts`), and its types (see `docs/module-packages.md`).
*
* This entry has no runtime dependency, so a bundle inlines it and holds
* nothing else: it must stay free of any import other than a type.
*/
/**
* Declares the code of a module beside its manifest. It checks nothing and
* copies the maps it is given, frozen: the host checks the code against the
* manifest when it loads the module (`modules.load` of `@scfloworg/module/host`).
*/
function defineModule(manifest, code = {}) {
	return Object.freeze({
		manifest,
		actions: Object.freeze({ ...code.actions ?? {} }),
		migrations: Object.freeze({ ...code.migrations ?? {} })
	});
}
//#endregion
//#region tests/fixtures/carbon/module.yaml
var module_default$1 = {
	"name": "acme:carbon",
	"namespace": "carbon",
	"version": "1.0.0",
	"mcl": "^1.0",
	"title": "Carbon footprint",
	"dependencies": [{
		"module": "scflow:core",
		"version": "^1.0"
	}],
	"schemas": [{
		"name": "actor_emissions",
		"description": "The carbon footprint of an actor",
		"facet_of": "scflow.actor",
		"properties": [{
			"name": "co2",
			"type": "number",
			"minimum": 0
		}]
	}],
	"actions": [{
		"id": "carbon/update_actor_emissions",
		"writes": ["actor_emissions"],
		"title": "Set the emissions of an actor",
		"description": "Sets the CO2 of an actor, in tonnes, and returns its emissions."
	}, {
		"id": "carbon/get_actor_emissions",
		"title": "Read the emissions of an actor",
		"description": "Returns the emissions of an actor, empty when none is set.",
		"kind": "read"
	}]
};
//#endregion
//#region tests/fixtures/carbon/src/module.ts
/** The emissions of the actor `id`: its `carbon` facet values, `{}` when none is set. */
async function emissionsOf(context, id) {
	const { after } = await context.runCommand(context.locator, {
		query: "scflow.actor",
		filters: { id }
	});
	const actor = after[0];
	if (!actor) throw new Error(`no actor "${id}"`);
	return actor.carbon ?? {};
}
var module_default = defineModule(module_default$1, { actions: {
	async update_actor_emissions(context, params) {
		await context.runCommand(context.locator, {
			update: "scflow.actor",
			filters: { id: params.id },
			input: { carbon: { co2: params.co2 } }
		});
		return emissionsOf(context, params.id);
	},
	get_actor_emissions: (context, params) => emissionsOf(context, params.id)
} });
//#endregion
export { module_default as default };
