import { useState, useEffect, useCallback, useRef } from "react";
import { backgroundRenderKey, renderBackgroundPng } from "./background-image";
import { LayoutConfig, Field, DEVICES, retargetLayout } from "@/types/LayoutConfig";
import { PRESETS } from "./presets";
import { restoreLayout } from "./restore-layout";
import { toast } from "@/hooks/use-toast";

const AUTOSAVE_KEY = "faceforge_autosave";
const AUTOSAVE_BACKUP_KEY = "faceforge_autosave_backup";

function newAppId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback for non-secure contexts: RFC 4122 v4 from Math.random
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

// Every project needs its own Connect IQ application id; otherwise two
// exported faces overwrite each other on the watch.
function withAppId(config: LayoutConfig): LayoutConfig {
  if (config.meta?.appId) return config;
  return { ...config, meta: { ...config.meta, appId: newAppId() } };
}

// Layouts saved before the device table was corrected (e.g. Forerunner 255
// Music at 218 px instead of 260) are rescaled to the real screen size.
function withRealResolution(config: LayoutConfig): LayoutConfig {
  const d = DEVICES[config.device?.id];
  if (!d || (config.device.width === d.width && config.device.shape === d.shape)) return config;
  return retargetLayout(config, config.device.id);
}

// Load the autosave through the shared schema (see restore-layout.ts). When it
// can't be used, the original text is kept under AUTOSAVE_BACKUP_KEY before
// the autosave is overwritten, and the user is told.
function loadInitialLayout(): LayoutConfig {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(AUTOSAVE_KEY);
    if (saved) {
      const result = restoreLayout(JSON.parse(saved));
      if (result) {
        if (result.repaired) {
          localStorage.setItem(AUTOSAVE_BACKUP_KEY, saved);
          queueMicrotask(() =>
            toast({
              title: "Saved design repaired",
              description:
                result.droppedFields > 0
                  ? `${result.droppedFields} field(s) could not be restored and were removed.`
                  : "Some invalid values were reset to defaults.",
            }),
          );
        }
        return withRealResolution(withAppId(result.config));
      }
      throw new Error("Saved layout failed validation");
    }
  } catch (e) {
    console.error("Failed to load autosave", e);
    if (saved) {
      localStorage.setItem(AUTOSAVE_BACKUP_KEY, saved);
      queueMicrotask(() =>
        toast({
          title: "Couldn't restore your saved design",
          description: `Started from the Minimalist preset. The old data was kept in localStorage ("${AUTOSAVE_BACKUP_KEY}").`,
          variant: "destructive",
        }),
      );
    }
  }
  return withAppId(PRESETS.minimalist);
}

// Loaded once per page: React may call state initialisers more than once
// (StrictMode), and loading shows toasts and writes a backup.
let initialLayout: LayoutConfig | null = null;
let autosaveWarned = false;

export function useFaceForge() {
  const [config, setConfig] = useState<LayoutConfig>(
    () => (initialLayout ??= loadInitialLayout()),
  );

  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);

  useEffect(() => {
    const timeout = setTimeout(() => {
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(config));
      } catch (e) {
        // Quota exceeded (a big background picture): keep working, warn once
        console.error("Autosave failed", e);
        if (!autosaveWarned) {
          autosaveWarned = true;
          toast({
            title: "Autosave failed",
            description: "The design is too big for browser storage. Try a smaller background image.",
            variant: "destructive",
          });
        }
      }
    }, 500);
    return () => clearTimeout(timeout);
  }, [config]);

  // The background picture's PNG is rendered for the current device, size,
  // opacity and background colour; render it again whenever one changes.
  const renderKey = backgroundRenderKey(config);
  const renderedKey = useRef<string | null>(null);
  useEffect(() => {
    if (renderKey === null || renderKey === renderedKey.current) return;
    renderedKey.current = renderKey;
    const img = config.display.backgroundImage!;
    let cancelled = false;
    renderBackgroundPng(config, img)
      .then((png) => {
        if (cancelled) return;
        setConfig((prev) =>
          prev.display.backgroundImage && backgroundRenderKey(prev) === renderKey
            ? { ...prev, display: { ...prev.display, backgroundImage: { ...prev.display.backgroundImage, png } } }
            : prev,
        );
      })
      .catch((e) => {
        console.error("Background image render failed", e);
        toast({ title: "Couldn't render the background image", description: String(e?.message ?? e), variant: "destructive" });
      });
    return () => {
      cancelled = true;
      // Allow a retry if this render was superseded before it finished
      if (renderedKey.current === renderKey) renderedKey.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderKey]);

  const updateConfig = useCallback((updates: Partial<LayoutConfig>) => {
    setConfig((prev) => ({ ...prev, ...updates }));
  }, []);

  const updateDevice = useCallback((updates: Partial<LayoutConfig["device"]>) => {
    setConfig((prev) => {
      // Switching device rescales the whole layout to the new screen size
      if (updates.id && updates.id !== prev.device.id) {
        return retargetLayout(prev, updates.id);
      }
      return { ...prev, device: { ...prev.device, ...updates } };
    });
  }, []);

  const updateDisplay = useCallback((updates: Partial<LayoutConfig["display"]>) => {
    setConfig((prev) => ({ ...prev, display: { ...prev.display, ...updates } }));
  }, []);

  const addField = useCallback((field: Field) => {
    setConfig((prev) => ({ ...prev, fields: [...prev.fields, field] }));
    setSelectedFieldId(field.id);
  }, []);

  const updateField = useCallback((id: string, updates: Partial<Field> | ((f: Field) => Field)) => {
    setConfig((prev) => ({
      ...prev,
      fields: prev.fields.map((f) => {
        if (f.id !== id) return f;
        if (typeof updates === "function") {
          return updates(f);
        }
        return { ...f, ...updates } as Field;
      }),
    }));
  }, []);

  const deleteField = useCallback((id: string) => {
    setConfig((prev) => ({
      ...prev,
      fields: prev.fields.filter((f) => f.id !== id),
    }));
    setSelectedFieldId((prev) => (prev === id ? null : prev));
  }, []);

  const duplicateField = useCallback((id: string) => {
    setConfig((prev) => {
      const field = prev.fields.find((f) => f.id === id);
      if (!field) return prev;
      const newField = { ...field, id: `field_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, x: field.x + 10, y: field.y + 10 };
      return { ...prev, fields: [...prev.fields, newField] };
    });
  }, []);

  const loadPreset = useCallback((presetName: string) => {
    const preset = PRESETS[presetName];
    if (preset) {
      // A preset starts a new project: give it a fresh app id
      setConfig({ ...preset, meta: { ...preset.meta, appId: newAppId() } });
      setSelectedFieldId(null);
    }
  }, []);

  return {
    config,
    selectedFieldId,
    setSelectedFieldId,
    updateConfig,
    updateDevice,
    updateDisplay,
    addField,
    updateField,
    deleteField,
    duplicateField,
    loadPreset,
  };
}
