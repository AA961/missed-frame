<script setup lang="ts">
import { ref } from "vue";
import { defaultProfiles, type ControlProfile } from "@/engine/input/bindings";
import { ask } from "@/composables/useConfirm";
import { useSettings } from "@/stores/settings";
import { pickFile, saveFile } from "@/utilities/files";

const settings = useSettings();
const { state } = settings;
const FORMAT = "tekken-execution-lab/controls";
const error = ref("");

const copyOf = (profile: ControlProfile): ControlProfile =>
  JSON.parse(JSON.stringify(profile)) as ControlProfile;
const add = (profile: ControlProfile): void => {
  profile.id = `profile-${Date.now().toString(36)}`;
  state.profiles.push(profile);
  state.profileId = profile.id;
};
const create = (): void =>
  add({ ...copyOf(defaultProfiles()[1]), name: "New layout" });
const duplicate = (): void =>
  add({ ...copyOf(settings.profile), name: `${settings.profile.name} copy` });
const exportProfile = (): void =>
  saveFile(
    `controls-${settings.profile.name}.json`,
    JSON.stringify(
      { format: FORMAT, version: 1, profile: settings.profile },
      null,
      2,
    ),
  );
const importProfile = async (): Promise<void> => {
  const text = await pickFile();
  if (!text) return;
  try {
    const data = JSON.parse(text) as {
      format?: string;
      profile?: ControlProfile;
    };
    if (data.format !== FORMAT || !data.profile?.bindings)
      throw new Error("This file is not a control layout from this app.");
    add({
      id: "",
      name: String(data.profile.name || "Imported layout").slice(0, 40),
      bindings: {
        ...copyOf(defaultProfiles()[1]).bindings,
        ...data.profile.bindings,
      },
    });
    error.value = "";
  } catch (problem) {
    error.value =
      problem instanceof Error ? problem.message : "This file cannot be read.";
  }
};
const remove = async (): Promise<void> => {
  const answer = await ask({
    title: `Delete ${settings.profile.name}?`,
    text: "The keys in this layout are lost. Your other layouts stay.",
    choices: [{ id: "yes", name: "Delete layout", isDanger: true }],
  });
  if (answer !== "yes" || state.profiles.length < 2) return;
  const id = state.profileId;
  state.profileId = state.profiles.find((item) => item.id !== id)?.id ?? "";
  state.profiles = state.profiles.filter((item) => item.id !== id);
};
const restore = async (): Promise<void> => {
  const answer = await ask({
    title: "Restore the default keys?",
    text: `Every key in ${settings.profile.name} goes back to its first setting.`,
    choices: [{ id: "yes", name: "Restore defaults", isPrimary: true }],
  });
  if (answer !== "yes") return;
  const defaults = defaultProfiles();
  settings.setBindings(
    (defaults.find((item) => item.id === state.profileId) ?? defaults[0])
      .bindings,
  );
};
const rename = (event: Event): void => {
  const target = state.profiles.find((item) => item.id === state.profileId);
  const name = (event.target as HTMLInputElement).value.trim();
  if (target && name) target.name = name;
};
</script>

<template>
  <div class="profiles">
    <label
      >Layout<select v-model="state.profileId" class="field">
        <option v-for="item in state.profiles" :key="item.id" :value="item.id">
          {{ item.name }}
        </option>
      </select></label
    >
    <label
      >Name<input
        class="field"
        maxlength="40"
        :value="settings.profile.name"
        @change="rename"
    /></label>
    <div class="row">
      <button type="button" class="btn is-small" @click="create">New</button>
      <button type="button" class="btn is-small" @click="duplicate">
        Duplicate
      </button>
      <button type="button" class="btn is-small" @click="exportProfile">
        Export
      </button>
      <button type="button" class="btn is-small" @click="importProfile">
        Import
      </button>
      <button type="button" class="btn is-small" @click="restore">
        Restore defaults
      </button>
      <button
        type="button"
        class="btn is-small"
        :disabled="state.profiles.length < 2"
        @click="remove"
      >
        Delete
      </button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped lang="scss">
.profiles {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 12px 16px;
}
label {
  display: grid;
  gap: 4px;
}
.error {
  color: var(--wrong);
  width: 100%;
}
</style>
