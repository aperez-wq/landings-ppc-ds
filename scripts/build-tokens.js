import fs from "node:fs";
import { parse, formatHex } from "culori";

const REM = 16;

const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

// Devuelve el contenido de primer nivel de cada bloque @theme (sin @keyframes ni otros anidados)
function themeBlocks(css) {
  const blocks = [];
  const re = /@theme\b[^{]*\{/g;
  let m;
  while ((m = re.exec(css))) {
    let depth = 1;
    let i = re.lastIndex;
    let flat = "";
    for (; i < css.length && depth > 0; i++) {
      const ch = css[i];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      else if (depth === 1) flat += ch;
    }
    blocks.push({ inline: /\binline\b/.test(m[0]), body: flat });
    re.lastIndex = i;
  }
  return blocks;
}

const decls = (text) =>
  [...text.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, n, v]) => [n, v.trim()]);

const block = (css, re) => css.match(re)?.[1] ?? "";

// Tema por defecto de Tailwind + lo que el proyecto defina en @theme (sin "inline")
const defaultCss = strip(fs.readFileSync("node_modules/tailwindcss/theme.css", "utf8"));
const projectCss = strip(fs.readFileSync("theme.css", "utf8"));

const theme = new Map();
for (const css of [defaultCss, projectCss]) {
  for (const b of themeBlocks(css)) {
    if (b.inline) continue;
    for (const [n, v] of decls(b.body)) theme.set(n, v);
  }
}

const remToPx = (v) => {
  const m = v.match(/^(-?[\d.]+)rem$/);
  return m ? parseFloat(m[1]) * REM : null;
};
const px = (n) => `${Math.round(n * 1000) / 1000}px`;
const dim = (n) => ({ $type: "dimension", $value: px(n) });

const global = {};
const put = (path, token) => {
  let o = global;
  for (const k of path.slice(0, -1)) o = o[k] ??= {};
  o[path.at(-1)] = token;
};
const has = (path) => path.reduce((o, k) => o?.[k], global) !== undefined;

// "color-red-500" -> ["color","red","500"]; "color-black" -> ["color","black"]
const colorPath = (name) => {
  const rest = name.replace(/^color-/, "").split("-");
  return rest.length >= 2 ? ["color", rest.slice(0, -1).join("-"), rest.at(-1)] : ["color", rest[0]];
};

const skipped = [];

// Colores (primero los valores reales; después los alias tipo var(--color-blue-500))
const colorAliases = [];
for (const [name, value] of theme) {
  if (!name.startsWith("color-")) continue;
  const ref = value.match(/^var\(--(color-[\w-]+)\)$/);
  if (ref) {
    colorAliases.push([name, ref[1]]);
    continue;
  }
  const c = parse(value);
  if (!c) {
    skipped.push(`${name}: ${value}`);
    continue;
  }
  put(colorPath(name), { $type: "color", $value: formatHex(c) });
}
for (const [name, target] of colorAliases) {
  const tp = colorPath(target);
  if (!has(tp)) throw new Error(`El alias --${name} apunta a {${tp.join(".")}}, que no existe`);
  put(colorPath(name), { $type: "color", $value: `{${tp.join(".")}}` });
}

// Espaciado (en v4 es un multiplicador: --spacing)
const base = remToPx(theme.get("spacing") ?? "0.25rem");
const scale = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72, 80, 96, 13, 30];
put(["spacing", "px"], dim(1));
// Figma y Tokens Studio no admiten "." en nombres: 0.5 -> 0-5
for (const n of scale) put(["spacing", String(n).replace(".", "-")], dim(n * base));

// Radios
for (const [name, value] of theme) {
  const m = name.match(/^radius-(.+)$/);
  const v = m && remToPx(value);
  if (m && v !== null) put(["radius", m[1]], dim(v));
}
put(["radius", "none"], dim(0));
put(["radius", "full"], dim(9999));

