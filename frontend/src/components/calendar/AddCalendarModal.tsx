import { useState } from "react";
import { Button, ColorPicker, ConfigProvider, Input, Modal, Select } from "antd";
import {
  Cake, CalendarDays, CalendarPlus, ChevronDown, Globe, Menu, PartyPopper, Pencil, Sparkles, Trash2, Upload, X,
  type LucideIcon,
} from "lucide-react";
import { showSuccessToast } from "../ui/CustomToast";
import {
  addCalendar, calendarNameTaken, GROUP_LABELS, removeCalendar, updateCalendar, useCustomCalendars,
  type CalendarGroup, type CustomCalendar,
} from "../../lib/customCalendars";
import { CHARMS } from "./calendarCharms";
import "./addCalendarModal.css";

type Section = "recommended" | "edit" | "blank" | "web" | "file" | "holidays" | "birthdays";

const NAV: { key: Section; label: string; icon: LucideIcon; divider?: boolean }[] = [
  { key: "recommended", label: "Recommended", icon: Sparkles },
  { key: "edit", label: "Edit my calendars", icon: Pencil, divider: true },
  { key: "blank", label: "Create blank calendar", icon: CalendarPlus },
  { key: "web", label: "Subscribe from web", icon: Globe },
  { key: "file", label: "Upload from file", icon: Upload, divider: true },
  { key: "holidays", label: "Holidays", icon: PartyPopper },
  { key: "birthdays", label: "Birthdays", icon: Cake },
];

const COLORS: [string, string][] = [
  ["Dark red", "#A52A2A"], ["Red", "#DC3545"], ["Orange", "#F97316"], ["Yellow", "#FACC15"], ["Brown", "#925D32"],
  ["Green", "#10B981"], ["Dark green", "#15803D"], ["Teal", "#0D9488"], ["Cyan", "#0891B2"], ["Blue", "#0284C7"],
  ["Dark blue", "#1D4ED8"], ["Purple", "#6D28D9"], ["Violet", "#A855F7"], ["Pink", "#DB2777"], ["Grey", "#64748B"],
];

const RECOMMENDED = [
  { name: "Deliveries", color: "#0D9488", charm: "Truck", text: "Shipment and delivery dates" },
  { name: "Production", color: "#F97316", charm: "Wrench", text: "Job and machine planning" },
  { name: "Team leave", color: "#6D28D9", charm: "Beach", text: "Who is away and when" },
  { name: "Meetings", color: "#0284C7", charm: "Conversation", text: "Customer and team meetings" },
];

const HOLIDAYS = ["Pakistan", "United Arab Emirates", "Saudi Arabia", "United Kingdom", "United States", "China"];

const EMPTY = { name: "", color: "#A52A2A", charm: "Briefcase", group: "my" as CalendarGroup };
const PENDING = "Is calendar ke events backend sync banne ke baad aayenge. Abhi sirf calendar list mein add hoga.";

