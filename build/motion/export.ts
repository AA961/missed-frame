import { makeExportPage, type ExportPage } from "@/motion/engine/exporter";
import { loadFonts } from "./fonts";

declare global {
  interface Window {
    motion?: ExportPage;
  }
}
await loadFonts();
window.motion = makeExportPage(document.querySelector("canvas")!);
