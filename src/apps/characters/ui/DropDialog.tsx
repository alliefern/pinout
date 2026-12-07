"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal, Switch, useToast } from "@/components/ui";
import { openChatRoom } from "@/lib/chatRoom";
import { toPinoutError } from "@/lib/errors";
import { studio, type Generation } from "../data";

/** Drop to Chat: one image, one room (#artwork), and whether the prompt goes with it. */
export function DropDialog({ generation, label, onClose }: { generation: Generation | null; label: string; onClose: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [share, setShare] = useState(true);
  const [busy, setBusy] = useState(false);
  const drop = async () => {
    if (!generation) return;
    setBusy(true);
    try {
      const { room, roomId } = await studio.dropToChat(generation.id, { sharePrompt: share });
      onClose();
      toast(`Dropped into #${room}.`);
      openChatRoom(roomId);
      router.push("/chat");
    } catch (e) {
      toast(toPinoutError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={Boolean(generation)} onClose={onClose} width={400} label="Drop to chat">
      <h2 className="text-[17px]">Drop into #artwork</h2>
      <p className="mt-1.5 text-[13px] text-ink-2">
        This makes the image public in chat, tagged <b>{label}</b>. It gets a fresh safety scan on the way out. Everything else in your studio stays private.
      </p>
      {generation?.url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={generation.url} alt="" className="mt-3 aspect-square w-28 rounded-md border object-cover" style={{ borderColor: "var(--line)" }} />
      )}
      <label className="mt-4 flex items-center gap-2.5 text-[13px]">
        <Switch checked={share} onChange={setShare} label="Share the prompt" />
        Share the prompt, so people can make their own
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="key-btn" data-variant="ghost" onClick={onClose}>
          Not yet
        </button>
        <button type="button" className="key-btn" disabled={busy} onClick={drop}>
          Drop it
        </button>
      </div>
    </Modal>
  );
}
