<script setup lang="ts">
import SequenceStrip from "@/components/SequenceStrip.vue";
import { usePublicPage } from "@/composables/usePublicPage";
import { SOURCES } from "@/engine/timing/constants";
import { writeGuide } from "@/techniques/guide";
import { CATEGORY_NAMES, CHARACTER_INFO } from "@/techniques/library";
import {
  findTechnique,
  slugOf,
  slugOfCharacter,
  techniqueBySlug,
} from "@/techniques/slugs";
import { CONFIDENCE_NAMES } from "@/utilities/names";

const GuideNumbers = defineAsyncComponent({
  loader: () => import("@/components/GuideNumbers.vue"),
  suspensible: false,
});

const slug = String(useRoute().params.slug);
const found = techniqueBySlug(slug);
const byShortName = found ? undefined : findTechnique(slug);
if (byShortName)
  await navigateTo(`/techniques/${slugOf(byShortName)}`, {
    redirectCode: 301,
    replace: true,
  });
if (!found && !byShortName)
  throw createError({
    status: 404,
    statusText: "There is no technique at this address.",
    fatal: true,
  });
const technique = (found ?? byShortName)!;

const guide = writeGuide(technique);
const [first] = guide.methods;
const practiceLink = {
  path: "/practice",
  query: { technique: slugOf(technique) },
};
const labLink = {
  path: "/controller-lab",
  query: { technique: slugOf(technique) },
};
const toMs = (frames: number): number => Math.round((frames * 1000) / 60);
const isAbbrInName = technique.name
  .toLowerCase()
  .includes(technique.abbr.toLowerCase());

usePublicPage({
  title: `${technique.name}${isAbbrInName ? "" : ` (${technique.abbr})`} in Tekken 8: input, timing, mistakes | Tekken Execution Lab`,
  description: `${technique.purpose} How to do it in Tekken 8 on keyboard and controller, frame by frame, with the usual mistakes.`,
  trail: [
    { name: "Start", path: "/" },
    { name: "Techniques", path: "/techniques" },
    { name: technique.name, path: `/techniques/${slugOf(technique)}` },
  ],
  data: {
    "@type": "TechArticle",
    headline: `${technique.name} in Tekken 8`,
    description: technique.purpose,
    about: { "@type": "VideoGame", name: "Tekken 8" },
    inLanguage: "en",
  },
});
</script>

