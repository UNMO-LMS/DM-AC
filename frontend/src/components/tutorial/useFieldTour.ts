import { useEffect, useRef } from "react";
import { driver, type DriveStep, type PopoverDOM } from "driver.js";
import "driver.js/dist/driver.css";
import "./tutorial-theme.css";
import { useTutorial } from "../../contexts/TutorialContext";
import type { TutorialConfig } from "../../lib/tutorials/entityForm.tutorial";

function enhancePopover(popover: PopoverDOM, activeIndex: number, total: number) {
  const pct = total > 0 ? Math.round(((activeIndex + 1) / total) * 100) : 0;

  let barTrack = popover.wrapper.querySelector(".ampra-tour-progress-track") as HTMLDivElement | null;
  if (!barTrack) {
    barTrack = document.createElement("div");
    barTrack.className = "ampra-tour-progress-track";
    const barFill = document.createElement("div");
    barFill.className = "ampra-tour-progress-fill";
    barTrack.appendChild(barFill);
    popover.wrapper.insertBefore(barTrack, popover.wrapper.firstChild);
  }

  const barFill = barTrack.querySelector(".ampra-tour-progress-fill") as HTMLDivElement;
  if (barFill) barFill.style.width = `${pct}%`;

  if (popover.progress) {
    popover.progress.textContent = `Step ${activeIndex + 1} of ${total}`;
  }
}

export function useFieldTour(config: TutorialConfig) {
  const { mode, finish } = useTutorial();
  const startedRef = useRef(false);
  const driverRef = useRef<ReturnType<typeof driver> | null>(null);

  useEffect(() => {
    if (mode !== "fields") {
      startedRef.current = false;
      return;
    }

    if (startedRef.current) return;
    startedRef.current = true;
    document.body.classList.add("ampra-tour-active");

    const steps: DriveStep[] = config.steps.map((s) => ({
      element: s.target,
      popover: {
        title: s.title,
        description: s.content,
        side: "bottom",
        align: "start",
      },
    }));

    const total = steps.length;

    const d = driver({
      showProgress: true,
      progressText: " ",
      nextBtnText: "Continue",
      prevBtnText: "Back",
      doneBtnText: "Finish",
      popoverClass: "ampra-tour-popover",
      overlayColor: "#0f172a",
      overlayOpacity: 0.55,
      stagePadding: 14,
      stageRadius: 14,
      animate: false,
      smoothScroll: true,
      allowClose: true,
      steps,
      onPopoverRender: (popover, { state }) => {
        enhancePopover(popover, state.activeIndex ?? 0, total);
      },
      onDestroyed: () => {
        document.body.classList.remove("ampra-tour-active");
        startedRef.current = false;
        driverRef.current = null;
        finish();
      },
    });

    driverRef.current = d;

    const frame = requestAnimationFrame(() => d.drive());

    return () => {
      cancelAnimationFrame(frame);
      document.body.classList.remove("ampra-tour-active");
      d.destroy();
      startedRef.current = false;
      driverRef.current = null;
    };
  }, [mode, config, finish]);
}
