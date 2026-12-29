import React, { useEffect, useRef, useState } from 'react';

interface IntroSplashProps {
  onFadeStart: () => void;
  onComplete: () => void;
}

export const IntroSplash: React.FC<IntroSplashProps> = ({ onFadeStart, onComplete }) => {
  const [fadingOut, setFadingOut] = useState(false);
  const onFadeStartRef = useRef(onFadeStart);
  const onCompleteRef = useRef(onComplete);
  onFadeStartRef.current = onFadeStart;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
      onFadeStartRef.current();
    }, 2300);

    const doneTimer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 3150);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  return (
    <div
      className={`intro-splash ${fadingOut ? 'is-fading-out' : ''}`}
      onClick={() => {
        if (fadingOut) return;
        setFadingOut(true);
        onFadeStartRef.current();
        window.setTimeout(() => onCompleteRef.current(), 700);
      }}
      role="presentation"
    >
      <div className="intro-splash-inner">
        <h1 className="intro-line-primary">Hi Cutie</h1>
        <p className="intro-line-secondary">Ready to explore space?</p>
      </div>
    </div>
  );
};
