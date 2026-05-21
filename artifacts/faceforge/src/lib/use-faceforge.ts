import { useState, useEffect, useCallback } from "react";
import { LayoutConfig, Field } from "@/types/LayoutConfig";
import { PRESETS } from "./presets";

const AUTOSAVE_KEY = "faceforge_autosave";

export function useFaceForge() {
  const [config, setConfig] = useState<LayoutConfig>(() => {
    try {
      const saved = localStorage.getItem(AUTOSAVE_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error("Failed to load autosave", e);
    }
    return PRESETS.minimalist;
  });

  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);

  useEffect(() => {
    const timeout = setTimeout(() => {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(config));
    }, 500);
    return () => clearTimeout(timeout);
  }, [config]);

  const updateConfig = useCallback((updates: Partial<LayoutConfig>) => {
    setConfig((prev) => ({ ...prev, ...updates }));
  }, []);

  const updateDevice = useCallback((updates: Partial<LayoutConfig["device"]>) => {
    setConfig((prev) => ({ ...prev, device: { ...prev.device, ...updates } }));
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
      setConfig(preset);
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
