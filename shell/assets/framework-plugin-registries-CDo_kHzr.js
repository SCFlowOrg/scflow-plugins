var e=`---
id: framework/plugin-registries
title: "Plugin registries"
summary: "The registry file format shared by every plugin catalogue, with localized names and descriptions, and how to host one."
kind: reference
audience: plugin-dev
locale: en
context: []
uses: []
generated: false
---
# Plugin registries

A **registry** is a single JSON file, reachable by URL, that lists plugins
available for import. Every registry uses the same format, whoever publishes
it: the official catalogue, a company-internal one or a community one. The
plugin manager reads each URL listed in its **Registries** setting (one per
line), merges their plugins into the *Discover* section and shows an error
next to a registry that fails, while the others stay usable. See
[[framework/plugin-space]] for the space that imported plugins are copied into.

## Format

\`\`\`json
{
  "version": 1,
  "name": { "en": "SCFlow plugins", "fr": "Plugins SCFlow" },
  "plugins": [
    {
      "id": "scflow",
      "name": { "en": "Supply chain flows", "fr": "Flux de chaîne logistique" },
      "description": {
        "en": "Model logistics networks with lanes and flows.",
        "fr": "Modéliser des réseaux logistiques avec couloirs et flux."
      },
      "author": "SCFlowOrg",
      "version": "0.1.3",
      "minPluginApi": "0.2.18",
      "entry": "v0.1.3/scflow/index.js",
      "homepage": "https://github.com/SCFlowOrg/scflow-plugins"
    }
  ]
}
\`\`\`

| Field | Required | Meaning |
| --- | --- | --- |
| \`plugins\` | yes | The listed plugins. A file without this array is rejected. |
| \`name\` | no | Registry title (localized text). |
| \`version\` | no | Format version, currently \`1\`. |
| \`plugins[].id\` | yes | Plugin id, the same as the bundle's \`PluginDefinition.id\`. |
| \`plugins[].entry\` | yes | URL of the bundle (\`index.js\`), absolute or relative to the registry file. |
| \`plugins[].name\` | no | Display name (localized text); defaults to \`id\`. |
| \`plugins[].description\` | no | One or two sentences (localized text). |
| \`plugins[].version\` | no | Version of the bundle; when it is newer than the installed one, *Discover* offers an update. |
| \`plugins[].minPluginApi\` | no | Minimum compatible \`@scfloworg/plugin-api\` version (one SemVer version, not a range). |
| \`plugins[].author\` | no | Author or organisation. |
| \`plugins[].homepage\` | no | Repository or documentation link. |

Entries without a string \`id\` and \`entry\` are skipped; unknown fields are
ignored, so a registry may carry extra data for its own tools.

## Minimum Plugin API version

Declare \`minPluginApi\` when a plugin uses API features unavailable in older
builds. It refers to the published **Plugin API package**, not the application
version or the plugin's own version. The app reads its API version from
\`buildManifest.packages["@scfloworg/plugin-api"]\`.

*Discover* disables **Import** and **Update** when that version is below the
minimum, and shows the required and available versions. The import handler
checks the same requirement before downloading, writing or installing anything.
Equal or newer API versions are accepted. Comparison follows SemVer, including
prereleases; build metadata does not affect it. Use a version such as \`0.2.18\`,
not a range such as \`^0.2.18\`.

Omitting the field preserves existing catalogue behavior. Invalid version
strings or an unknown app API version block imports with a declared requirement;
a non-string requirement is a registry validation error. This is only a
catalogue import guard: it does not check version constraints between dependent
plugins, certify compatibility with future API versions, or govern direct URL,
file, workspace or embedded-plugin loading.

## Localized text

\`name\` and \`description\` are either a plain string, shown in every language,
or an object mapping locales to strings:

\`\`\`json
"description": { "en": "Edit pure graphs.", "fr": "Éditer des graphes purs." }
\`\`\`

The plugin manager picks the active interface locale, then its language
(\`fr\` for \`fr-CA\`), then \`en\`, then the first entry. Always provide \`en\`.
Search in *Discover* matches the text shown. Only these registry texts are
localized here; a plugin's own interface texts come from its \`messages\` (see
[[framework/translations]]).

## Bundles next to the entry

Importing downloads \`entry\` and, when present, the \`ui.json\` beside it
(\`new URL("ui.json", entry)\`), so publish both in the same folder. Imported
plugins are never enabled automatically.

## Hosting a registry

- Serve the registry and bundles with \`Access-Control-Allow-Origin: *\`: the app
  fetches them from its own origin. GitHub Pages does this by default; a
  redirecting download URL (such as GitHub release assets) usually does not.
- Serve \`.js\` as JavaScript and \`.json\` as JSON.
- Keep each release in its own folder (\`v0.1.3/<id>/index.js\`) and never
  change a published folder, so a version always names the same code; only
  the registry file moves to the new folder.
- Relative \`entry\` paths let a registry be mirrored without rewriting it.

## The SCFlow registry

The SCFlow plugins (\`core-plugin\`, \`scflow\`, \`ai-assistant\`) are published at
\`https://plugins.supplychainflow.org/index.json\`. Every \`plugins-v<version>\` tag
of [scflow-plugins](https://github.com/SCFlowOrg/scflow-plugins) runs its
*Publish plugins* workflow: it builds the plugins, adds \`v<version>/<id>/\` to
the site next to the earlier releases, and rewrites \`index.json\` so that every
entry points at the new folder. A published folder is never changed. Each
release folder also holds \`files.json\`, the list of the plugin's files.

The published edition embeds one release of these plugins, named in
\`embedded-plugins.json\` of the framework:

\`\`\`json
{
  "registry": "https://plugins.supplychainflow.org/",
  "version": "0.1.3",
  "plugins": ["core-plugin", "ai-assistant", "scflow"]
}
\`\`\`

- **Web**: the plugins load at startup from \`<registry>v<version>/<id>/index.js\`,
  and their \`ui.json\` and resources from the same folder.
- **Desktop**: \`bun run plugins:fetch\`, run by \`desktop:build:web\`, downloads every
  file listed in \`files.json\` into \`public/embedded-plugins/<id>/\`, so the
  installer carries its plugins and works offline. The fetch stops on any
  missing file, and a release published before \`files.json\` existed cannot be
  embedded in a desktop build.

Changing \`version\` is the whole update; no plugin code is committed to the
framework.
`;export{e as default};