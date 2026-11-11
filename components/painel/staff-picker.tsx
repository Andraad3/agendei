import Link from "next/link";

/** Seletor de profissional por link (?staff=<id>), usado em Horários e Bloqueios. */
export function StaffPicker({
  basePath,
  staff,
  selectedId,
}: {
  basePath: string;
  staff: { id: string; name: string; active: boolean }[];
  selectedId: string;
}) {
  return (
    <nav aria-label="Profissionais" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex gap-1 whitespace-nowrap border-b border-border">
        {staff.map((person) => {
          const active = person.id === selectedId;
          return (
            <li key={person.id}>
              <Link
                href={`${basePath}?staff=${person.id}`}
                aria-current={active ? "page" : undefined}
                className={`inline-block border-b-2 px-3 py-2 text-sm ${
                  active ? "border-primary bg-selected text-primary" : "border-transparent text-muted hover:bg-hover"
                }`}
              >
                {person.name}
                {person.active ? "" : " (inativo)"}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