// Tipografía: tamaños con su interlineado
for (const [name, value] of theme) {
  const m = name.match(/^text-(xs|sm|base|lg|xl|[2-9]xl)$/);
  const size = m && remToPx(value);
  if (!m || size === null) continue;
  put(["font-size", m[1]], dim(size));
  const lhRaw = theme.get(`${name}--line-height`);
  if (!lhRaw) continue;
  const calc = lhRaw.match(/^calc\(\s*([\d.]+)\s*\/\s*([\d.]+)\s*\)$/);
  const lh = calc ? parseFloat(calc[1]) / parseFloat(calc[2]) : /^[\d.]+$/.test(lhRaw) ? parseFloat(lhRaw) : null;
  if (lh !== null) put(["line-height", m[1]], dim(lh * size));
  else skipped.push(`${name}--line-height: ${lhRaw}`);
}

// Pesos de fuente
for (const [name, value] of theme) {
  const m = name.match(/^font-weight-(.+)$/);
  if (m) put(["font-weight", m[1]], { $type: "fontWeight", $value: Number(value) });
}

// Anchos de borde (Tailwind los define como utilidades: border, border-2, border-4, border-8)
for (const n of [0, 1, 2, 4, 8]) put(["border-width", String(n)], dim(n));

// Fuentes de marca (las define el proyecto: --font-body y --font-display)
for (const k of ["body", "display"]) {
  const v = theme.get(`font-${k}`);
  if (v) put(["font-family", k], { $type: "fontFamily", $value: v.split(",")[0].trim().replace(/^["']|["']$/g, "") });
}

// Breakpoints
for (const [name, value] of theme) {
  const m = name.match(/^breakpoint-(.+)$/);
  const v = m && remToPx(value);
  if (m && v !== null) put(["breakpoint", m[1]], dim(v));
}

// Semánticos (default / inverse / brand): variables de :root, .theme-inverse y .theme-brand que apuntan a colores
const refPath = (name) => {
  if (!name.startsWith("color-")) throw new Error(`Solo se admiten alias a colores: --${name}`);
  const p = colorPath(name);
  if (!has(p)) throw new Error(`El token {${p.join(".")}} no existe`);
  return p;
};
const semantic = (text) => {
  const out = { color: {} };
  for (const [name, value] of decls(text)) {
    const m = value.match(/^var\(--([\w-]+)\)$/);
    out.color[name] = m
      ? { $type: "color", $value: `{${refPath(m[1]).join(".")}}` }
      : { $type: "color", $value: formatHex(parse(value)) };
  }
  return out;
};

// Forma y espacio semánticos: alias a la escala global (--radius-button: var(--radius-lg), --spacing-section: calc(var(--spacing) * N))
const shape = { radius: {}, spacing: {} };
for (const [name, value] of theme) {
  const r = name.match(/^radius-(.+)$/);
  const rv = r && value.match(/^var\(--radius-([\w-]+)\)$/);
  if (rv) {
    if (!has(["radius", rv[1]])) throw new Error(`El token {radius.${rv[1]}} no existe`);
    shape.radius[r[1]] = { $type: "dimension", $value: `{radius.${rv[1]}}` };
  }
  const s = name.match(/^spacing-(.+)$/);
  const sv = s && value.match(/^calc\(\s*var\(--spacing\)\s*\*\s*([\d.]+)\s*\)$/);
  if (sv) {
    const key = String(sv[1]).replace(".", "-");
    if (!has(["spacing", key])) throw new Error(`El token {spacing.${key}} no existe`);
    shape.spacing[s[1]] = { $type: "dimension", $value: `{spacing.${key}}` };
  }
}

const tokens = {
  global,
  shape,
  default: semantic(block(projectCss, /:root\s*\{([^}]*)\}/)),
  inverse: semantic(block(projectCss, /\.theme-inverse\s*\{([^}]*)\}/)),
  brand: semantic(block(projectCss, /\.theme-brand\s*\{([^}]*)\}/)),
  $metadata: { tokenSetOrder: ["global", "shape", "default", "inverse", "brand"] },
};

fs.mkdirSync("tokens", { recursive: true });
fs.writeFileSync("tokens/tokens.json", JSON.stringify(tokens, null, 2));

const count = (o) => Object.values(o).reduce((n, v) => n + (v && v.$value !== undefined ? 1 : count(v)), 0);
console.log(
  JSON.stringify(
    Object.fromEntries(Object.entries(global).map(([k, v]) => [k, count(v)])),
  ),
  "skipped:",
  skipped.length ? skipped : "ninguno",
);
