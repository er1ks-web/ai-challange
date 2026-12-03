/* eslint-disable @next/next/no-img-element */
export default function Avatar({
  name,
  color,
  src,
  size = 40,
}: {
  name: string;
  color: string;
  src?: string | null;
  size?: number;
}) {
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, background: color, fontSize: size * 0.42 }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" /> : name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
