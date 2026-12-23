import { useState } from "react";
import type { KeyboardEvent } from "react";
import type { CardItem } from "./types";
import { StatusBadge } from "./StatusBadge";
import { CheckIcon, UserPlusIcon } from "./icons";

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
    <div
      className={`card card--${item.status}${selected ? " card--selected" : ""}`}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${item.name}, ${item.subtitle}`}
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
              const img = e.currentTarget;
              if (!img.src.endsWith("/ampracore-icon.png")) img.src = "/app/images/ampracore-icon.png";
              else setImgFailed(true);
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
              e.currentTarget.style.display = "none";
            }}
          />
        )}
      </div>

      <h3 className="card__name">{item.name}</h3>
      <p className="card__sub">{item.subtitle}</p>

      <StatusBadge status={item.status} statusHint={item.statusHint} />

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
  );
}
