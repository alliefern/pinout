"use client";

import { useEffect, useRef, useState } from "react";
import { backend } from "@/lib/backend";
import { formatPin, STATUSES } from "@/lib/constants";
import { exportElementToPng } from "@/lib/exportPng";
import { PinoutError } from "@/lib/errors";
import { AVATAR_ACCEPT } from "@/lib/image";
import { CameraIcon } from "../Icons";
import { COUNTRIES, guessCountry, pickTimezone } from "@/lib/time";
import type { Profile } from "@/lib/types";
import { LaunchPassCard } from "../cards";
import { Avatar, Flag, FlipButton, Modal, useToast } from "../ui";

export function OnboardingModal({ me, onDone }: { me: Profile; onDone: (p: Profile) => void }) {
  const toast = useToast();
  const [handle, setHandle] = useState("");
  const [country, setCountry] = useState("");
  const [status, setStatus] = useState("building");
  const [avatar, setAvatar] = useState<string | null>(me.avatar_url);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => setCountry(guessCountry()), []);

  const valid = /^[A-Za-z0-9_.-]{2,24}$/.test(handle) && country;

  const [uploading, setUploading] = useState(false);
  const upload = async (f: File) => {
    setUploading(true);
    try {
      setAvatar(await backend.uploadAvatar(f));
    } catch (e) {
      toast(e instanceof PinoutError ? e.message : "Upload failed. Try a JPG or PNG.");
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!valid) return;
    setBusy(true);
    setErr(null);
    try {
      const p = await backend.updateMyProfile({
        handle,
        country,
        timezone: pickTimezone(country),
        status,
        avatar_url: avatar,
      });
      onDone(p);
    } catch (e) {
      setErr(e instanceof PinoutError ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open label="Set up your pin">
      <div className="p-6">
        <div className="mono text-[11px] tracking-wider text-ink-3">{formatPin(me.pin)}</div>
        <h2 className="mt-1 text-[20px]">Claim your pin.</h2>

        <div className="mt-5 space-y-4">
          <div>
            <label className="label" htmlFor="ob-handle">
              Public name
            </label>
            <input
              id="ob-handle"
              className="field"
              value={handle}
              onChange={(e) => setHandle(e.target.value.replace(/\s/g, ""))}
              placeholder="what the board calls you"
              maxLength={24}
              autoFocus
              autoComplete="off"
            />
          </div>

          <div>
            <label className="label" htmlFor="ob-country">
              Country
            </label>
            <div className="flex items-center gap-2">
              <select id="ob-country" className="field" value={country} onChange={(e) => setCountry(e.target.value)}>
                <option value="">Pick one</option>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
              <span className="w-[24px] flex-none">
                <Flag code={country} size={16} />
              </span>
            </div>
          </div>

          <div className="flex items-end gap-3">
            <button type="button" onClick={() => file.current?.click()} className="av-pick" aria-label="Add a photo" data-busy={uploading ? "true" : undefined}>
              <Avatar profile={{ handle: handle || "?", avatar_url: avatar, pin: me.pin }} size={40} />
              <span className="av-pick-overlay" aria-hidden="true">
                <CameraIcon size={14} />
              </span>
            </button>
            <input
              ref={file}
              type="file"
              accept={AVATAR_ACCEPT}
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) upload(f);
              }}
            />
            <div className="flex-1">
              <label className="label" htmlFor="ob-status">
                Status
              </label>
              <select id="ob-status" className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUSES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {err && <p className="mono mt-3 text-[11.5px]" style={{ color: "var(--danger)" }}>{err}</p>}

        <div className="mt-6 flex justify-end">
          <FlipButton label="Save" hoverLabel="Lock it in" onClick={save} disabled={!valid || busy} />
        </div>
      </div>
    </Modal>
  );
}

export function launchPassFilename(p: Profile) {
  return `goneshipping-pin-${String(p.pin).padStart(4, "0")}.png`;
}

export async function downloadLaunchPass(p: Profile) {
  await exportElementToPng(<LaunchPassCard profile={p} />, launchPassFilename(p), {
    width: 600,
    height: 750,
    pixelRatio: 2,
    theme: "paper",
  });
}

export function LaunchPassModal({ me, onClose }: { me: Profile; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Modal open onClose={onClose} width={400} label="Your launch pass">
      <div className="p-5">
        <div
          className="mx-auto overflow-hidden rounded-[12px]"
          style={{ width: 300, height: 375, boxShadow: "0 0 0 1px var(--line)" }}
          data-theme="paper"
        >
          <div style={{ transform: "scale(0.5)", transformOrigin: "top left" }}>
            <LaunchPassCard profile={me} />
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between">
          <button className="text-link text-[13px]" onClick={onClose}>
            Later
          </button>
          <FlipButton
            label="Share Card"
            hoverLabel="Export PNG"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await downloadLaunchPass(me);
              } catch {
                toast("Export failed. Try again.");
              } finally {
                setBusy(false);
              }
            }}
          />
        </div>
      </div>
    </Modal>
  );
}
