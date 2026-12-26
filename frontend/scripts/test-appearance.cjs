// Check the actual theme declarations, including aliases inherited by .dark.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const css = fs.readFileSync(path.join(__dirname, "../app/globals.css"), "utf8");
function tokens(selector) {
  const section = css.split(selector + " {")[1].split("}")[0];
  const declarations = [...section.matchAll(/--([\w-]+):\s*([^;]+);/g)];
  return Object.fromEntries(declarations.map(([, key, value]) => [key, value]));
}

// Convert HSL channels to sRGB, then calculate WCAG relative luminance.
function luminance(colors, key) {
  const value = colors[key];
  assert(value, "Missing theme color " + key);
  const alias = /^var\(--([\w-]+)\)$/.exec(value);
  if (alias) return luminance(colors, alias[1]);
  const [h, s, l] = value.split(/\s+/).map(parseFloat);
  const amplitude = (s / 100) * Math.min(l / 100, 1 - l / 100);
  function channel(index) {
    const k = (index + h / 30) % 12;
    const rgb = l / 100 - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    const c = Math.round(rgb * 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  return 0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4);
}

const checks = [
  ["foreground", "background"], ["muted-foreground", "background"], ["muted-foreground", "muted"],
  ["primary-foreground", "primary"], ["destructive-foreground", "destructive"],
  ["accent-foreground", "accent"], ["rail-muted", "rail"], ["rail-link", "rail-selected"],
  ...["success", "danger", "warning", "info"].map(name => [name, name + "-soft"]),
  ["ring", "background", 3], ["input", "background", 3]
];
const light = tokens(":root");
for (const [name, colors] of Object.entries({ light, dark: { ...light, ...tokens(".dark") } })) {
  for (const [text, surface, min = 4.5] of checks) {
    const a = luminance(colors, text);
    const b = luminance(colors, surface);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    assert(ratio >= min, `${name} ${text} on ${surface}: ${ratio.toFixed(2)} < ${min}`);
  }
  console.log(`PASS: ${name}, ${checks.length} solid-color contrast pairs`);
}
