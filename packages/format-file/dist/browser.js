/**
 * The format of a host that keeps the file itself, such as a browser: datasets
 * are built from sections in memory and give them back. No disk, no path, and
 * nothing from Node is reached from here.
 */
import { readSingleFile, writeSingleFile } from "@scfloworg/project-file";
import { createFormatParts } from "./projectFormat.js";
/** Through the text of a single file, so that a value is what a save and a read make of it. */
function roundTrip(content, options) {
    const project = { ...content, sections: new Map(content.sections), files: new Map() };
    return readSingleFile(writeSingleFile(project), { sections: options.sections });
}
/** Creates a format over sections in memory, with its own datasets. Its name is `file` by default. */
export function createSectionsFormat(options = {}) {
    const { format, requireFile, adopt, fillSections } = createFormatParts(options, async () => null);
    return {
        ...format,
        async load(rest, content) {
            await adopt(rest, roundTrip(content, options));
        },
        async content(rest) {
            const file = requireFile(rest);
            await fillSections(rest, file);
            const { type, title, sections } = roundTrip(file.project, options);
            return { type, title, sections };
        },
    };
}
//# sourceMappingURL=browser.js.map