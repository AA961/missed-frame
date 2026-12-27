import "vue-router";

declare module "vue-router" {
  interface RouteMeta {
    /** Pages that play, record or read the player's own data. */
    needsTrainer?: boolean;
  }
}
