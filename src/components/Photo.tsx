export function Photo({ color, className }: { color: string | undefined; className?: string }) {
  return (
    <div
      className={className ? `photo ${className}` : "photo"}
      data-color={color}
      role="presentation"
    />
  );
}
