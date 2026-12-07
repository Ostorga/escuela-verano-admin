import { AlertTriangle, Baby, BookOpen, CircleDollarSign, Shirt, Users } from "lucide-react";

type SummaryCardsProps = {
  studentCount: number;
  maleCount: number;
  femaleCount: number;
  paid: number;
  partial: number;
  none: number;
  sizes: { size: string; count: number }[];
  workshops: { workshop: string; count: number }[];
  ageGroups: { name: string; range: string; count: number }[];
};

const cardClass = "rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_4px_14px_rgba(102,64,44,0.10)]";

export default function SummaryCards({
  studentCount,
  maleCount,
  femaleCount,
  paid,
  partial,
  none,
  sizes,
  workshops,
  ageGroups
}: SummaryCardsProps) {
  return (
    <div className="mb-8 space-y-8">
      <section aria-labelledby="inscription-kpis-heading">
        <h2 id="inscription-kpis-heading" className="sr-only">Resumen de inscripciones</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className={cardClass}>
            <KpiHeading title="Total de inscritos" icon={<Users size={17} aria-hidden="true" />} />
            <p className="mt-4 text-3xl font-bold leading-none text-[var(--secondary)]">{studentCount}</p>
            <p className="mt-2 text-xs text-[var(--secondary)]">Inscripciones registradas</p>
          </div>

          <div className={cardClass}>
            <KpiHeading title="Pagado completo" icon={<CircleDollarSign size={17} aria-hidden="true" />} />
            <div className="mt-4 flex flex-wrap items-baseline gap-x-1.5 text-[var(--secondary)]">
              <span className="text-3xl font-bold leading-none">{paid}</span>
              <span className="text-xs">de {studentCount}</span>
              <span aria-hidden="true">·</span>
              <span className="text-sm font-bold text-[var(--success)]">{getPercentage(paid, studentCount)}%</span>
            </div>
            <div
              className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--page)]"
              role="progressbar"
              aria-label="Inscripciones con pago completo"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={getPercentage(paid, studentCount)}
              aria-valuetext={`${paid} de ${studentCount} inscripciones, ${getPercentage(paid, studentCount)} por ciento`}
            >
              <div className="h-full rounded-full bg-[var(--success)]" style={{ width: `${getPercentage(paid, studentCount)}%` }} />
            </div>
            <p className="mt-2 text-xs text-[var(--muted)]">Abono parcial: {partial}</p>
          </div>

          <div className={`${cardClass} border-[var(--warning-border)] bg-[var(--warning-soft)]`}>
            <KpiHeading title="Sin pago" icon={<AlertTriangle size={17} aria-hidden="true" />} tone="warning" />
            <p className="mt-4 text-3xl font-bold leading-none text-[var(--warning)]">{none}</p>
            <p className="mt-2 text-xs text-[var(--warning)]">Inscripciones sin abonos</p>
          </div>

          <div className={cardClass}>
            <KpiHeading title="Niños y niñas" icon={<Baby size={17} aria-hidden="true" />} />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div>
                <p className="text-xs text-[var(--secondary)]">Niños</p>
                <p className="mt-1 text-2xl font-bold leading-none text-[var(--secondary)]">{maleCount}</p>
              </div>
              <div>
                <p className="text-xs text-[var(--secondary)]">Niñas</p>
                <p className="mt-1 text-2xl font-bold leading-none text-[var(--secondary)]">{femaleCount}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="analysis-heading">
        <h2 id="analysis-heading" className="mb-3 text-base font-bold text-[var(--secondary)]">Análisis de inscripciones</h2>
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          <WorkshopSummaryCard workshops={workshops} total={studentCount} />
          <AgeSummaryCard ageGroups={ageGroups} total={studentCount} />
          <ShirtSummaryCard sizes={sizes} />
        </div>
      </section>
    </div>
  );
}

