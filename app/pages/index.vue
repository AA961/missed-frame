<script setup lang="ts">
import ControllerShowcase from "@/components/landing/ControllerShowcase.vue";
import FaqSection from "@/components/landing/FaqSection.vue";
import FinaleSection from "@/components/landing/FinaleSection.vue";
import FrameAnalysis from "@/components/landing/FrameAnalysis.vue";
import HeroSection from "@/components/landing/HeroSection.vue";
import TechniqueBar from "@/components/landing/TechniqueBar.vue";
import TrainingPlan from "@/components/landing/TrainingPlan.vue";
import YourTurn from "@/components/landing/YourTurn.vue";
import { usePublicPage } from "@/composables/usePublicPage";
import { provideLanding } from "@/landing/landing";

definePageMeta({ layout: "landing" });
const description =
  "Practise Tekken 8 Korean backdash, wavedash and electrics in your browser. Every key or button press is checked frame by frame, with slow replays, 3D hands and coaching. Works offline.";
usePublicPage({
  title:
    "Tekken Execution Lab: practise Korean backdash, wavedash and electrics",
  description,
  data: {
    "@type": "WebApplication",
    name: "Tekken Execution Lab",
    description,
    applicationCategory: "GameApplication",
    operatingSystem: "Any with a modern browser",
    offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
  },
});
provideLanding();
</script>

<template>
  <main id="content" class="start">
    <HeroSection />
    <TechniqueBar />
    <FrameAnalysis />
    <YourTurn />
    <ControllerShowcase />
    <TrainingPlan />
    <FaqSection />
    <FinaleSection />
  </main>
</template>
