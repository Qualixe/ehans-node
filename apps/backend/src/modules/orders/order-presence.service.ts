import { Injectable } from '@nestjs/common';
import type { AdminUser, OrderViewer, OrdersBeingViewed } from '@ehans/shared';

/** A viewer drops off this long after their last heartbeat (the browser sends one every 10 s). */
export const PRESENCE_TTL_MS = 30_000;

interface Entry {
  viewer: OrderViewer;
  seen: number;
}

/**
 * Who has which order open, so two staff don't work on the same order unknowingly.
 * In memory: one API process (modular monolith); a restart just forgets it for ~10 s.
 */
@Injectable()
export class OrderPresenceService {
  private readonly open = new Map<string, Map<string, Entry>>();

  /** Records the heartbeat and returns the *other* staff who have this order open. */
  heartbeat(number: string, admin: AdminUser, now = Date.now()): OrderViewer[] {
    this.sweep(now);
    let viewers = this.open.get(number);
    if (!viewers) this.open.set(number, (viewers = new Map()));
    const current = viewers.get(admin.id);
    viewers.set(admin.id, {
      viewer: current?.viewer ?? {
        adminId: admin.id,
        name: admin.name,
        avatar: admin.avatar ?? null,
        since: new Date(now).toISOString(),
      },
      seen: now,
    });
    return [...viewers.values()].filter((e) => e.viewer.adminId !== admin.id).map((e) => e.viewer);
  }

  leave(number: string, adminId: string): void {
    const viewers = this.open.get(number);
    viewers?.delete(adminId);
    if (viewers?.size === 0) this.open.delete(number);
  }

  /** Every open order with its viewers, leaving out the asking admin. */
  all(exceptAdminId: string, now = Date.now()): OrdersBeingViewed {
    this.sweep(now);
    const out: OrdersBeingViewed = {};
    for (const [number, viewers] of this.open) {
      const others = [...viewers.values()]
        .filter((e) => e.viewer.adminId !== exceptAdminId)
        .map((e) => e.viewer);
      if (others.length) out[number] = others;
    }
    return out;
  }

  private sweep(now: number): void {
    for (const [number, viewers] of this.open) {
      for (const [id, e] of viewers) if (now - e.seen > PRESENCE_TTL_MS) viewers.delete(id);
      if (viewers.size === 0) this.open.delete(number);
    }
  }
}
