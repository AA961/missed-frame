interface HostDownloads {
  save(file: { filename: string; data: string }): Promise<unknown>;
}
interface HostPage {
  claude?: { use?(name: "downloads"): Promise<HostDownloads | null> };
}

const saveWithLink = (name: string, text: string): void => {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const saveInHost = async (
  use: (name: "downloads") => Promise<HostDownloads | null>,
  name: string,
  text: string,
): Promise<void> => {
  const downloads = await use("downloads");
  // The player can still say no in that window. Then there is nothing to save.
  await downloads?.save({ filename: name, data: text }).catch(() => undefined);
};

/** Offers a text file for download. A claude.ai page blocks plain downloads, so its own save window is used there. */
export const saveFile = (name: string, text: string): void => {
  const host = (globalThis as HostPage).claude;
  if (host?.use) void saveInHost(host.use, name, text);
  else saveWithLink(name, text);
};

/** Lets the player pick a file and returns its text, or null when they change their mind. */
export const pickFile = (): Promise<string | null> =>
  new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (file) void file.text().then(resolve);
      else resolve(null);
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
