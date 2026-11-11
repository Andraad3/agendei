import Link from "next/link";
import { colorFor } from "@/components/ui/avatar";
import { colorsForOrderedKeys } from "@/components/ui/avatar";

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
  const staffColors = colorsForOrderedKeys(staff.map((person) => person.id));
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
                className={`inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm ${
                  active ? "border-primary bg-selected text-primary" : "border-transparent text-muted hover:bg-hover"
                }`}
              >
                <span className="size-2 rounded-full" style={{ backgroundColor: `var(--color-${staffColors.get(person.id) ?? colorFor(person.id)}-strong)` }} aria-hidden="true" />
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
