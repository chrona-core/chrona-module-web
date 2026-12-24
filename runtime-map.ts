export function importedNames(clause: string) {
  const tokens = clause.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n\r]*/g, " ").trim();
  const named = tokens.match(/\{([^}]*)\}/)?.[1]?.split(",").flatMap(binding => {
    const name = binding.trim().split(/\s+/)[0];
    return name ? [name] : [];
  }) ?? [];
  if (/^import\s*[^\s{*]/.test(tokens)) named.unshift("default");
  return named;
}

export const runtimeImports = {
  react: "/runtime/react.js",
  "react/jsx-runtime": "/runtime/jsx-runtime.js",
  "react-dom": "/runtime/react-dom.js",
  "react-dom/client": "/runtime/react-dom-client.js",
  "@tanstack/react-query": "/runtime/react-query.js",
  "lucide-react": "/runtime/icons.js",
  "@chrona/web-ui": "/runtime/web-ui.js",
} as const;

export const importMap = JSON.stringify({ imports: runtimeImports });
export const inlineReact = /__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE|reconcilerVersion/;
export const pageCustomCssLimit = 64 * 1024;
export const pageJavascriptLimit = 256 * 1024;
