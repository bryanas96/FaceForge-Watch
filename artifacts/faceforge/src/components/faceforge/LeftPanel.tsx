import { useFaceForge } from "@/lib/use-faceforge";
import { PRESETS } from "@/lib/presets";
import { FIELD_CATEGORIES, createDefaultField, Field } from "@/types/LayoutConfig";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Plus } from "lucide-react";

interface LeftPanelProps {
  config: ReturnType<typeof useFaceForge>["config"];
  loadPreset: ReturnType<typeof useFaceForge>["loadPreset"];
  addField: ReturnType<typeof useFaceForge>["addField"];
}

export function LeftPanel({ config, loadPreset, addField }: LeftPanelProps) {
  const handleLoadPreset = (name: string) => {
    if (config.fields.length > 0) {
      if (!window.confirm("Loading a preset will replace your current design. Continue?")) {
        return;
      }
    }
    loadPreset(name);
  };

  const handleAddField = (type: string) => {
    addField(createDefaultField(type));
  };

  return (
    <div className="w-[260px] flex-shrink-0 flex flex-col border-r bg-sidebar h-full">
      <div className="p-4 border-b">
        <h2 className="text-xs font-semibold text-sidebar-foreground uppercase tracking-wider mb-3">Presets</h2>
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(PRESETS).map(([key, preset]) => (
            <Button
              key={key}
              variant="outline"
              size="sm"
              className="w-full text-xs justify-start px-2 bg-sidebar-accent border-sidebar-accent-border hover:bg-sidebar-accent/80"
              onClick={() => handleLoadPreset(key)}
              data-testid={`preset-${key}`}
            >
              {preset.meta.name}
            </Button>
          ))}
        </div>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-4">
          <h2 className="text-xs font-semibold text-sidebar-foreground uppercase tracking-wider mb-3">Data Fields</h2>
          <Accordion type="multiple" defaultValue={FIELD_CATEGORIES.map(c => c.label)}>
            {FIELD_CATEGORIES.map((cat) => (
              <AccordionItem value={cat.label} key={cat.label} className="border-b-0">
                <AccordionTrigger className="py-2 text-sm hover:no-underline hover:text-primary">
                  {cat.label}
                </AccordionTrigger>
                <AccordionContent className="pb-3">
                  <div className="flex flex-col gap-1">
                    {cat.fields.map((f) => (
                      <button
                        key={f.type}
                        onClick={() => handleAddField(f.type)}
                        data-testid={`field-chip-${f.type}`}
                        className="flex items-center justify-between px-2 py-1.5 rounded-md text-xs text-sidebar-foreground hover:bg-primary/10 hover:text-primary transition-colors text-left group"
                      >
                        <span>{f.label}</span>
                        <Plus className="w-3 h-3 opacity-0 group-hover:opacity-100" />
                      </button>
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </ScrollArea>
    </div>
  );
}