function KpiHeading({ title, icon, tone }: { title: string; icon: React.ReactNode; tone?: "warning" }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="text-sm font-bold leading-5 text-[var(--secondary)]">{title}</p>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone === "warning" ? "bg-[var(--surface)] text-[var(--warning)]" : "bg-[var(--page)] text-[var(--primary)]"}`}>
        {icon}
      </span>
    </div>
  );
}

function WorkshopSummaryCard({ workshops, total }: { workshops: { workshop: string; count: number }[]; total: number }) {
  const sortedWorkshops = [...workshops].sort((a, b) => b.count - a.count);

  return (
    <div className={cardClass}>
      <AnalysisHeading title="Inscripciones por taller" icon={<BookOpen size={16} aria-hidden="true" />} />
      <div className="mt-5 space-y-4">
        {sortedWorkshops.map(({ workshop, count }) => (
          <DistributionBar key={workshop} label={workshop} count={count} total={total} />
        ))}
      </div>
    </div>
  );
}

function AgeSummaryCard({ ageGroups, total }: { ageGroups: { name: string; range: string; count: number }[]; total: number }) {
  return (
    <div className={cardClass}>
      <AnalysisHeading title="Inscripciones por etapa de edad" icon={<Baby size={16} aria-hidden="true" />} />
      <div className="mt-5 space-y-4">
        {ageGroups.map(({ name, range, count }) => (
          <DistributionBar key={name} label={name} detail={range} count={count} total={total} />
        ))}
      </div>
    </div>
  );
}

function AnalysisHeading({ title, icon }: { title: string; icon: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h3 className="text-sm font-bold leading-5 text-[var(--secondary)]">{title}</h3>
      <span className="shrink-0 text-[var(--primary)]">{icon}</span>
    </div>
  );
}

function DistributionBar({ label, detail, count, total }: { label: string; detail?: string; count: number; total: number }) {
  const percentage = getPercentage(count, total);

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-[var(--secondary)]">{label}</p>
          {detail && <p className="text-xs text-[var(--secondary)]">{detail}</p>}
        </div>
        <p className="shrink-0 text-[var(--secondary)]">
          <span className="text-base font-bold leading-none">{count}</span>{" "}
          <span className="text-xs">({percentage}%)</span>
        </p>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-[var(--page)]"
        role="progressbar"
        aria-label={`${label}${detail ? `, ${detail}` : ""}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
        aria-valuetext={`${count} de ${total} inscripciones, ${percentage} por ciento`}
      >
        <div className="h-full rounded-full bg-[var(--success)]" style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}

function ShirtSummaryCard({ sizes }: { sizes: { size: string; count: number }[] }) {
  const numericSizes = sizes
    .filter(({ size }) => /^\d+$/.test(size) && Number(size) >= 2 && Number(size) <= 14)
    .sort((a, b) => Number(a.size) - Number(b.size));
  const clothingOrder = ["S", "M", "L"];
  const clothingSizes = clothingOrder.flatMap((size) => sizes.filter((entry) => entry.size.toUpperCase() === size));
  const categorizedSizes = new Set([...numericSizes, ...clothingSizes].map(({ size }) => size));
  const otherSizes = sizes.filter(({ size }) => !categorizedSizes.has(size));

  return (
    <div className={cardClass}>
      <AnalysisHeading title="Total de tallas" icon={<Shirt size={16} aria-hidden="true" />} />
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <SizeGroup title="Tallas numéricas 2-14" sizes={numericSizes} />
        <SizeGroup title="Tallas S/M/L" sizes={clothingSizes} />
        {otherSizes.length > 0 && <SizeGroup title="Otras tallas" sizes={otherSizes} />}
        {sizes.length === 0 && <p className="text-xs text-[var(--secondary)]">Sin tallas registradas</p>}
      </div>
    </div>
  );
}

function SizeGroup({ title, sizes }: { title: string; sizes: { size: string; count: number }[] }) {
  return (
    <div>
      <h4 className="mb-2 text-xs font-semibold text-[var(--secondary)]">{title}</h4>
      {sizes.length ? (
        <ul className="flex flex-col gap-1.5">
          {sizes.map(({ size, count }) => (
            <li key={size} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--page)] px-3 py-1.5 text-[var(--secondary)]">
              <span className="text-xs">{size}</span>
              <span className="text-base font-bold leading-none">{count}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[var(--secondary)]">Sin registros</p>
      )}
    </div>
  );
}

function getPercentage(value: number, total: number) {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}