export function AddCalendarModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const calendars = useCustomCalendars();
  const [confirm, confirmHolder] = Modal.useModal();
  const [section, setSection] = useState<Section>("blank");
  const [navOpen, setNavOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY);
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");

  const patch = (next: Partial<typeof EMPTY>) => { setDraft((d) => ({ ...d, ...next })); setError(""); };
  const go = (next: Section) => { setSection(next); setNavOpen(false); setError(""); };

  const reset = () => { setDraft(EMPTY); setUrl(""); setFile(null); setError(""); setSection("blank"); setNavOpen(false); };
  const close = () => { reset(); onClose(); };

  const dirty = JSON.stringify(draft) !== JSON.stringify(EMPTY) || url !== "" || file !== null;
  const requestClose = () => {
    if (!dirty) return close();
    confirm.confirm({
      title: "Discard unsaved changes?",
      content: "Calendar abhi save nahi hua.",
      okText: "Discard",
      cancelText: "Keep editing",
      centered: true,
      onOk: close,
    });
  };

  const create = (data: typeof EMPTY) => {
    addCalendar(data);
    showSuccessToast(`${data.name.trim()} calendar added`);
  };

  const submit = () => {
    const name = draft.name.trim();
    if (!name) return setError("Calendar name likhein.");
    if (calendarNameTaken(name)) return setError("Is naam ka calendar pehle se maujood hai.");
    if (section === "web" && !/^(https?|webcal):\/\/\S+\.\S+/i.test(url.trim())) return setError("Sahi link likhein, jaise https://example.com/calendar.ics");
    if (section === "file" && !file?.name.toLowerCase().endsWith(".ics")) return setError(".ics file select karein.");
    create(draft);
    close();
  };

  const nameInput = (
    <input
      className="acm-name"
      value={draft.name}
      maxLength={60}
      placeholder="Calendar name"
      aria-label="Calendar name"
      aria-invalid={Boolean(error)}
      onChange={(e) => patch({ name: e.target.value })}
      onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
    />
  );

  const addTo = (
    <>
      <h3>Add to</h3>
      <Select
        className="acm-select"
        aria-label="Add to"
        value={draft.group}
        onChange={(group: CalendarGroup) => patch({ group })}
        suffix={<ChevronDown size={16} />}
        options={(Object.keys(GROUP_LABELS) as CalendarGroup[]).map((g) => ({
          value: g,
          label: <span className="acm-option"><CalendarDays size={16} />{GROUP_LABELS[g]}</span>,
        }))}
      />
    </>
  );

  const renderRow = (c: CustomCalendar) => {
    const Icon = CHARMS[c.charm] ?? CalendarDays;
    return (
      <li key={c.id} className="acm-row">
        <ColorPicker value={c.color} disabledAlpha onChangeComplete={(v) => updateCalendar(c.id, { color: v.toHexString() })}>
          <button type="button" className="acm-row__color" aria-label={`Change color of ${c.name}`} style={{ background: c.color }} />
        </ColorPicker>
        <Icon size={20} color="#087F91" aria-hidden />
        <Input
          key={c.name}
          defaultValue={c.name}
          maxLength={60}
          aria-label={`Rename ${c.name}`}
          onBlur={(e) => {
            const name = e.target.value.trim();
            if (name && !calendarNameTaken(name, c.id)) updateCalendar(c.id, { name });
            else e.target.value = c.name;
          }}
          onPressEnter={(e) => e.currentTarget.blur()}
        />
        <Button
          type="text"
          danger
          aria-label={`Delete ${c.name}`}
          icon={<Trash2 size={17} />}
          onClick={() => confirm.confirm({ title: `Delete ${c.name}?`, okText: "Delete", centered: true, onOk: () => removeCalendar(c.id) })}
        />
      </li>
    );
  };

  const toggleCard = (name: string, color: string, charm: string, text: string) => {
    const added = calendarNameTaken(name);
    const Icon = CHARMS[charm] ?? CalendarDays;
    return (
      <div key={name} className="acm-card">
        <Icon size={22} color={color} aria-hidden />
        <div><strong>{name}</strong><span>{text}</span></div>
        <Button disabled={added} onClick={() => create({ name, color, charm, group: "other" })}>{added ? "Added" : "Add"}</Button>
      </div>
    );
  };

  const body: Record<Section, React.ReactNode> = {
    blank: (
      <>
        <p className="acm-info">This calendar will not be visible to others.</p>
        {nameInput}
        <h3>Color</h3>
        <div className="acm-colors" role="radiogroup" aria-label="Color">
          {COLORS.map(([label, hex]) => (
            <button
              key={hex}
              type="button"
              role="radio"
              aria-checked={draft.color === hex}
              aria-label={label}
              title={label}
              className="acm-swatch"
              style={{ "--swatch": hex } as React.CSSProperties}
              onClick={() => patch({ color: hex })}
            />
          ))}
          {!COLORS.some(([, hex]) => hex === draft.color) && (
            <span className="acm-swatch is-custom" title="Custom color" style={{ "--swatch": draft.color } as React.CSSProperties} />
          )}
          <ColorPicker value={draft.color} disabledAlpha onChangeComplete={(v) => patch({ color: v.toHexString().toUpperCase() })}>
            <button type="button" className="acm-link">Customize</button>
          </ColorPicker>
        </div>
        <h3>Charm</h3>
        <div className="acm-charms" role="radiogroup" aria-label="Charm">
          {Object.entries(CHARMS).map(([label, Icon]) => (
            <button key={label} type="button" role="radio" aria-checked={draft.charm === label} aria-label={label} title={label} onClick={() => patch({ charm: label })}>
              <Icon size={24} strokeWidth={1.7} aria-hidden />
            </button>
          ))}
        </div>
        {addTo}
      </>
    ),
    recommended: (
      <>
        <p className="acm-info">Ready-made calendars for your daily work.</p>
        <div className="acm-cards">{RECOMMENDED.map((r) => toggleCard(r.name, r.color, r.charm, r.text))}</div>
      </>
    ),
    edit: calendars.length ? (
      <>
        <p className="acm-info">Name, color badlein ya calendar delete karein. Changes foran save hote hain.</p>
        <ul className="acm-list">{calendars.map(renderRow)}</ul>
      </>
    ) : (
      <div className="acm-empty">
        <p>Aap ne abhi koi calendar nahi banaya.</p>
        <Button type="primary" onClick={() => go("blank")}>Create blank calendar</Button>
      </div>
    ),
    web: (
      <>
        <p className="acm-info">{PENDING}</p>
        <Input className="acm-url" value={url} placeholder="Calendar link (.ics)" aria-label="Calendar link" onChange={(e) => { setUrl(e.target.value); setError(""); }} />
        {nameInput}
        {addTo}
      </>
    ),
    file: (
      <>
        <p className="acm-info">{PENDING}</p>
        <label className="acm-drop">
          <Upload size={22} aria-hidden />
          <span>{file ? file.name : "Choose an .ics file"}</span>
          <input type="file" accept=".ics,text/calendar" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(""); }} />
        </label>
        {nameInput}
        {addTo}
      </>
    ),
    holidays: (
      <>
        <p className="acm-info">{PENDING}</p>
        <div className="acm-cards">{HOLIDAYS.map((c) => toggleCard(`${c} holidays`, "#15803D", "Beach", "Public holidays"))}</div>
      </>
    ),
    birthdays: (
      <>
        <p className="acm-info">{PENDING}</p>
        <div className="acm-cards">{toggleCard("Birthdays", "#DB2777", "Birthday cake", "Team birthdays")}</div>
      </>
    ),
  };

  const title = NAV.find((n) => n.key === section)!.label;
  const hasForm = section === "blank" || section === "web" || section === "file";

  return (
    <ConfigProvider theme={{ token: { colorPrimary: "#A80000", borderRadius: 6 } }}>
      {confirmHolder}
      <Modal
        open={open}
        onCancel={requestClose}
        footer={null}
        closable={false}
        centered
        destroyOnHidden
        width="min(93vw, 1545px)"
        rootClassName="acm-root"
        styles={{ container: { padding: 0, overflow: "hidden", borderRadius: 8, boxShadow: "0 8px 30px rgba(0,0,0,.16)" }, mask: { background: "rgba(0,0,0,.4)" } }}
      >
        {/* Calendar ke keyboard shortcuts (n, m, d, arrows) modal ke andar na chalein */}
        <div className="acm" role="group" aria-label="Add calendar" onKeyDown={(e) => { if (e.key !== "Escape" && e.key !== "Tab") e.stopPropagation(); }}>
          <nav className={`acm-nav ${navOpen ? "is-open" : ""}`}>
            <h2>Add calendar</h2>
            {NAV.map(({ key, label, icon: Icon, divider }) => (
              <div key={key} className={divider ? "has-divider" : undefined}>
                <button type="button" aria-current={section === key} onClick={() => go(key)}>
                  <Icon size={20} aria-hidden />{label}
                </button>
              </div>
            ))}
            <div className="acm-more">
              <p>Looking for additional calendars?</p>
              <button type="button" className="acm-link" onClick={() => go("recommended")}>Yes</button>
              <button type="button" className="acm-link" onClick={requestClose}>No</button>
            </div>
          </nav>

          <section className="acm-main">
            <header>
              <button type="button" className="acm-icon acm-menu" aria-label="Calendar menu" aria-expanded={navOpen} onClick={() => setNavOpen((o) => !o)}><Menu size={20} /></button>
              <h2>{title}</h2>
              <button type="button" className="acm-icon" aria-label="Close" onClick={requestClose}><X size={20} /></button>
            </header>
            <div key={section} className="acm-body">{body[section]}</div>
            <footer>
              <span role="alert">{error}</span>
              <Button onClick={requestClose}>{hasForm ? "Cancel" : "Close"}</Button>
              {hasForm && <Button type="primary" onClick={submit}>{section === "blank" ? "Create calendar" : "Add calendar"}</Button>}
            </footer>
          </section>
        </div>
      </Modal>
    </ConfigProvider>
  );
}
