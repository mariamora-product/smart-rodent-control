import { AppShell } from './app/AppShell';
import { AboutPage } from './features/about/AboutPage';
import { AnalyticsPage } from './features/analytics/AnalyticsPage';
import { FieldApp } from './features/field/FieldApp';
import { InterventionsPage } from './features/interventions/InterventionsPage';
import { OverviewPage } from './features/overview/OverviewPage';
import { StationsPage } from './features/stations/StationsPage';
import { DemoStart } from './features/start/DemoStart';
import { IS_FIELD_APP, Link, useRoute } from './lib/router';
import { EmptyState } from './ui/primitives';
import { Toaster } from './ui/toast';

export function App() {
  const { segments } = useRoute();
  const page = segments[0] ?? 'start';

  if (page === 'start' && !IS_FIELD_APP) return <DemoStart />;
  if (page === 'field' || IS_FIELD_APP) return (<><FieldApp /><Toaster placement="top" /></>);

  return (
    <>
      <AppShell>
        {page === 'overview' && <OverviewPage />}
        {page === 'stations' && <StationsPage />}
        {page === 'interventions' && <InterventionsPage />}
        {page === 'analytics' && <AnalyticsPage />}
        {page === 'about' && <AboutPage />}
        {!['overview', 'stations', 'interventions', 'analytics', 'about'].includes(page) && (
          <EmptyState illustration={`${import.meta.env.BASE_URL ?? './'}illustrations/empty-box.svg`.replace('//illustrations', '/illustrations')} title="Page not found" action={<Link to="/overview" className="font-medium text-brand-strong">Go to Overview</Link>} />
        )}
      </AppShell>
      <Toaster />
    </>
  );
}
