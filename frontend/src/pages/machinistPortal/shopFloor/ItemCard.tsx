import { useState } from "react";
import type { KeyboardEvent } from "react";
import type { CardItem } from "./types";
import { StatusTab } from "./StatusTab";
import { badgeLabelFor } from "./data";
import { CheckIcon, UserPlusIcon } from "./icons";

// Asli image na mile to naam se local picture, warna company icon
const LOCAL_IMAGES: [RegExp, string][] = [
  [/hanwha|xd38|xp\s*26|citizen/i, "machines/Hanwha XD38.webp"],
  [/az-?400/i, "machines/AZ-400A EDM Machine (AZ400A).webp"],
  [/ga-?43|ona|ad\s*35/i, "machines/GA-43SAL EDM Machine.webp"],
  [/dnm\s*5700/i, "machines/Doosan DNM5700.webp"],
  [/puma|gt\s*3100/i, "machines/Puma GT 3100M.webp"],
  [/sr\s*20/i, "machines/Star SR20.webp"],
];

function showFallback(img: HTMLImageElement, name: string): boolean {
  const step = Number(img.dataset.fallback ?? 0);
  const local = LOCAL_IMAGES.find(([re]) => re.test(name))?.[1];
  if (step === 0 && local) {
    img.dataset.fallback = "1";
    img.src = encodeURI(`/app/images/${local}`);
  } else if (step < 2) {
    img.dataset.fallback = "2";
    img.src = "/app/images/ampracore-icon.png";
  } else {
    return false;
  }
  return true;
}

export function formatTime(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

interface Props {
  item: CardItem;
  tick: number;
  selected: boolean;
  onSelect: (id: string) => void;
}

export function ItemCard({ item, tick, selected, onSelect }: Props) {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  const handleKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(item.id);
    }
  };

  const footerText =
    item.footer.kind === "timer" ? formatTime(item.footer.baseSeconds + tick) : item.footer.text;

  const footerAccent = item.footer.kind === "text" && item.footer.accent;

  return (
    <>
    <StatusTab status={item.status} statusHint={item.statusHint} />
    <div
      className={`card card--${item.status}${selected ? " card--selected" : ""}`}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${item.name}, ${item.subtitle}, ${badgeLabelFor(item.status, item.statusHint)}`}
      onClick={() => onSelect(item.id)}
      onKeyDown={handleKey}
    >
      {selected && (
        <span className="card__check" aria-hidden="true">
          <CheckIcon width={14} height={14} />
        </span>
      )}

      <div
        className="art"
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          e.currentTarget.style.setProperty("--lx", `${e.clientX - box.left}px`);
          e.currentTarget.style.setProperty("--ly", `${e.clientY - box.top}px`);
        }}
      >
        {!imgFailed && !imgLoaded && <span className="shimmer art__shimmer" aria-hidden="true" />}
        {!imgFailed && (
          <img
            className={imgLoaded ? "is-loaded" : ""}
            ref={(el) => {
              if (el?.complete && el.naturalWidth > 0) setImgLoaded(true);
            }}
            onLoad={() => setImgLoaded(true)}
            src={item.image}
            alt={item.name}
            loading="lazy"
            draggable={false}
            onError={(e) => {
              // Asli image na mile to company icon dikhayein
              if (!showFallback(e.currentTarget, item.name)) setImgFailed(true);
            }}
          />
        )}
        {!imgFailed && (
          <img
            className="art__lens"
            src={item.image}
            alt=""
            aria-hidden="true"
            loading="lazy"
            draggable={false}
            onError={(e) => {
              if (!showFallback(e.currentTarget, item.name)) e.currentTarget.style.display = "none";
            }}
          />
        )}
      </div>

      <h3 className="card__name">{item.name}</h3>
      <p className="card__sub">{item.subtitle}</p>

      {item.jobText ? (
        <div className="card__job">
          <span className="card__jobtext">{item.jobText}</span>
          {item.percent !== undefined && <span className="card__pct">{item.percent}%</span>}
        </div>
      ) : null}

      {item.note ? <p className={`card__note card__note--${item.status}`}>{item.note}</p> : null}

      <div className="bar" aria-hidden="true">
        <span style={{ width: `${item.barPercent}%` }} />
      </div>

      <div className="card__foot">
        <span className="person">
          {item.person ? (
            <span className="avatar">{item.person.initials}</span>
          ) : (
            <span className="avatar avatar--empty">
              <UserPlusIcon width={14} height={14} />
            </span>
          )}

          <span className={item.person ? "person__name" : "person__name person__name--muted"}>
            {item.person ? item.person.name : item.personFallback}
          </span>
        </span>

        <span className={footerAccent ? "card__right card__right--accent" : "card__right"}>{footerText}</span>
      </div>
    </div>
    </>
  );
}
