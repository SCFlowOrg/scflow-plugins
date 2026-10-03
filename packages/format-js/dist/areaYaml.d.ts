import type { TransientValue } from "@scfloworg/core";
import type { DatasetRecord, DatasetState } from "./inMemory.js";
/**
 * The `dumpDataset`-shaped file a `rest`'s area's built-in dataset is read
 * from — `dataset`/`schemas`/`scalar_types` only; `imports`/`data` (present
 * in a real `dumpDataset` output) are ignored, since a built-in dataset is
 * `model_only` (see document_part-feature-dataset.md).
 */
interface ParsedAreaDump {
    dataset: DatasetRecord;
    schemas: Record<string, TransientValue>;
    scalar_types: Record<string, TransientValue>;
}
/**
 * Reads and parses the YAML file at `path` as an area's built-in dataset.
 * Never throws — a missing file, unreadable YAML, or a shape that isn't at
 * least `dumpDataset`-like (a `dataset.name` string plus `schemas`/
 * `scalar_types` objects) all resolve to `null`, so every caller treats them
 * identically to "no dataset here". Read fresh on every call — nothing here
 * is cached, so an edit to the file on disk is visible on the very next call
 * that touches this rest.
 */
export declare function readAreaYaml(path: string): Promise<ParsedAreaDump | null>;
/**
 * The `diskFallback` hook `index.ts` passes to `createJsPersistenceInterfaceCore`:
 * reads `rest` as a filesystem path to an area's built-in YAML dump, or
 * resolves to `null` if there's nothing usable there. See `readAreaYaml`.
 */
export declare function resolveAreaYamlState(rest: string): Promise<DatasetState | null>;
export {};
