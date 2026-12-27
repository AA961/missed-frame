import "@fontsource/saira/latin-500.css";
import "@fontsource/saira/latin-600.css";
import "@fontsource/saira-condensed/latin-500.css";
import "@fontsource/saira-condensed/latin-600.css";
import "@fontsource/saira-condensed/latin-700.css";

const FONTS = [
  "500 40px 'Saira'",
  "600 40px 'Saira'",
  "500 40px 'Saira Condensed'",
  "600 40px 'Saira Condensed'",
  "700 40px 'Saira Condensed'",
];
/** A canvas does not wait for its fonts, so they are asked for before the first frame. */
export const loadFonts = (): Promise<unknown> =>
  Promise.all(FONTS.map((font) => document.fonts.load(font)));
