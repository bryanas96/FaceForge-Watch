import { LeftPanel } from "@/components/faceforge/LeftPanel";
import { CenterPanel } from "@/components/faceforge/CenterPanel";
import { RightPanel } from "@/components/faceforge/RightPanel";
import { useFaceForge } from "@/lib/use-faceforge";

export default function Editor() {
  const {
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
  } = useFaceForge();

  return (
    <div className="h-[100dvh] w-full flex overflow-hidden bg-background">
      <LeftPanel config={config} loadPreset={loadPreset} addField={addField} />

      <CenterPanel
        config={config}
        updateConfig={updateConfig}
        updateDevice={updateDevice}
        updateDisplay={updateDisplay}
        selectedFieldId={selectedFieldId}
        setSelectedFieldId={setSelectedFieldId}
        updateField={updateField}
      />

      <RightPanel
        config={config}
        selectedFieldId={selectedFieldId}
        updateField={updateField}
        updateDisplay={updateDisplay}
        deleteField={deleteField}
        duplicateField={duplicateField}
      />
    </div>
  );
}
