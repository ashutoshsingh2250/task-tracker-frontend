export function PreviewScreenHeader({ title, description }: { title: string; description: string }) {
  return <header><h2 className="font-display text-section font-semibold">{title}</h2><p className="mt-1 text-sm text-ink-muted">{description}</p></header>;
}
