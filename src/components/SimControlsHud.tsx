import React, { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  Compass,
  Eye,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Ruler,
} from 'lucide-react';
import type { SimulationScaleMode } from '../types/cosmos';
import type { LayerToggles } from './SpaceViewport';

interface SimControlsHudProps {
  initialTimeMs: number;
  clockSpanRef: React.RefObject<HTMLSpanElement | null>;
  isPlaying: boolean;
  onTogglePlay: () => void;
  timeSpeedDaysPerSec: number;
  onChangeSpeed: (daysPerSec: number) => void;
  onResetToNow: () => void;
  scaleMode: SimulationScaleMode;
  onToggleScaleMode: () => void;
  layers: LayerToggles;
  onToggleLayer: (key: keyof LayerToggles) => void;
  skyViewActive?: boolean;
  onExitSkyView?: () => void;
}

const SPEED_PRESETS = [
  { label: 'Real-Time', daysPerSec: 1 / 86400 },
  { label: '1 hr/s', daysPerSec: 1 / 24 },
  { label: '1 day/s', daysPerSec: 1 },
  { label: '15 d/s', daysPerSec: 15 },
  { label: '1 yr/s', daysPerSec: 365.25 },
];

export const SimControlsHud: React.FC<SimControlsHudProps> = React.memo(({
  initialTimeMs,
  clockSpanRef,
  isPlaying,
  onTogglePlay,
  timeSpeedDaysPerSec,
  onChangeSpeed,
  onResetToNow,
  scaleMode,
  onToggleScaleMode,
  layers,
  onToggleLayer,
  skyViewActive,
  onExitSkyView,
}) => {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    const syncFullscreen = () => {
      const active = Boolean(
        document.fullscreenElement || (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement
      );
      setIsFullscreen(active);
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (doc.exitFullscreen) {
        void doc.exitFullscreen().catch(() => {});
      } else {
        doc.webkitExitFullscreen?.();
      }
    } else if (root.requestFullscreen) {
      void root.requestFullscreen().catch(() => {});
    } else {
      root.webkitRequestFullscreen?.();
    }
  }, []);

  const dateStr = new Date(initialTimeMs).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  return (
    <div className="bottom-hud-container">
      <div className="controls-dock">
        <div className="dock-group">
          <button
            type="button"
            onClick={onTogglePlay}
            className="dock-icon-btn"
            title={isPlaying ? 'Pause simulation' : 'Play simulation'}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </button>

          <div className="epoch-readout">
            <Clock size={12} />
            <span ref={clockSpanRef}>{dateStr}</span>
          </div>

          <button
            type="button"
            onClick={onResetToNow}
            className="dock-mini-btn"
            title="Sync ephemerides to current live UTC time"
          >
            <RotateCcw size={12} />
            <span>Now</span>
          </button>

          <div className="speed-pills">
            {SPEED_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChangeSpeed(preset.daysPerSec)}
                className={`speed-pill ${
                  Math.abs(timeSpeedDaysPerSec - preset.daysPerSec) < 1e-6 ? 'is-active' : ''
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="dock-divider" />

        <div className="dock-group">
          {skyViewActive && onExitSkyView && (
            <button
              type="button"
              onClick={onExitSkyView}
              className="scale-toggle-btn is-true-scale"
              title="Return to 3D deep space exploration view"
            >
              <Compass size={13} />
              <span>Exit Sky View</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleScaleMode}
            className={`scale-toggle-btn ${scaleMode === 'true_scale' ? 'is-true-scale' : ''}`}
            title="Switch between Observatory View and True Astronomical Scale"
          >
            <Ruler size={13} />
            <span>{scaleMode === 'observatory' ? 'Observatory Scale' : 'True 1:1 Scale'}</span>
          </button>

          <div className="layer-toggles">
            <span className="layer-label" title="Toggle visual overlays">
              <Layers size={13} />
            </span>
            {(
              [
                ['orbits', 'Orbits'],
                ['constellations', 'Constellations'],
                ['spacecraft', 'Craft'],
                ['labels', 'Labels'],
              ] as Array<[keyof LayerToggles, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onToggleLayer(key)}
                className={`layer-pill ${layers[key] ? 'is-on' : ''}`}
              >
                <Eye size={11} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className={`dock-mini-btn dock-icon-only-btn ${isFullscreen ? 'is-active' : ''}`}
            style={{
              padding: '5px 7px',
              justifyContent: 'center',
              ...(isFullscreen
                ? { background: '#ffffff', borderColor: '#ffffff', color: '#000000' }
                : {}),
            }}
            title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
        </div>
      </div>
    </div>
  );
});
