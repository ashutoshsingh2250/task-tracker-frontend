import { actionIcons, iconSize, iconStrokeWidth } from './icons';

export function ActionIcon({ name, inline = false }: { name: keyof typeof actionIcons; inline?: boolean }) {
  const Icon = actionIcons[name];
  return <Icon aria-hidden size={inline ? iconSize.inline : iconSize.action} strokeWidth={iconStrokeWidth} className="shrink-0" />;
}
