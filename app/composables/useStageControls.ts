import { reactive, ref, shallowRef } from "vue";
import { CameraRig } from "@/render/lab/cameras";
import type { Orbit } from "@/render/lab/orbit";

/** One camera for every view of the lab, so two pictures side by side always turn together. */
export const sharedRig = reactive(new CameraRig()) as CameraRig;
export const areCamerasLinked = ref(true);
/** Second camera for the right picture while the link is off. */
export const secondRig = reactive(new CameraRig()) as CameraRig;

/** What the main view shows right now, for saving it. */
export const lastOrbit = shallowRef<Orbit | null>(null);

export type DrawerId = "look" | "fingers" | "lever" | "about";
export const drawer = ref<DrawerId | null>(null);
