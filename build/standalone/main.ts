import { createPinia } from "pinia";
import { createApp } from "vue";
import "@/styles/main.scss";
import App from "./App.vue";
import { makeRouter } from "./router";

const start = async (): Promise<void> => {
  createApp(App)
    .use(createPinia())
    .use(await makeRouter())
    .mount("#app");
};
void start();
