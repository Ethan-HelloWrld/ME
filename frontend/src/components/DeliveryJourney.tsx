import { NavSection } from '../types/logistics';

const STEPS: { section: NavSection; label: string; detail: string }[] = [
  { section: 'shipments', label: 'Shipments', detail: 'Register a parcel' },
  { section: 'warehouse', label: 'Warehouse', detail: 'Receive and sort' },
  { section: 'routes', label: 'Fleet & Routes', detail: 'Assign and dispatch' },
  { section: 'problems', label: 'Problems', detail: 'Review issues if needed' },
];

export function DeliveryJourney({ current, onNavigate }: {
  current: NavSection;
  onNavigate: (section: NavSection) => void;
}) {
  return (
    <nav aria-label="Delivery process" className="mb-6">
      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {STEPS.map(({ section, label, detail }, index) => (
          <li key={section}>
            <button type="button" onClick={() => onNavigate(section)} aria-current={current === section ? 'step' : undefined}
              className={`flex w-full h-full items-center gap-2.5 rounded-lg border p-3 text-left transition-colors ${current === section ? 'border-signal-500 bg-signal-100 text-ink-950' : 'border-line bg-white text-ink-700 hover:border-ink-700'}`}>
              <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${current === section ? 'bg-ink-900 text-white' : 'bg-canvas text-ink-700'}`}>{index + 1}</span>
              <span className="min-w-0"><span className="block text-xs font-semibold">{label}</span><span className="hidden md:block mt-0.5 text-[11px]">{detail}</span></span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
