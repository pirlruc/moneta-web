/**
 * Load the TypeScript sources for the tests with the compiler of the project.
 *
 * A loader that joins the output into one line makes Node map its coverage to the wrong
 * source lines: constants and types then count as code that never ran.
 */
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const compilerOptions = {
  target: ts.ScriptTarget.ES2024,
  module: ts.ModuleKind.ESNext,
  jsx: ts.JsxEmit.ReactJSX,
  verbatimModuleSyntax: true,
  inlineSourceMap: true,
  inlineSources: true,
};

function compiled(url) {
  const fileName = fileURLToPath(url);
  return ts.transpileModule(readFileSync(fileName, "utf8"), { fileName, compilerOptions }).outputText;
}

registerHooks({
  load(url, context, nextLoad) {
    if (url.includes("/node_modules/") || !url.startsWith("file:")) {
      return nextLoad(url, context);
    }
    if (/\.tsx?$/.test(url)) {
      return { format: "module", source: compiled(url), shortCircuit: true };
    }
    if (url.endsWith(".json")) {
      // The bundler accepts a JSON import without an attribute, and Node does not.
      return { format: "module", source: `export default ${readFileSync(new URL(url), "utf8")}`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
