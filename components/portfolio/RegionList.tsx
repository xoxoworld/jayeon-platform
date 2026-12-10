import type { RegionGroup } from "@/lib/portfolio/regions";

/** Region buttons: the keyboard and screen-reader path alongside the (pointer-oriented) map pins. */
export function RegionList({
  groups,
  selected,
  onSelect,
}: {
  groups: RegionGroup[];
  selected: string | null;
  onSelect: (code: string) => void;
}) {
  return (
    <ul className="region-list">
      {groups.map(({ region, works, inProgress }) => (
        <li key={region.code}>
          <button
            type="button"
            className="region-list__btn"
            aria-pressed={selected === region.code}
            onClick={() => onSelect(region.code)}
          >
            <span className="region-list__name">{region.name}</span>{" "}
            <span className="region-list__count">{works.length}</span>
            {inProgress > 0 && (
              <>
                {" "}
                <span className="region-list__badge">진행중 {inProgress}</span>
              </>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
