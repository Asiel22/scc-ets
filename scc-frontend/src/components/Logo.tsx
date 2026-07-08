import { ShieldCheck } from 'lucide-react';

interface LogoProps {
  className?: string;
}

/**
 * Brand mark for SCC. A shield conveys security/authority for field officers,
 * paired with the product wordmark.
 */
export function Logo({ className }: LogoProps) {
  return (
    <div className={`flex items-center gap-3 ${className ?? ''}`}>
      <span className="grid size-11 place-items-center rounded-xl bg-accent-soft ring-1 ring-inset ring-accent-ring">
        <ShieldCheck className="size-6 text-accent" strokeWidth={2} />
      </span>
      <div className="flex flex-col leading-none">
        <span className="text-lg font-semibold tracking-tight text-fg">SCC</span>
        <span className="text-xs font-medium tracking-wide text-fg-subtle uppercase">
          Sistema de Control
        </span>
      </div>
    </div>
  );
}
