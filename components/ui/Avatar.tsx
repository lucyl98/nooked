export default function Avatar({
  name,
  color,
  size = 32,
  ring = false,
}: {
  name: string;
  color: string;
  size?: number;
  ring?: boolean;
}) {
  return (
    <div
      title={name}
      className="flex items-center justify-center rounded-full border-2 border-ink font-display font-bold text-white"
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        fontSize: size * 0.45,
        boxShadow: ring ? "0 0 0 2px #FBF7EE" : undefined,
      }}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </div>
  );
}
