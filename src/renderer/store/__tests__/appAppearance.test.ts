import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppSettingsStore, type AppSettings } from "../appSettingsStore";
import { BUILTIN_APP_THEMES, contrastRatio } from "../../themes/appThemes";
const api = vi.hoisted(() => ({
  getSettings: vi.fn(),
  saveSettings: vi.fn(async (_settings: AppSettings) => ({ success: true })),
}));
vi.mock("../../utils/api", () => ({ getApi: () => ({ app: api }) }));
beforeEach(() => {
  api.saveSettings.mockClear();
});
describe("appearance preferences", () => {
  it("opens in Prism and keeps Overprint on reload", async () => {
    const settings = useAppSettingsStore.getState;
    api.getSettings.mockResolvedValue({ success: true, settings: null });
    await settings().loadSettings();
    expect(settings()).toMatchObject({ theme: "dark", appColorTheme: "amagon-2" });
    expect(document.body.style.getPropertyValue("--color-accent")).toBe("#78C8FF");
    expect(document.body.style.getPropertyValue("--color-on-accent")).toBe("#0d111b");
    await settings().saveSettings({ theme: "light" });
    const saved = api.saveSettings.mock.lastCall;
    api.getSettings.mockResolvedValue({ success: true, settings: saved?.[0] });
    await settings().loadSettings();
    expect(settings().theme).toBe("light");
    expect(document.body.style.getPropertyValue("--color-bg-primary")).toBe("#FBF7EE");
    expect(document.body.style.getPropertyValue("--color-accent")).toBe("#BF3011");
    expect(document.body.style.getPropertyValue("--color-on-accent")).toBe("#ffffff");
  });
  it("upgrades the old default but respects a subsequent explicit Classic selection", async () => {
    const settings = useAppSettingsStore.getState;
    api.getSettings.mockResolvedValue({ success: true, settings: { theme: "light", appColorTheme: "classic" } });
    await settings().loadSettings();
    expect(settings()).toMatchObject({ theme: "light", appColorTheme: "amagon-2" });
    await settings().saveSettings({ appColorTheme: "classic" });
    const saved = api.saveSettings.mock.lastCall;
    api.getSettings.mockResolvedValue({ success: true, settings: saved?.[0] });
    await settings().loadSettings();
    expect(settings()).toMatchObject({ theme: "light", appColorTheme: "classic" });
  });
  it("leaves existing non-default palettes alone", async () => {
    api.getSettings.mockResolvedValue({ success: true, settings: { theme: "dark", appColorTheme: "forest" } });
    await useAppSettingsStore.getState().loadSettings();
    expect(useAppSettingsStore.getState().appColorTheme).toBe("forest");
    expect(document.body.hasAttribute("data-tint-brand")).toBe(true);
  });
  it("keeps button text legible on a midtone accent and restores the original wordmark", async () => {
    const original = BUILTIN_APP_THEMES[0];
    const gray = { ...original, id: "gray", dark: { ...original.dark, accent: "#777777" } };
    const settings = useAppSettingsStore.getState();
    await settings.saveSettings({ theme: "dark", appColorTheme: gray.id, customAppThemes: [gray] });
    const text = document.body.style.getPropertyValue("--color-on-accent");
    expect(contrastRatio(gray.dark.accent, text)).toBeGreaterThanOrEqual(4.5);
    expect(document.body.hasAttribute("data-tint-brand")).toBe(true);
    await settings.saveSettings({ appColorTheme: original.id, customAppThemes: [] });
    expect(document.body.hasAttribute("data-tint-brand")).toBe(false);
  });
  it("loads a custom family and applies the resolved mode without CSS injection", async () => {
    const custom = {
      ...BUILTIN_APP_THEMES[2],
      id: "my-theme",
      name: "My theme",
    };
    api.getSettings.mockResolvedValue({
      success: true,
      settings: {
        theme: "light",
        appColorTheme: custom.id,
        customAppThemes: [custom],
      },
    });
    await useAppSettingsStore.getState().loadSettings();
    expect(document.body.classList.contains("dark")).toBe(false);
    expect(document.body.style.getPropertyValue("--color-accent")).toBe(
      custom.light.accent,
    );
    await useAppSettingsStore.getState().saveSettings({
      theme: "dark",
      codePreferences: {
        fontSize: 16,
        tabSize: 4,
        wordWrap: false,
        minimap: false,
      },
    });
    expect(document.body.style.getPropertyValue("--color-accent")).toBe(
      custom.dark.accent,
    );
    expect(api.saveSettings).toHaveBeenLastCalledWith(
      expect.objectContaining({
        appColorTheme: "my-theme",
        customAppThemes: [custom],
        codePreferences: {
          fontSize: 16,
          tabSize: 4,
          wordWrap: false,
          minimap: false,
        },
      }),
    );
  });
  it("falls back safely for deleted themes and malformed editor preferences", async () => {
    api.getSettings.mockResolvedValue({
      success: true,
      settings: {
        theme: "bad",
        appColorTheme: "missing",
        customAppThemes: [null],
        codePreferences: {
          fontSize: 1000,
          tabSize: 8,
          wordWrap: "yes",
          minimap: 1,
        },
      },
    });
    await useAppSettingsStore.getState().loadSettings();
    expect(useAppSettingsStore.getState()).toMatchObject({
      theme: "dark",
      appColorTheme: "amagon-2",
      customAppThemes: [],
      codePreferences: {
        fontSize: 13,
        tabSize: 2,
        wordWrap: true,
        minimap: false,
      },
    });
  });
});

it("reports persistence failure while keeping the theme available for a retry", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  api.saveSettings.mockResolvedValueOnce({ success: false });
  try {
    expect(
      await useAppSettingsStore
        .getState()
        .saveSettings({ appColorTheme: "ocean" }),
    ).toBe(false);
    expect(useAppSettingsStore.getState().appColorTheme).toBe("ocean");
  } finally {
    error.mockRestore();
  }
});