<template>
  <main class="page guide">
    <p class="label">
      <NuxtLink to="/techniques" no-prefetch>Techniques</NuxtLink> /
      {{ CATEGORY_NAMES[technique.category] }}
    </p>
    <header>
      <div>
        <h1>{{ technique.name }}</h1>
        <p class="label">
          {{ technique.abbr }}, {{ CATEGORY_NAMES[technique.category] }},
          difficulty {{ technique.difficulty }} of 5
        </p>
      </div>
      <div class="row">
        <NuxtLink :to="practiceLink" no-prefetch class="btn is-primary"
          >Start practice</NuxtLink
        ><NuxtLink :to="labLink" no-prefetch class="btn"
          >See the hands</NuxtLink
        >
      </div>
    </header>
    <p>{{ technique.purpose }}</p>

    <section>
      <h2>Input</h2>
      <dl class="inputs">
        <div>
          <dt>Notation</dt>
          <dd>
            <SequenceStrip
              :route="first.route"
              :labels="guide.notation"
              has-frames
            />
          </dd>
        </div>
        <div>
          <dt>Keyboard, standing on the left</dt>
          <dd>
            <SequenceStrip
              :route="first.route"
              :labels="guide.keys"
              has-frames
            />
          </dd>
        </div>
        <div>
          <dt>{{ guide.pad.name }}, standing on the left</dt>
          <dd>
            <SequenceStrip
              :route="guide.pad.method.route"
              :labels="guide.pad.labels"
              has-frames
            />
          </dd>
        </div>
      </dl>
    </section>

    <section v-for="method in guide.methods" :key="method.route.id">
      <h2>
        {{ guide.methods.length > 1 ? method.route.name : "Step by step" }}
      </h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Do this</th>
              <th>Input</th>
              <th>Target</th>
              <th>Allowed</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(step, index) in method.steps"
              :key="index"
              :class="{ 'is-loop': step.isLoopStart }"
            >
              <td class="num muted">{{ index + 1 }}</td>
              <td>
                {{ step.text }}{{ step.isJust ? ", on the same frame" : "" }}
              </td>
              <td>{{ step.input }}</td>
              <td class="num">{{ step.ideal }}f, {{ toMs(step.ideal) }} ms</td>
              <td class="num">{{ step.min }} to {{ step.max }}f</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="method.route.loop.length" class="label">
        Everything below the blue line repeats.
      </p>
      <p v-if="method.route.note" class="muted">{{ method.route.note }}</p>
      <p class="label">{{ CONFIDENCE_NAMES[method.route.confidence] }}.</p>
    </section>

    <section>
      <h2>On a controller</h2>
      <ol class="moves">
        <li v-for="(step, index) in guide.pad.method.steps" :key="index">
          {{ step.text }}{{ step.isJust ? ", on the same frame" : "" }}.
        </li>
      </ol>
      <p v-if="guide.pad.method.route.note" class="muted">
        {{ guide.pad.method.route.note }}
      </p>
    </section>

    <div class="columns">
      <section v-if="first.mistakes.length">
        <h2>Common mistakes</h2>
        <ul class="dashes">
          <li v-for="text in first.mistakes" :key="text">{{ text }}</li>
        </ul>
      </section>
      <section v-if="first.tips.length">
        <h2>Tips</h2>
        <ul class="dashes">
          <li v-for="text in first.tips" :key="text">{{ text }}</li>
        </ul>
      </section>
    </div>

    <section>
      <h2>Your numbers</h2>
      <ClientOnly
        ><GuideNumbers :technique-id="technique.id" /><template #fallback
          ><p class="muted">
            Your own results stay in your browser and show up here once you have
            practised.
          </p></template
        ></ClientOnly
      >
    </section>

    <section v-if="guide.related.length">
      <h2>Related techniques</h2>
      <ul class="links">
        <li v-for="item in guide.related" :key="item.id">
          <NuxtLink :to="`/techniques/${slugOf(item)}`" no-prefetch>{{
            item.name
          }}</NuxtLink>
          <span class="muted">{{ item.purpose }}</span>
        </li>
      </ul>
    </section>

    <section class="facts">
      <p>
        <b>{{ CONFIDENCE_NAMES[technique.confidence] }}.</b> For
        <template v-for="(id, index) in technique.characters" :key="id"
          >{{ index ? ", " : ""
          }}<NuxtLink :to="`/characters/${slugOfCharacter(id)}`" no-prefetch>{{
            CHARACTER_INFO[id].name
          }}</NuxtLink></template
        >.
      </p>
      <p class="label">
        Sources:
        <template v-for="(id, index) in technique.sources" :key="id"
          >{{ index ? ", " : ""
          }}<a
            v-if="SOURCES[id]?.url"
            :href="SOURCES[id].url"
            target="_blank"
            rel="noopener"
            >{{ SOURCES[id].title }}</a
          ><span v-else>{{ SOURCES[id]?.title }}</span></template
        >
      </p>
      <p class="label">
        How these numbers were chosen is on
        <NuxtLink to="/mechanics">Mechanics and limits</NuxtLink>.
      </p>
    </section>
  </main>
</template>

<style scoped lang="scss">
.guide {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 22px;
  max-width: 920px;
}
header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: end;
  gap: 12px 24px;
}
.btn {
  text-decoration: none;
  color: inherit;
  &.is-primary {
    color: var(--on-accent);
  }
}
section {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  align-content: start;
}
.inputs {
  display: grid;
  gap: 14px;
  dt {
    font: 500 14px/1.3 var(--condensed);
    color: var(--muted);
    margin-bottom: 5px;
  }
  dd {
    overflow-x: auto;
    padding-bottom: 3px;
  }
}
.is-loop td {
  border-top: 2px solid var(--hold);
}
.moves {
  counter-reset: move;
  li {
    counter-increment: move;
    display: grid;
    grid-template-columns: 26px 1fr;
    padding: 4px 0;
    &::before {
      content: counter(move);
      color: var(--muted);
    }
  }
}
.columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 22px;
}
.dashes li {
  padding: 3px 0 3px 14px;
  position: relative;
  &::before {
    content: "";
    position: absolute;
    left: 0;
    top: 14px;
    width: 6px;
    height: 2px;
    background: var(--muted);
  }
}
.links li {
  padding: 3px 0;
}
.facts {
  border-top: 1px solid var(--line);
  padding-top: 14px;
}
</style>
