import React from "react";
import { EXTENSION_TOUR_VIDEO_URL } from "../../lib/extensionTourStorage";

type Props = {
  videoAvailable: boolean;
  onSkip: () => void;
  onVideoError: () => void;
};

export const ExtensionHowItWorksPanel: React.FC<Props> = ({ videoAvailable, onSkip, onVideoError }) => {
  return (
    <aside className="extension-canvas-help" aria-label="How it works">
      <p className="extension-canvas-help__heading">How it works</p>
      {videoAvailable ? (
        <video
          className="extension-canvas-help__video"
          src={EXTENSION_TOUR_VIDEO_URL}
          muted
          controls
          playsInline
          preload="metadata"
          onError={onVideoError}
        />
      ) : (
        <p className="extension-canvas-help__placeholder">Video coming soon</p>
      )}
      <button type="button" className="extension-canvas-help__skip" onClick={onSkip}>
        Skip
      </button>
    </aside>
  );
};