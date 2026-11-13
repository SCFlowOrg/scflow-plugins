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
export function defineModule(manifest, code = {}) {
    return Object.freeze({
        manifest,
        actions: Object.freeze({ ...(code.actions ?? {}) }),
        migrations: Object.freeze({ ...(code.migrations ?? {}) }),
        skills: Object.freeze({ ...(code.skills ?? {}) }),
        docs: Object.freeze({ ...(code.docs ?? {}) }),
    });
}
//# sourceMappingURL=index.js.map