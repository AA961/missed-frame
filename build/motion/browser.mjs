import { existsSync, readdirSync } from "node:fs";
import { chromium } from "playwright";

/** The browser of Playwright, or the one named in CHROME_PATH, or one that is already on this machine. */
const findBrowser = () => {
  if (process.env.CHROME_PATH)
    return { executablePath: process.env.CHROME_PATH };
  if (existsSync(chromium.executablePath())) return {};
  const shared = "/opt/pw-browsers";
  const folder = existsSync(shared)
    ? readdirSync(shared).find((name) =>
        name.startsWith("chromium_headless_shell"),
      )
    : undefined;
  return folder
    ? {
        executablePath: `${shared}/${folder}/chrome-headless-shell-linux64/chrome-headless-shell`,
      }
    : { channel: "chrome" };
};
/** `--gpu` uses the graphics card. Without it the pictures come from the software renderer, which is the same on every machine. */
export const launchBrowser = ({ hasGpu = false } = {}) =>
  chromium.launch({
    ...findBrowser(),
    args: hasGpu
      ? ["--enable-gpu", "--ignore-gpu-blocklist"]
      : [
          "--use-angle=swiftshader",
          "--enable-unsafe-swiftshader",
          "--ignore-gpu-blocklist",
        ],
  });
