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
      <ul className="flex gap-2 whitespace-nowrap">
        {staff.map((person) => {
          const active = person.id === selectedId;
          return (
            <li key={person.id}>
              <Link
                href={`${basePath}?staff=${person.id}`}
                aria-current={active ? "page" : undefined}
                className={`inline-block rounded-full border px-3 py-1.5 text-sm ${
                  active ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white text-zinc-700"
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
