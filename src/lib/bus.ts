import type { Idea, Profile } from "./types";

// Tiny typed event bus for realtime fan-out to components outside the chat tree.
type Events = { ideas: Idea; profile: Profile; fuse: void };
type Handler<K extends keyof Events> = (payload: Events[K]) => void;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const handlers: Partial<Record<keyof Events, Set<(p: any) => void>>> = {};

export const bus = {
  on<K extends keyof Events>(event: K, fn: Handler<K>) {
    (handlers[event] ??= new Set()).add(fn);
    return () => {
      handlers[event]?.delete(fn);
    };
  },
  emit<K extends keyof Events>(event: K, payload: Events[K]) {
    handlers[event]?.forEach((fn) => fn(payload));
  },
};
