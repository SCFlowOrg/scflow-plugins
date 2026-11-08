import { modelError } from "./errors.js";
import { keyPropertyName } from "./schema.js";
import { NO_ROLES, derivePropertyRoles } from "./schemaProcessing.js";
/** Compares two semantic versions `major.minor.patch`: negative when `a` is older, positive when newer. */
export function compareVersions(a, b) {
    const [x, y] = [a, b].map((version) => version.split(/[.+-]/).slice(0, 3).map(Number));
    for (let i = 0; i < 3; i++)
        if (x[i] !== y[i])
            return x[i] - y[i];
    return 0;
}
/**
 * The migrations of `manifest` that carry a dataset from the version `from`:
 * those whose `to` is newer than `from` and not newer than the version of the
 * manifest, in version order. An entry without a `to` is ignored.
 */
export function migrationsBetween(manifest, from) {
    return manifest.migrations
        .filter((m) => m !== null &&
        typeof m === "object" &&
        !Array.isArray(m) &&
        typeof m.to === "string")
        .filter((m) => compareVersions(m.to, from) > 0 &&
        compareVersions(m.to, manifest.version) <= 0)
        .sort((a, b) => compareVersions(a.to, b.to))
        .map((migration) => ({ module: manifest.name, from, to: migration.to, migration }));
}
/** The forms a migration can take: exactly one per migration. */
const MIGRATION_FORMS = ["rename_property", "rename_schema", "delete_property", "body"];
/**
 * Applies the declared form of a migration (`rename_property`,
 * `rename_schema`, `delete_property`) to the stored values of the dataset,
 * through `target`, the delta-capturing writer of the transaction of the
 * upgrade, so a rollback undoes it. A declared form rewrites the stored values
 * directly, by name, whatever schema declares them: the names of its operand
 * are short names of the module `namespace`, or qualified names. The roles
 * and key of a schema come from the installed model, or from the embedded one
 * for a schema the installed module no longer declares (the `from` of a
 * `rename_schema`). Resolves to the qualified names of a `rename_schema`, so
 * that the check at the end lets a relation follow its schema.
 *
 * Throws `constraint_violation` for a migration with more than one form or an
 * operand without its names, and `incompatible_upgrade` for a migration with
 * no declared form (a `body`, or none) that no host code ran.
 */
export async function applyDeclaredMigration(target, rest, locator, namespace, step, models) {
    const where = `upgrading "${step.module}" of "${locator}"`;
    const raw = step.migration;
    const forms = MIGRATION_FORMS.filter((f) => raw[f] !== undefined && raw[f] !== null);
    if (forms.length > 1) {
        throw modelError("constraint_violation", `${where}: the migration to ${step.to} has ${forms.length} forms, and a migration has exactly one`);
    }
    const form = forms[0];
    if (form === undefined || form === "body") {
        throw modelError("incompatible_upgrade", `${where}: the migration to ${step.to} has no declared form, and no code runs it`);
    }
    const keys = form === "rename_schema" ? ["from", "to"] : form === "rename_property" ? ["schema", "from", "to"] : ["schema", "property"];
    const operand = raw[form];
    if (operand === null || typeof operand !== "object" || Array.isArray(operand) || keys.some((k) => typeof operand[k] !== "string")) {
        throw modelError("constraint_violation", `${where}: ${form} of the migration to ${step.to} takes ${keys.join(", ")}`);
    }
    const names = operand;
    const qualify = (name) => (name.includes(".") ? name : `${namespace}.${name}`);
    const schemaOf = (name) => models.after.schemas.get(name) ?? models.before.schemas.get(name);
    const rolesOf = (name) => {
        const schema = schemaOf(name);
        return schema ? derivePropertyRoles(schema) : NO_ROLES;
    };
    const keyOf = (name, instance) => {
        const schema = schemaOf(name);
        const keyProp = schema ? keyPropertyName(schema) : undefined;
        return (keyProp ? instance[keyProp] : (instance.name ?? instance.id));
    };
    if (form === "rename_schema") {
        const from = qualify(names.from);
        const to = qualify(names.to);
        const roles = rolesOf(from);
        for (const stored of await target.listInstances(rest, from, roles)) {
            const instance = stored;
            const key = keyOf(from, instance);
            await target.putInstance(rest, to, key, instance, rolesOf(to));
            await target.deleteInstance(rest, from, key);
        }
        return { from, to };
    }
    const schema = qualify(names.schema);
    const property = form === "rename_property" ? names.from : names.property;
    for (const stored of await target.listInstances(rest, schema, rolesOf(schema))) {
        if (!Object.prototype.hasOwnProperty.call(stored, property))
            continue;
        const instance = { ...stored };
        if (form === "rename_property")
            instance[names.to] = instance[property];
        delete instance[property];
        await target.putInstance(rest, schema, keyOf(schema, instance), instance, rolesOf(schema));
    }
    return undefined;
}
//# sourceMappingURL=migrations.js.map