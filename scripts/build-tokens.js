import fs from "node:fs";
import { parse, formatHex } from "culori";

const css = fs.readFileSync("theme.css", "utf8");
const tokens = {};

for (const [, name, raw] of css.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
  const value = raw.trim();
  if (value.startsWith("var(")) continue;
  const [group, ...rest] = name.split("-");
  const key = rest.join("-") || group;
  const isColor = group === "color";
  tokens[group] ??= {};
  tokens[group][key] = {
    $type: isColor ? "color" : "dimension",
    $value: isColor ? formatHex(parse(value)) : value,
  };
}

fs.mkdirSync("tokens", { recursive: true });
fs.writeFileSync("tokens/tokens.json", JSON.stringify(tokens, null, 2));
