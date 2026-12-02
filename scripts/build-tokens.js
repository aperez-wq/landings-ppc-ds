import fs from "node:fs";
import { parse, formatHex } from "culori";

const css = fs.readFileSync("theme.css", "utf8");
const block = (re) => css.match(re)?.[1] ?? "";
const decls = (text) =>
  [...text.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, n, v]) => [n, v.trim()]);
const split = (name) => {
  const [g, ...r] = name.split("-");
  return [g, r.join("-")];
};
const ref = (v) =>
  v.replace(/var\(--([\w-]+)\)/, (_, n) => {
    const [g, k] = split(n);
    return `{${g}.${k}}`;
  });
const toToken = (group, value) =>
  group === "color"
    ? { $type: "color", $value: value.startsWith("{") ? value : formatHex(parse(value)) }
    : { $type: "dimension", $value: value };

const global = {};
for (const [name, value] of decls(block(/@theme\s*\{([^}]*)\}/))) {
  const [g, k] = split(name);
  (global[g] ??= {})[k] = toToken(g, value);
}

const semantic = (text) => {
  const out = { color: {} };
  for (const [name, value] of decls(text)) out.color[name] = toToken("color", ref(value));
  return out;
};

const tokens = {
  global,
  light: semantic(block(/:root\s*\{([^}]*)\}/)),
  dark: semantic(block(/\.dark\s*\{([^}]*)\}/)),
  $metadata: { tokenSetOrder: ["global", "light", "dark"] },
};

fs.mkdirSync("tokens", { recursive: true });
fs.writeFileSync("tokens/tokens.json", JSON.stringify(tokens, null, 2));
