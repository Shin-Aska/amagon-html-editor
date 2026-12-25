// Each row pairs background, surface, text, muted text, primary action and border colors.
const palettes = [
  ["print", "Warm paper and deep navy", "fff9ef fffdf8 211d19 63564b b7330d e4d7c7", "070d19 111c30 f6f9ff b2c3dd 86cdff 334761"],
  ["forest", "Linen and spruce", "faf9f1 fffffb 183526 44614d 14643b cbd9c9", "091e18 123027 e9fff3 a5cfb9 80e6ac 315746"],
  ["cobalt", "Porcelain and cobalt", "f7f9ff ffffff 142142 44577a 2347bd d1dded", "08152f 12254c f3f7ff b3c7ea 92bcff 2d477b"],
  ["editorial", "Newsprint and graphite", "faf9f6 ffffff 191919 57534e 9c251f dedbd5", "161616 222222 fcfaf5 c6c0b9 ffa69e 444241"],
  ["plum", "Lilac and aubergine", "fbf8ff ffffff 29183a 675378 7530a0 e4daee", "1e1129 301c41 fbf3ff d5b7e4 d6a3ff 543867"],
  ["coast", "Sea salt and lagoon", "f2fcfb ffffff 0e3338 416269 00646b c8e4e2", "061e24 0d3038 eeffff a4cdd2 6ee4de 24545d"],
  ["clay", "Terracotta and ember", "fff8f1 fffdfa 38241e 735249 98391f ead5cb", "231611 38241e fff6ef e0bdb0 ffa67c 694438"],
  ["orchard", "Cream and olive", "fcfbed fffffb 292c15 555b32 4a601c dfe3c4", "141b0c 222e14 f6ffdc c1d8a4 c0ed79 405326"],
  ["mono", "White and charcoal", "ffffff f7f7f7 171717 535353 252525 dedede", "101010 1b1b1b f5f5f5 c5c5c5 e8e8e8 393939"],
  ["rose", "Blush and garnet", "fff8fc ffffff 421830 73536a 9b2258 f1d4df", "280f1b 42182d fff2f8 eac0d3 ff9dca 67314c"],
  ["amber", "Parchment and ink", "fffdf0 fffffa 2d250e 675734 8b4800 e9dfbd", "17150c 292412 fff8e4 d9c498 ffc856 504528"],
  ["ocean", "Mist and deep water", "f3faff ffffff 163044 456074 005c94 cddfe9", "071923 102a3b effbff afcdda 72d2ff 28516b"],
  ["studio", "Vellum and ultramarine", "fffdf7 ffffff 1e1c28 585461 3f34c4 dcd8cd", "141323 242238 faf8ff c5c2de b5afff 474464"],
  ["copper", "Pale green and copper patina", "f5fbf7 ffffff 1b302e 465f5b 8c381c d4e5db", "111e1e 1b3030 f5fcf7 aacac3 ffad88 355451"],
  ["citrus", "Citrus and midnight", "fffcea fffff8 202912 53613d 385918 e2e7c8", "0e1826 192a40 f6fff6 b7c9dd dcfa69 354e69"],
  ["berry", "Frost and blackberry", "f5f8ff ffffff 241c39 605374 902659 dfd9ed", "181024 2f1e3a fcf5ff d9bfe6 ff93c2 5d3966"],
  ["sienna", "Sandstone and basalt", "fbf5eb fffcf7 2c211c 604f44 853e28 e1d2c0", "181716 262521 fcf6ec c7bcac efb082 48453e"],
  ["mint", "Mint and marine blue", "edfcf7 fbfffc 13322e 395c55 12569a c1dfd5", "071a20 102c36 ecfff8 a7cfc8 7cf5cb 28505a"],
  ["lavender", "Lavender and slate", "f5f4ff fefeff 252242 585678 5831a2 ddd7f5", "151826 232638 f5f4ff bcbfd8 cdadff 464764"],
  ["signal", "Cool gray and vermilion", "f7f8fa ffffff 181d27 4a5566 b32713 dce0e7", "111318 20232a f5f6f9 bebfc8 ff8670 3d414d"],
  ["teal", "White jade and deep teal", "f9fffd ffffff 072b2d 38595c 00605d c6e8e4", "031e20 0b3034 f4fffd afcfce 56eed6 2e5656"],
  ["platinum", "Silver and navy", "f1f4f8 fcfdff 152239 435572 214470 c8d1df", "0a1320 192536 f1f6ff b4c3d6 a4c6f1 324862"],
  ["cocoa", "Oat milk and coffee", "faf4ec fffbf5 341e16 655043 673020 e8d9c7", "1c120e 302019 fbf1e5 d5bba9 f2c18e 604536"],
  ["contrast", "High contrast black and yellow", "ffffff ffffff 000000 333333 001c85 565656", "000000 121212 ffffff dddddd ffe800 a0a0a0"],
] as const;
function colors(value: string) {
  const [background, surface, text, textMuted, primary, border] = value.split(" ").map(c => "#" + c);
  return { background, surface, text, textMuted, primary, border, accent: primary, secondary: textMuted };
}

export const pairedPalettes = palettes.map(([id, title, light, dark]) => ({
  id, title, light: colors(light), dark: colors(dark),
}));
export type PaletteId = typeof palettes[number][0];
export const paletteIds = pairedPalettes.map(p => p.id);
