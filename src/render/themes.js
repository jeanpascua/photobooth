// Ready-made looks, caption fonts and the sticker tray.

export const PRESETS = {
  tree:   { name: "Tree lot",     pattern: "lights",  bg: "#1f4d3a", accent: "#2b2b2b", text: "#f6ecd0" },
  snow:   { name: "First snow",   pattern: "snow",    bg: "#dceefc", accent: "#5a8cc8", text: "#2d4a6b" },
  pepper: { name: "Peppermint",   pattern: "stripes", bg: "#ffffff", accent: "#d7323b", text: "#b3262e" },
  cabin:  { name: "Cabin",        pattern: "plaid",   bg: "#8e2029", accent: "#1d2b22", text: "#fff3e0" },
  tinsel: { name: "Tinsel",       pattern: "baubles", bg: "#f6efe2", accent: "#c9a227", text: "#7a5c12" },
  ginger: { name: "Gingerbread",  pattern: "dots",    bg: "#a8653a", accent: "#fff6ea", text: "#fff6ea" },
  night:  { name: "Silent night", pattern: "stars",   bg: "#141a3a", accent: "#fff6c8", text: "#e9e4ff" },
  plain:  { name: "Plain",        pattern: "none",    bg: "#fffdf7", accent: "#cccccc", text: "#2b2420" },
};

export function themeFromPreset(key) {
  const p = PRESETS[key];
  if (!p) throw new Error(`Unknown preset: ${key}`);
  return { pattern: p.pattern, bg: p.bg, accent: p.accent, text: p.text };
}

export const FONTS = {
  serif:  { name: "Classic",    main: "italic 600 46px Georgia, 'Times New Roman', serif", sub: "500 22px Georgia, serif" },
  script: { name: "Script",     main: "700 58px 'Dancing Script', cursive",                 sub: "700 28px 'Dancing Script', cursive" },
  round:  { name: "Rounded",    main: "600 44px Fredoka, system-ui, sans-serif",            sub: "600 22px Fredoka, system-ui, sans-serif" },
  type:   { name: "Typewriter", main: "400 40px 'Special Elite', 'Courier New', monospace", sub: "400 20px 'Special Elite', 'Courier New', monospace" },
};

export const STICKERS = [
  "🎄", "⭐", "❄️", "🎅", "🤶", "🦌", "🎁", "🔔", "☃️", "🍪", "🥛", "🧦",
  "🧣", "🎀", "🍬", "🍭", "✨", "💖", "🥂", "🕯️", "🌟", "🐧", "🧸", "🎉",
];
