class PresenceTracker {
  private onlineUsers = new Map<number, number>();

  public touch(userId: number) {
    if (!userId || isNaN(userId)) return;
    this.onlineUsers.set(userId, Date.now());
  }

  public disconnect(userId: number) {
    if (!userId || isNaN(userId)) return;
    this.onlineUsers.delete(userId);
  }

  public isOnline(userId: number, maxAgeMs = 35_000): boolean {
    const last = this.onlineUsers.get(userId);
    if (!last) return false;
    if (Date.now() - last > maxAgeMs) {
      this.onlineUsers.delete(userId);
      return false;
    }
    return true;
  }

  public getLastActive(userId: number): number | null {
    return this.onlineUsers.get(userId) ?? null;
  }
}

export const presenceTracker = new PresenceTracker();
