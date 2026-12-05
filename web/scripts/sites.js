import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export async function readSites(root) {
  const directory = join(root, "src");
  const entries = readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  const sites = [];
  for (const { name: id } of entries) {
    const source = join(directory, id);
    const declaration = join(source, "site.js");
    if (!existsSync(declaration)) continue;
    const { default: site } = await import(pathToFileURL(declaration).href);
    const extraInputs = Object.fromEntries(Object.entries(site.extraInputs ?? {})
      .map(([key, file]) => [key, resolve(root, file)]));
    sites.push({ ...site, id, source, declaration, href: `${id}/`, entry: `${id}/index.html`, extraInputs });
  }
  return sites.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}
