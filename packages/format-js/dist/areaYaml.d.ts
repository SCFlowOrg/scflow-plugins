import type { TransientValue } from "@scfloworg/core";
import type { DatasetRecord, DatasetState } from "./inMemory.js";
/**
 * The parts of a `dumpDataset` file that an area's built-in dataset reads:
 * `dataset`, `schemas` and `scalar_types`. `imports` and `data` are ignored
 * because a built-in dataset holds a model only.
 */
interface ParsedAreaDump {
    dataset: DatasetRecord;
    schemas: Record<string, TransientValue>;
    scalar_types: Record<string, TransientValue>;
}
/**
 * Reads and parses the YAML file at `path` as an area's built-in dataset.
 *
 * The file is read on every call and never cached, so an edit on disk shows
 * on the next call.
 *
 * @param path - filesystem path of the YAML file.
 * @returns the parsed dump, or `null` when the file is missing, is not valid
 * YAML, or lacks a `dataset.name` string and `schemas` and `scalar_types`
 * objects. Never throws.
 */
export declare function readAreaYaml(path: string): Promise<ParsedAreaDump | null>;
/**
 * Resolves `rest` as the filesystem path of an area's built-in YAML dump.
 *
 * @param rest - the area of a locator, used as a file path.
 * @returns a throwaway read-only dataset state, or `null` when `readAreaYaml`
 * finds nothing usable at that path.
 */
export declare function resolveAreaYamlState(rest: string): Promise<DatasetState | null>;
export {};
//# sourceMappingURL=areaYaml.d.ts.map