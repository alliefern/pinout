/**
 * Open a chat room from outside chat (an app dropping something into a room).
 * Chat stays mounted under the shell, so a URL param wouldn't reach it: this saves
 * the room where chat's boot reads it and tells a mounted chat to switch now.
 */
export const OPEN_ROOM_EVENT = "goneshipping:open-room";
export const ROOM_KEY = "goneshipping-room";

export function openChatRoom(roomId: string) {
  try {
    localStorage.setItem(ROOM_KEY, roomId);
  } catch {}
  window.dispatchEvent(new CustomEvent<{ roomId: string }>(OPEN_ROOM_EVENT, { detail: { roomId } }));
}
