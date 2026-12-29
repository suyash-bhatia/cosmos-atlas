import { useCallback, useRef, useState } from 'react';
import { IntroSplash } from './components/IntroSplash';
import { LeftExplorerPanel } from './components/LeftExplorerPanel';
import { ObjectDossier } from './components/ObjectDossier';
import { SimControlsHud } from './components/SimControlsHud';
import { type LayerToggles, SpaceViewport } from './components/SpaceViewport';
import { CATALOG_MAP } from './data/cosmosCatalog';
import type { SimulationScaleMode } from './types/cosmos';

export function App() {
  const [selectedId, setSelectedId] = useState<string>('earth');
  const [flyTrigger, setFlyTrigger] = useState<number>(0);
  const [simEpochReset, setSimEpochReset] = useState<{ ms: number; seq: number }>(() => ({
    ms: Date.now(),
    seq: 0,
  }));
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [timeSpeedDaysPerSec, setTimeSpeedDaysPerSec] = useState<number>(1 / 86400);
  const [scaleMode, setScaleMode] = useState<SimulationScaleMode>('observatory');
  const [dossierCollapsed, setDossierCollapsed] = useState<boolean>(false);
  const [introPhase, setIntroPhase] = useState<'showing' | 'fading' | 'done'>('showing');
  const clockSpanRef = useRef<HTMLSpanElement | null>(null);

  // Clear, uncluttered space defaults: NO floating label spam, NO all-orbits wireframe web
  const [layers, setLayers] = useState<LayerToggles>({
    orbits: false,
    constellations: false,
    spacecraft: true,
    labels: false,
  });

  const selectedObject = CATALOG_MAP.get(selectedId) ?? CATALOG_MAP.get('earth')!;

  const handleSelectAndLocate = useCallback((id: string) => {
    if (!CATALOG_MAP.has(id)) return;
    setSelectedId(id);
    setFlyTrigger((n) => n + 1);
    setDossierCollapsed(false);
  }, []);

  const handleRelocate = useCallback(() => {
    setFlyTrigger((n) => n + 1);
  }, []);

  const handleToggleCollapse = useCallback(() => {
    setDossierCollapsed((c) => !c);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((p) => !p);
  }, []);

  const handleChangeSpeed = useCallback((days: number) => {
    setTimeSpeedDaysPerSec(days);
    setIsPlaying(true);
  }, []);

  const handleResetToNow = useCallback(() => {
    setSimEpochReset((prev) => ({ ms: Date.now(), seq: prev.seq + 1 }));
  }, []);

  const handleToggleScaleMode = useCallback(() => {
    setScaleMode((m) => (m === 'observatory' ? 'true_scale' : 'observatory'));
  }, []);

  const handleToggleLayer = useCallback((key: keyof LayerToggles) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleIntroFadeStart = useCallback(() => {
    setIntroPhase('fading');
  }, []);

  const handleIntroComplete = useCallback(() => {
    setIntroPhase('done');
  }, []);

  return (
    <div className="cosmos-app">
      <SpaceViewport
        selectedId={selectedId}
        onSelectObject={handleSelectAndLocate}
        flyTrigger={flyTrigger}
        simEpochReset={simEpochReset}
        timeSpeedDaysPerSec={timeSpeedDaysPerSec}
        isPlaying={isPlaying}
        clockSpanRef={clockSpanRef}
        scaleMode={scaleMode}
        layers={layers}
      />

      <div className={`cosmos-hud-chrome ${introPhase === 'showing' ? 'is-intro-hidden' : 'is-intro-visible'}`}>
        <LeftExplorerPanel selectedId={selectedId} onLocateObject={handleSelectAndLocate} />

        <ObjectDossier
          object={selectedObject}
          onSelectObject={handleSelectAndLocate}
          onRelocate={handleRelocate}
          isCollapsed={dossierCollapsed}
          onToggleCollapse={handleToggleCollapse}
        />

        <SimControlsHud
          initialTimeMs={simEpochReset.ms}
          clockSpanRef={clockSpanRef}
          isPlaying={isPlaying}
          onTogglePlay={handleTogglePlay}
          timeSpeedDaysPerSec={timeSpeedDaysPerSec}
          onChangeSpeed={handleChangeSpeed}
          onResetToNow={handleResetToNow}
          scaleMode={scaleMode}
          onToggleScaleMode={handleToggleScaleMode}
          layers={layers}
          onToggleLayer={handleToggleLayer}
        />
      </div>

      {introPhase !== 'done' && (
        <IntroSplash onFadeStart={handleIntroFadeStart} onComplete={handleIntroComplete} />
      )}
    </div>
  );
}

export default App;
