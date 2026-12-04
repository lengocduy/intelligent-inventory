import { DashboardErrorBoundary } from '@/components/DashboardErrorBoundary';
import { DashboardShell } from '@/components/DashboardShell';

export default function HomePage() {
  return (
    <main className="mx-auto max-w-7xl px-space-md py-space-xl">
      <header className="mb-space-lg">
        <h1 className="font-heading text-2xl font-semibold text-text-primary">
          Intelligent Inventory Dashboard
        </h1>
        <p className="mt-space-xs text-sm text-text-secondary">
          Monitor dealership aging stock (&gt;90 days) and log corrective actions.
        </p>
      </header>
      <DashboardErrorBoundary>
        <DashboardShell />
      </DashboardErrorBoundary>
    </main>
  );
}
