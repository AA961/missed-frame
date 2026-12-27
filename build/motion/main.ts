import { createApp } from "vue";
import MotionPlayer from "@/components/motion/MotionPlayer.vue";
import { loadFonts } from "./fonts";

void loadFonts().then(() => createApp(MotionPlayer).mount("#app"));
