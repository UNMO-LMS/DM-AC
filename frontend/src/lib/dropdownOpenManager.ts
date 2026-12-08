type DropdownCloser = () => void;

let active: { id: string; close: DropdownCloser } | null = null;

export function claimDropdownOpen(id: string, close: DropdownCloser): void {
  if (active && active.id !== id) {
    active.close();
  }
  active = { id, close };
}

export function releaseDropdownOpen(id: string): void {
  if (active?.id === id) {
    active = null;
  }
}

export function closeAllDropdowns(): void {
  if (active) {
    const prev = active;
    active = null;
    prev.close();
  }
}