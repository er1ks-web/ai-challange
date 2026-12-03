"use client";

/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from "react";

type Props = {
  action: (f: FormData) => void | Promise<void>;
  name: string;
  color: string;
  avatarUrl: string | null;
  colors: [string, string][];
  takenColor: string | null;
  done: boolean;
};

/** Resizes an image to a 256×256 centre-cropped JPEG data URL in the browser. */
async function toAvatar(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 256, 256);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function ProfileForm({ action, name, color, avatarUrl, colors, takenColor, done }: Props) {
  const [preview, setPreview] = useState<string | null>(avatarUrl);
  const [avatar, setAvatar] = useState("");
  const [pickedColor, setPickedColor] = useState(color);
  const [currentName, setCurrentName] = useState(done ? name : "");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const data = await toAvatar(file);
      setPreview(data);
      setAvatar(data);
    } catch {
      setError("That image couldn't be read. Try a JPG or PNG.");
    }
  };

  const initial = currentName.trim().charAt(0).toUpperCase() || "?";

  return (
    <form action={action} className="profile-form">
      <input type="hidden" name="avatar" value={avatar} />
      <input type="hidden" name="color" value={pickedColor} />

      <div className="avatar-edit">
        <button type="button" className="avatar-drop" onClick={() => fileRef.current?.click()} style={{ background: pickedColor }} aria-label="Upload avatar photo">
          {preview ? <img src={preview} alt="" /> : <span>{initial}</span>}
          <span className="avatar-edit-hint">Change</span>
        </button>
        <input ref={fileRef} type="file" accept="image/*" onChange={onFile} hidden />
        <div className="stack" style={{ gap: 6 }}>
          <button type="button" className="btn sm" onClick={() => fileRef.current?.click()}>Upload photo</button>
          {preview && (
            <button type="button" className="btn sm" onClick={() => { setPreview(null); setAvatar("remove"); }}>
              Remove
            </button>
          )}
        </div>
      </div>
      {error && <div className="flash error">{error}</div>}

      <div className="field">
        <label htmlFor="name">Your AI influencer's name</label>
        <input id="name" name="name" className="input" value={currentName} onChange={(e) => setCurrentName(e.target.value)} placeholder="e.g. Luna Vega" maxLength={40} required />
      </div>

      <div className="field">
        <label>Your colour</label>
        <div className="color-row" role="radiogroup" aria-label="Your colour">
          {colors.map(([hex, label]) => {
            const taken = hex === takenColor;
            return (
              <button
                key={hex}
                type="button"
                role="radio"
                aria-checked={pickedColor === hex}
                aria-label={taken ? `${label} (taken by the other player)` : label}
                title={taken ? `${label}: taken by the other player` : label}
                disabled={taken}
                className={`color-dot ${pickedColor === hex ? "on" : ""}`}
                style={{ background: hex }}
                onClick={() => setPickedColor(hex)}
              />
            );
          })}
        </div>
      </div>

      <div>
        <button className="btn primary">{done ? "Save profile" : "Save and continue"}</button>
      </div>
    </form>
  );
}
