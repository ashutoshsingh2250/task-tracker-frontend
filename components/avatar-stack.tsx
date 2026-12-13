export type AvatarPerson = { id: string; name: string; initials: string };

export function AvatarStack({ people, label }: { people: AvatarPerson[]; label: string }) {
  return (
    <ul aria-label={label} className="flex -space-x-2">
      {people.map((person) => (
        <li
          key={person.id}
          aria-label={person.name}
          className="flex size-8 items-center justify-center rounded-full border-2 border-surface bg-paper text-xs font-semibold text-ink"
        >
          <span aria-hidden="true">{person.initials}</span>
        </li>
      ))}
    </ul>
  );
}
