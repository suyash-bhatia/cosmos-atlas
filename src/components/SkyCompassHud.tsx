import React, { useEffect, useState } from 'react';
import { Compass, Crosshair, Smartphone } from 'lucide-react';
import type { CelestialObject, ObserverLocation } from '../types/cosmos';
import {
  azimuthToCompass,
  computeLocalSkyReport,
  dateToJD,
  getShortestAngleDeltaDeg,
} from '../utils/astronomy';

export interface SkyAimState {
  azimuthDeg: number;
  altitudeDeg: number;
}

interface SkyCompassHudProps {
  observerLocation: ObserverLocation;
  selectedObject: CelestialObject;
  skyAim: SkyAimState;
  skyPreviewOffsetHours: number;
  sensorActive: boolean;
  onToggleSensor: (active: boolean) => void;
  onSensorOrientation: (aim: SkyAimState) => void;
  onCenterOnTarget: () => void;
}

interface DeviceOrientationWithWebkit extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

export const SkyCompassHud: React.FC<SkyCompassHudProps> = React.memo(
  ({
    observerLocation,
    selectedObject,
    skyAim,
    skyPreviewOffsetHours,
    sensorActive,
    onToggleSensor,
    onSensorOrientation,
    onCenterOnTarget,
  }) => {
    const [sensorError, setSensorError] = useState('');

    // Optional real-time mobile magnetometer + tilt gyroscope tracking (100% free browser API)
    useEffect(() => {
      if (!sensorActive) return;

      let gotValidReading = false;
      const timer = window.setTimeout(() => {
        if (!gotValidReading) {
          setSensorError('No compass sensor detected on this device — drag the sky view with your mouse.');
          onToggleSensor(false);
        }
      }, 1500);

      const onOrientation = (ev: Event) => {
        const e = ev as DeviceOrientationWithWebkit;
        let headingDeg: number | null = null;
        if (typeof e.webkitCompassHeading === 'number' && Number.isFinite(e.webkitCompassHeading)) {
          headingDeg = e.webkitCompassHeading;
        } else if (typeof e.alpha === 'number' && Number.isFinite(e.alpha)) {
          headingDeg = (360 - e.alpha) % 360;
        }
        if (headingDeg === null) return;

        gotValidReading = true;
        setSensorError('');
        const beta = typeof e.beta === 'number' && Number.isFinite(e.beta) ? e.beta : 90;
        // Portrait holding: beta ~90 deg points toward horizon (alt ~0 deg), tilting up raises altitude
        const clampedAlt = Math.max(-15, Math.min(88, beta - 90));
        onSensorOrientation({
          azimuthDeg: ((headingDeg % 360) + 360) % 360,
          altitudeDeg: clampedAlt,
        });
      };

      window.addEventListener('deviceorientationabsolute', onOrientation);
      window.addEventListener('deviceorientation', onOrientation);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener('deviceorientationabsolute', onOrientation);
        window.removeEventListener('deviceorientation', onOrientation);
      };
    }, [sensorActive, onSensorOrientation, onToggleSensor]);

    const handleSensorClick = async () => {
      if (sensorActive) {
        onToggleSensor(false);
        setSensorError('');
        return;
      }
      setSensorError('');
      try {
        const ctor = window.DeviceOrientationEvent as unknown as {
          requestPermission?: () => Promise<'granted' | 'denied'>;
        };
        if (ctor && typeof ctor.requestPermission === 'function') {
          const perm = await ctor.requestPermission();
          if (perm !== 'granted') {
            setSensorError('Compass sensor permission was declined.');
            return;
          }
        }
        onToggleSensor(true);
      } catch {
        setSensorError('Compass sensor unavailable in this browser.');
      }
    };

    const jd = dateToJD(new Date(Date.now() + skyPreviewOffsetHours * 3_600_000));
    const targetReport = selectedObject.skyCoords
      ? computeLocalSkyReport(
          selectedObject.skyCoords.raDeg,
          selectedObject.skyCoords.decDeg,
          observerLocation.latDeg,
          observerLocation.lonDeg,
          jd
        )
      : null;

    const currentCompass = azimuthToCompass(skyAim.azimuthDeg);
    const shortName = selectedObject.name.replace(/\s*\(.*?\)/, '');

    let guidanceText = `Aiming ${currentCompass} (${Math.round(skyAim.azimuthDeg)}°) • ${Math.round(skyAim.altitudeDeg)}°`;
    let isAligned = false;

    if (targetReport) {
      const dAz = getShortestAngleDeltaDeg(targetReport.azimuthDeg, skyAim.azimuthDeg);
      const dAlt = targetReport.altitudeDeg - skyAim.altitudeDeg;
      if (Math.abs(dAz) <= 7 && Math.abs(dAlt) <= 7) {
        isAligned = true;
        guidanceText = `Aligned on ${shortName} • ${targetReport.compass} (${Math.round(targetReport.azimuthDeg)}°)`;
      } else {
        const parts: string[] = [];
        if (Math.abs(dAz) > 7) {
          parts.push(dAz > 0 ? `Turn Right ${Math.round(dAz)}°` : `Turn Left ${Math.round(Math.abs(dAz))}°`);
        }
        if (Math.abs(dAlt) > 7) {
          parts.push(dAlt > 0 ? `Tilt Up ${Math.round(dAlt)}°` : `Tilt Down ${Math.round(Math.abs(dAlt))}°`);
        }
        guidanceText = parts.join(' • ');
      }
    }

    const bezelRotation = -skyAim.azimuthDeg;
    const targetMarkerRelDeg = targetReport ? targetReport.azimuthDeg - skyAim.azimuthDeg : null;

    return (
      <div className={`sky-compass-hud ${isAligned ? 'is-aligned' : ''}`}>
        <div className="sky-compass-dial-wrap">
          <svg className="sky-compass-svg" viewBox="0 0 112 112" aria-label="Live sky compass">
            <circle cx="56" cy="56" r="50" className="compass-outer-ring" />
            <circle cx="56" cy="56" r="34" className="compass-inner-ring" />

            {/* Rotating cardinal dial relative to current camera/phone heading */}
            <g transform={`rotate(${bezelRotation} 56 56)`}>
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <line
                  key={deg}
                  x1="56"
                  y1="8"
                  x2="56"
                  y2={deg % 90 === 0 ? '15' : '12'}
                  className={deg === 0 ? 'compass-tick-north' : 'compass-tick'}
                  transform={`rotate(${deg} 56 56)`}
                />
              ))}
              <text x="56" y="25" textAnchor="middle" className="compass-cardinal is-north">
                N
              </text>
              <text
                x="56"
                y="25"
                textAnchor="middle"
                className="compass-cardinal"
                transform="rotate(90 56 56)"
              >
                E
              </text>
              <text
                x="56"
                y="25"
                textAnchor="middle"
                className="compass-cardinal"
                transform="rotate(180 56 56)"
              >
                S
              </text>
              <text
                x="56"
                y="25"
                textAnchor="middle"
                className="compass-cardinal"
                transform="rotate(270 56 56)"
              >
                W
              </text>
            </g>

            {/* Selected target constellation marker along outer rim */}
            {targetMarkerRelDeg !== null && (
              <g transform={`rotate(${targetMarkerRelDeg} 56 56)`}>
                <line x1="56" y1="56" x2="56" y2="16" className="compass-target-ray" />
                <circle cx="56" cy="12" r="4.2" className="compass-target-dot" />
              </g>
            )}

            {/* Fixed top heading pointer (where you are currently looking) */}
            <polygon points="56,3 52.5,10 59.5,10" className="compass-heading-chevron" />
            <text x="56" y="54" textAnchor="middle" className="compass-readout-az">
              {Math.round(skyAim.azimuthDeg)}°
            </text>
            <text x="56" y="67" textAnchor="middle" className="compass-readout-card">
              {currentCompass} • {Math.round(skyAim.altitudeDeg)}°
            </text>
          </svg>
        </div>

        <div className="sky-compass-info">
          <div className="sky-compass-top-row">
            <span className="sky-compass-title">
              <Compass size={12} />
              Sky Compass • {observerLocation.label}
            </span>
            {isAligned && <span className="sky-aligned-pill">ALIGNED</span>}
          </div>

          <div className="sky-compass-guidance">{guidanceText}</div>

          {targetReport && (
            <div className="sky-compass-target-line">
              Target <strong>{shortName}</strong>: {targetReport.compass} (
              {Math.round(targetReport.azimuthDeg)}°) •{' '}
              {targetReport.altitudeDeg >= 0
                ? `${Math.round(targetReport.altitudeDeg)}° up`
                : `${Math.round(Math.abs(targetReport.altitudeDeg))}° below horizon`}
            </div>
          )}

          <div className="sky-compass-actions">
            <button type="button" onClick={onCenterOnTarget} className="sky-compass-btn">
              <Crosshair size={11} />
              <span>Center on Target</span>
            </button>
            <button
              type="button"
              onClick={handleSensorClick}
              className={`sky-compass-btn ${sensorActive ? 'is-active' : ''}`}
              title="Use your phone magnetometer & tilt sensors"
            >
              <Smartphone size={11} />
              <span>{sensorActive ? 'Phone Live' : 'Phone Compass'}</span>
            </button>
          </div>

          {sensorError && <div className="sky-compass-err">{sensorError}</div>}
        </div>
      </div>
    );
  }
);
