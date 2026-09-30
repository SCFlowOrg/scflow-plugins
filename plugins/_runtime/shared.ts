/**
 * Runtime side of shared packages, bundled into consumer plugins by the
 * builder. The map lives on globalThis: every plugin bundle (and the kernel,
 * through `ctx.providePackage`) reaches the same registry.
 *
 * Generated bridge modules call `getSharedPackage` lazily — the owner plugin
 * may finish activating after the consumer's module is evaluated.
 */

const REGISTRY_KEY = "__kernel_shared_packages__";

type Registry = Map<string, Record<string, unknown>>;

function registry(): Registry {
  const g = globalThis as Record<string, unknown>;
  return (g[REGISTRY_KEY] ??= new Map()) as Registry;
}

export function getSharedPackage(name: string): Record<string, unknown> {
  const implementation = registry().get(name);
  if (!implementation) {
    throw new Error(
      `Shared package "${name}" is not registered. ` +
        `Check that the plugin providing it is listed in dependsOn and is active.`,
    );
  }
  return implementation;
}
