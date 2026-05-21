import { useState } from "react";
import { Download, Loader2, Moon, Sun, Zap, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { WatchCanvas } from "./WatchCanvas";
import {
  LayoutConfig,
  DEVICES,
  DeviceId,
  Field,
} from "@/types/LayoutConfig";
import { useToast } from "@/hooks/use-toast";

interface CenterPanelProps {
  config: LayoutConfig;
  updateConfig: (u: Partial<LayoutConfig>) => void;
  updateDevice: (u: Partial<LayoutConfig["device"]>) => void;
  updateDisplay: (u: Partial<LayoutConfig["display"]>) => void;
  selectedFieldId: string | null;
  setSelectedFieldId: (id: string | null) => void;
  updateField: (id: string, updates: Partial<Field> | ((f: Field) => Field)) => void;
}

const THEME_ICONS = {
  dark: Moon,
  light: Sun,
  amoled: Zap,
};

export function CenterPanel({
  config,
  updateConfig,
  updateDevice,
  updateDisplay,
  selectedFieldId,
  setSelectedFieldId,
  updateField,
}: CenterPanelProps) {
  const [exporting, setExporting] = useState(false);
  const { toast } = useToast();

  const handleDeviceChange = (deviceId: string) => {
    const d = DEVICES[deviceId as DeviceId];
    if (!d) return;
    updateDevice({ id: deviceId as DeviceId, shape: d.shape, width: d.width, height: d.height });
  };

  const handleThemeCycle = () => {
    const order = ["dark", "light", "amoled"] as const;
    const cur = order.indexOf(config.display.theme);
    updateDisplay({ theme: order[(cur + 1) % order.length] });
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: string }).error ?? "Export failed");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safeName = config.meta.name.replace(/[^a-z0-9_\-]/gi, "_").toLowerCase();
      a.href = url;
      a.download = `${safeName}_watchface.zip`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: "Export complete", description: `${safeName}_watchface.zip downloaded` });
    } catch (e) {
      toast({
        title: "Export failed",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  const handleUpdateFieldPosition = (id: string, x: number, y: number) => {
    updateField(id, { x, y } as Partial<Field>);
  };

  const handleUpdateFieldSize = (id: string, w: number, h: number) => {
    updateField(id, { width: w, height: h } as Partial<Field>);
  };

  const ThemeIcon = THEME_ICONS[config.display.theme];

  const bgColor =
    config.display.background.type === "solid"
      ? config.display.background.color
      : config.display.background.type === "gradient"
      ? config.display.background.colorStart
      : "#000000";

  return (
    <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2 border-b bg-card shrink-0 flex-wrap">
        <input
          value={config.meta.name}
          onChange={(e) =>
            updateConfig({ meta: { ...config.meta, name: e.target.value } })
          }
          className="bg-transparent text-sm font-medium text-foreground border-none outline-none focus:bg-muted/30 rounded px-1 py-0.5 w-36 min-w-0"
          placeholder="Watch face name"
        />

        <div className="w-px h-4 bg-border shrink-0" />

        <Select value={config.device.id} onValueChange={handleDeviceChange}>
          <SelectTrigger
            data-testid="device-selector"
            className="h-7 text-xs w-44 border-border/50"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(DEVICES).map(([id, d]) => (
              <SelectItem key={id} value={id} className="text-xs">
                {d.label}
                <span className="text-muted-foreground ml-1">
                  {d.width}×{d.height}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          data-testid="theme-switcher"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs gap-1 border-border/50"
          onClick={handleThemeCycle}
        >
          <ThemeIcon className="w-3 h-3" />
          {config.display.theme.charAt(0).toUpperCase() + config.display.theme.slice(1)}
        </Button>

        <Button
          data-testid="always-on-toggle"
          variant={config.display.alwaysOnMode ? "default" : "outline"}
          size="sm"
          className="h-7 px-2 text-xs gap-1 border-border/50"
          onClick={() => updateDisplay({ alwaysOnMode: !config.display.alwaysOnMode })}
        >
          {config.display.alwaysOnMode ? (
            <Eye className="w-3 h-3" />
          ) : (
            <EyeOff className="w-3 h-3" />
          )}
          AOD
        </Button>

        <div className="flex items-center gap-1.5">
          <label className="text-xs text-muted-foreground">BG</label>
          <input
            type="color"
            value={bgColor}
            onChange={(e) => {
              if (config.display.background.type === "solid") {
                updateDisplay({ background: { type: "solid", color: e.target.value } });
              } else if (config.display.background.type === "gradient") {
                updateDisplay({
                  background: { ...config.display.background, colorStart: e.target.value },
                });
              }
            }}
            className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
            title="Background color"
          />
        </div>

        <div className="ml-auto">
          <Button
            data-testid="export-button"
            size="sm"
            className="h-7 text-xs gap-1.5 bg-primary hover:bg-primary/90"
            onClick={handleExport}
            disabled={exporting}
          >
            {exporting ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Download className="w-3 h-3" />
            )}
            Export .zip
          </Button>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center overflow-auto p-6 bg-background/50">
        <WatchCanvas
          config={config}
          selectedFieldId={selectedFieldId}
          onSelectField={setSelectedFieldId}
          onUpdateFieldPosition={handleUpdateFieldPosition}
          onUpdateFieldSize={handleUpdateFieldSize}
        />
      </div>
    </div>
  );
}
