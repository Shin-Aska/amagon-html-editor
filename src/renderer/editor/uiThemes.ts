import type { EditorRequest } from "../../shared/editor/tools";
import { useAppSettingsStore, type AppSettings } from "../store/appSettingsStore";
import {
  APP_TOKEN_LABELS, BUILTIN_APP_THEMES, DEFAULT_APP_THEME_ID, MAX_CUSTOM_APP_THEMES, contrastRatio, parseAppTheme,
  type AppColorTheme,
} from "../themes/appThemes";
import { checkText } from "../../shared/editor/validation";
import type { Proposal } from "./proposals";

type Appearance = Pick<AppSettings, "theme" | "appColorTheme" | "customAppThemes">;
const themeEdits = ["create_ui_theme", "update_ui_theme", "apply_ui_theme", "set_ui_mode", "delete_ui_theme"] as const;
type ThemeEdit = Extract<EditorRequest, { name: typeof themeEdits[number] }>;

export function isUiThemeEdit(request: EditorRequest): request is ThemeEdit {
  return themeEdits.some(name => name === request.name);
}

function findTheme(id: string, custom: AppColorTheme[]) {
  const builtin = BUILTIN_APP_THEMES.find(t => t.id === id);
  const theme = builtin ?? custom.find(t => t.id === id);
  if (!theme) throw new Error("Unknown UI theme. Use list_ui_themes.");
  return { theme, builtin: !!builtin };
}

export function readUiTheme(request: Extract<EditorRequest, { name: "list_ui_themes" | "get_ui_theme" }>) {
  const { appColorTheme: activeThemeId, theme: mode, customAppThemes } = useAppSettingsStore.getState();
  if (request.name === "get_ui_theme") {
    return { activeThemeId, mode, ...findTheme(request.args.themeId ?? activeThemeId, customAppThemes), colors: APP_TOKEN_LABELS };
  }
  return {
    activeThemeId, mode, customLimit: MAX_CUSTOM_APP_THEMES,
    themes: [...BUILTIN_APP_THEMES, ...customAppThemes].map(({ id, name }, index) =>
      ({ id, name, builtin: index < BUILTIN_APP_THEMES.length })),
  };
}

export function uiThemeProposal(request: ThemeEdit): Proposal {
  const { appColorTheme, theme, customAppThemes } = useAppSettingsStore.getState();
  const next: Appearance = { appColorTheme, theme, customAppThemes };
  let label: string;
  let prior: AppColorTheme | undefined;
  let changed: AppColorTheme | undefined;
  switch (request.name) {
    case "create_ui_theme":
    case "update_ui_theme": {
      const args = request.args;
      const creating = !("themeId" in args);
      if (creating && customAppThemes.length >= MAX_CUSTOM_APP_THEMES)
        throw new Error("The custom theme library is full. Delete a theme before adding another.");
      const base = findTheme(creating ? args.baseThemeId ?? appColorTheme : args.themeId, customAppThemes);
      if (!creating && base.builtin) throw new Error("Use create_ui_theme to customize a copy of a built-in theme.");
      if (args.name !== undefined) checkText(args.name);
      // Use the same complete-palette validator as Appearance's JSON import.
      const parsed = parseAppTheme({ format: "amagon-ui-theme", version: 1, theme: {
        name: args.name ?? base.theme.name,
        light: { ...base.theme.light, ...args.light },
        dark: { ...base.theme.dark, ...args.dark },
      } });
      if (creating) {
        label = "Create UI theme “" + parsed.name + "”";
        changed = parsed;
        next.customAppThemes = [...customAppThemes, parsed];
        if (args.activate) next.appColorTheme = parsed.id;
      } else {
        label = "Update UI theme “" + base.theme.name + "”";
        prior = base.theme;
        const updated = { ...parsed, id: prior.id };
        changed = updated;
        next.customAppThemes = customAppThemes.map(t => t.id === updated.id ? updated : t);
      }
      break;
    }
    case "delete_ui_theme": {
      const item = findTheme(request.args.themeId, customAppThemes);
      if (item.builtin) throw new Error("Built-in UI themes cannot be deleted.");
      prior = item.theme;
      label = "Delete UI theme “" + prior.name + "”";
      next.customAppThemes = customAppThemes.filter(t => t.id !== item.theme.id);
      if (appColorTheme === prior.id) next.appColorTheme = DEFAULT_APP_THEME_ID;
      break;
    }
    case "apply_ui_theme": {
      const { theme: selected } = findTheme(request.args.themeId, customAppThemes);
      next.appColorTheme = selected.id;
      next.theme = request.args.mode ?? theme;
      label = "Apply UI theme “" + selected.name + "”";
      break;
    }
    case "set_ui_mode":
      next.theme = request.args.mode;
      label = "Switch Amagon to " + next.theme + " mode";
      break;
  }
  const active = findTheme(next.appColorTheme, next.customAppThemes).theme;
  const preview = changed ?? active;
  const warnings = (["light", "dark"] as const).flatMap(mode => {
    const { textPrimary, bgPrimary } = preview[mode];
    const ratio = contrastRatio(textPrimary, bgPrimary);
    return ratio < 4.5 ? ["Low text contrast in " + mode + " mode (" + ratio.toFixed(1) + "∶1)."] : [];
  });
  const describe = (id: string, mode: string, item?: AppColorTheme) =>
    JSON.stringify({ activeThemeId: id, mode, customTheme: item }, null, 2);
  return {
    label, language: "json", themeId: changed?.id ?? prior?.id ?? active.id,
    uiTheme: preview, pageIds: [],
    summary: [
      "Saves to App Settings across all projects. Website colors stay unchanged.",
      "Active after approval · " + active.name + " (" + next.theme + ")",
      ...warnings,
    ],
    confirmLabel: request.name === "delete_ui_theme" ? "Delete UI theme" : "Save appearance",
    before: describe(appColorTheme, theme, prior),
    after: describe(next.appColorTheme, next.theme, changed),
    async apply() {
      const saved = await useAppSettingsStore.getState().saveSettings(next, { rollbackOnFailure: true });
      if (!saved) throw new Error("Could not save app appearance.");
    },
  };
}
