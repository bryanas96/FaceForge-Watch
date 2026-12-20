import { useState, useEffect } from "react";
import { Download, Loader2, Moon, Sun, Zap, Eye, EyeOff, Cpu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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

interface ApiError {
  error?: string;
  stderr?: string;
  details?: Record<string, string> | Array<{ path?: (string | number)[]; message?: string }>;
}

// Turns the server's 400 body into "error — fields.2.style.color: Invalid color (+1 more)".
function describeApiError(err: ApiError, fallback: string): string {
  const base = err.error ?? fallback;
  const entries = Array.isArray(err.details)
    ? err.details.map((d) => [(d.path ?? []).join("."), d.message ?? ""] as const)
    : Object.entries(err.details ?? {});
  if (entries.length === 0) return base;
  const [path, message] = entries[0];
  const more = entries.length > 1 ? ` (+${entries.length - 1} more)` : "";
  return `${base} — ${path ? `${path}: ` : ""}${message}${more}`;
}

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
  const [compiling, setCompiling] = useState(false);
  const [sdkStatus, setSdkStatus] = useState<"available" | "unavailable" | "unknown">("unknown");
  const { toast } = useToast();

  // Check SDK availability once on mount
  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((data: { sdk?: string }) => {
        setSdkStatus(data.sdk === "available" ? "available" : "unavailable");
      })
      .catch(() => setSdkStatus("unavailable"));
  }, []);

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
        const err = (await res.json().catch(() => ({}))) as ApiError;
        throw new Error(describeApiError(err, "Export failed"));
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

  const handleCompile = async () => {
    setCompiling(true);
    try {
      const deviceLabel = DEVICES[config.device.id]?.label ?? config.device.id;
      const res = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as ApiError;
        const detail = err.stderr
          ? `\n${err.stderr.slice(0, 300)}${err.stderr.length > 300 ? "…" : ""}`
          : "";
        throw new Error(describeApiError(err, "Compilation failed") + detail);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safeName = config.meta.name.replace(/[^a-z0-9_\-]/gi, "_").toLowerCase();
      a.href = url;
      a.download = `${safeName}_watchface.prg`;
      a.click();
      URL.revokeObjectURL(url);
      toast({
        title: "Compilation complete",
        description: `${safeName}_watchface.prg ready — copy it to GARMIN/Apps on the watch over USB`,
      });
    } catch (e) {
      toast({
        title: "Compilation failed",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setCompiling(false);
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

  const sdkUnavailable = sdkStatus === "unavailable";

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
          maxLength={64}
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

        <div className="ml-auto flex items-center gap-2">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button
                    data-testid="compile-button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1.5 border-border/50"
                    onClick={handleCompile}
                    disabled={compiling || sdkUnavailable}
                  >
                    {compiling ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Cpu className="w-3 h-3" />
                    )}
                    {compiling
                      ? `Compiling for ${DEVICES[config.device.id]?.label ?? config.device.id}…`
                      : "Compile .prg"}
                  </Button>
                </span>
              </TooltipTrigger>
              {sdkUnavailable && (
                <TooltipContent side="bottom" className="max-w-xs text-xs">
                  Garmin SDK not installed on this server.
                  Run <code className="font-mono">scripts/setup-connectiq-sdk.sh</code> and
                  set <code className="font-mono">CONNECTIQ_SDK_PATH</code> to enable compilation.
                </TooltipContent>
              )}
            </Tooltip>
          </TooltipProvider>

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
