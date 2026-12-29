import { useCallback, useRef, useState } from 'react';
import { IntroSplash } from './components/IntroSplash';
import { LeftExplorerPanel } from './components/LeftExplorerPanel';
import { ObjectDossier } from './components/ObjectDossier';
import { SimControlsHud } from './components/SimControlsHud';
import { type SkyAimState, SkyCompassHud } from './components/SkyCompassHud';
import { type LayerToggles, SpaceViewport } from './components/SpaceViewport';
import { CATALOG_MAP } from './data/cosmosCatalog';
import type { ObserverLocation, SimulationScaleMode } from './types/cosmos';

const OBSERVER_STORAGE_KEY = 'cosmos_atlas_observer_v1';

function loadSavedObserver(): ObserverLocation | null {
  try {
    const raw = localStorage.getItem(OBSERVER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ObserverLocation;
    if (
      typeof parsed?.latDeg === 'number' &&
      typeof parsed?.lonDeg === 'number' &&
      typeof parsed?.label === 'string'
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage errors cleanly
  }
  return null;
}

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
  const [observerLocation, setObserverLocationState] = useState<ObserverLocation | null>(
    loadSavedObserver
  );
  const [skyViewActive, setSkyViewActive] = useState<boolean>(false);
  const [skyPreviewOffsetHours, setSkyPreviewOffsetHours] = useState<number>(0);
  const [skyAim, setSkyAim] = useState<SkyAimState>({ azimuthDeg: 180, altitudeDeg: 30 });
  const [sensorActive, setSensorActive] = useState<boolean>(false);
  const [sensorAim, setSensorAim] = useState<SkyAimState | null>(null);
  const clockSpanRef = useRef<HTMLSpanElement | null>(null);

  // Clear, uncluttered space defaults: NO floating label spam, NO all-orbits wireframe web
  const [layers, setLayers] = useState<LayerToggles>({
    orbits: false,
    constellations: false,
    spacecraft: true,
    labels: false,
  });

  const selectedObject = CATALOG_MAP.get(selectedId) ?? CATALOG_MAP.get('earth')!;

  const handleSetObserverLocation = useCallback((loc: ObserverLocation | null) => {
    setObserverLocationState(loc);
    try {
      if (loc) {
        localStorage.setItem(OBSERVER_STORAGE_KEY, JSON.stringify(loc));
      } else {
        localStorage.removeItem(OBSERVER_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors cleanly
    }
  }, []);

  const handleSelectAndLocate = useCallback(
    (id: string) => {
      const target = CATALOG_MAP.get(id);
      if (!target) return;
      if (skyViewActive && !target.skyCoords) {
        setSkyViewActive(false);
      }
      setSelectedId(id);
      setFlyTrigger((n) => n + 1);
      setDossierCollapsed(false);
    },
    [skyViewActive]
  );

  const handleLocateInMySky = useCallback(
    (id: string) => {
      if (!CATALOG_MAP.has(id)) return;
      setSelectedId(id);
      if (observerLocation) {
        setSkyViewActive(true);
      }
      setFlyTrigger((n) => n + 1);
      setDossierCollapsed(false);
    },
    [observerLocation]
  );

  const handleToggleSkyView = useCallback(() => {
    if (!observerLocation) return;
    setSkyViewActive((v) => {
      if (v) setSensorActive(false);
      return !v;
    });
    setFlyTrigger((n) => n + 1);
  }, [observerLocation]);

  const handleExitSkyView = useCallback(() => {
    setSkyViewActive(false);
    setSensorActive(false);
    setFlyTrigger((n) => n + 1);
  }, []);

  const handleCenterOnTarget = useCallback(() => {
    setSensorActive(false);
    setFlyTrigger((n) => n + 1);
  }, []);

  const handleSensorOrientation = useCallback((aim: SkyAimState) => {
    setSensorAim(aim);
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
    setSkyPreviewOffsetHours(0);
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
        observerLocation={observerLocation}
        skyViewActive={skyViewActive}
        skyPreviewOffsetHours={skyPreviewOffsetHours}
        sensorActive={sensorActive}
        sensorAim={sensorAim}
        onSkyAimChange={setSkyAim}
      />

      <div className={`cosmos-hud-chrome ${introPhase === 'showing' ? 'is-intro-hidden' : 'is-intro-visible'}`}>
        {skyViewActive && observerLocation && (
          <SkyCompassHud
            observerLocation={observerLocation}
            selectedObject={selectedObject}
            skyAim={skyAim}
            skyPreviewOffsetHours={skyPreviewOffsetHours}
            sensorActive={sensorActive}
            onToggleSensor={setSensorActive}
            onSensorOrientation={handleSensorOrientation}
            onCenterOnTarget={handleCenterOnTarget}
          />
        )}

        <LeftExplorerPanel
          selectedId={selectedId}
          onLocateObject={handleSelectAndLocate}
          observerLocation={observerLocation}
          onSetObserverLocation={handleSetObserverLocation}
          skyViewActive={skyViewActive}
          onToggleSkyView={handleToggleSkyView}
          onLocateInMySky={handleLocateInMySky}
          skyPreviewOffsetHours={skyPreviewOffsetHours}
          onChangeSkyPreviewOffset={setSkyPreviewOffsetHours}
        />

        <ObjectDossier
          object={selectedObject}
          onSelectObject={handleSelectAndLocate}
          onRelocate={handleRelocate}
          isCollapsed={dossierCollapsed}
          onToggleCollapse={handleToggleCollapse}
          observerLocation={observerLocation}
          skyPreviewOffsetHours={skyPreviewOffsetHours}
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
          skyViewActive={skyViewActive}
          onExitSkyView={handleExitSkyView}
        />
      </div>

      {introPhase !== 'done' && (
        <IntroSplash onFadeStart={handleIntroFadeStart} onComplete={handleIntroComplete} />
      )}
    </div>
  );
}

export default App;
