import { hideSplash } from './native';
import { Activity, CalendarRange, CircleUser, House, Utensils } from 'lucide-react';
import { useEffect, useLayoutEffect } from 'react';
import { hydrate, useApp } from '@/state/store';
import { Overlays, TabBar } from '@/ui/kit/kit';
import { navigate, useRoute } from '@/ui/router';
import { applyLook } from '@/ui/theme';
import { ExerciseDetail } from '@/ui/screens/ExerciseDetail';
import { Fuel } from '@/ui/screens/Fuel';
import { Library } from '@/ui/screens/Library';
import { Me } from '@/ui/screens/Me';
import { Onboarding } from '@/ui/screens/Onboarding';
import { Plan } from '@/ui/screens/Plan';
import { Progress } from '@/ui/screens/Progress';
import { Diet } from '@/ui/screens/Diet';
import { Photos } from '@/ui/screens/Photos';
import { PhoneHealth } from '@/ui/screens/PhoneHealth';
import { Reminders } from '@/ui/screens/Reminders';
import { Science } from '@/ui/screens/Science';
import { Today } from '@/ui/screens/Today';
import { Workout } from '@/ui/screens/Workout';

const TABS = [
  { id: 'today', label: 'Today', icon: House },
  { id: 'plan', label: 'Plan', icon: CalendarRange },
  { id: 'fuel', label: 'Food', icon: Utensils },
  { id: 'progress', label: 'Progress', icon: Activity },
  { id: 'me', label: 'Me', icon: CircleUser },
] as const;

export function App() {
  const ready = useApp((s) => s.ready);
  const onboarded = useApp((s) => s.data.onboarded && s.data.plan !== null);
  const reducedMotion = useApp((s) => s.data.settings.reducedMotion);
  const theme = useApp((s) => s.data.settings.theme);
  const textSize = useApp((s) => s.data.settings.textSize);
  const volatile = useApp((s) => s.volatile);
  const route = useRoute();

  useEffect(() => {
    void hydrate();
  }, []);
  // Before the launch screen goes, so the app never flashes in the wrong theme.
  useLayoutEffect(() => {
    if (ready) applyLook({ theme, textSize }, !volatile);
  }, [ready, theme, textSize, volatile]);
  useEffect(() => {
    if (ready) hideSplash();
  }, [ready]);
  useEffect(() => {
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
  }, [reducedMotion]);
  useEffect(() => {
    if (ready && onboarded && (route.name === '' || route.name === 'onboarding')) navigate('today', { replace: true });
  }, [ready, onboarded, route.name]);

  if (!ready) {
    return (
      <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center' }} aria-busy="true">
        <p className="t-display" style={{ fontSize: 'var(--fs-3xl)', letterSpacing: '0.04em' }}>
          Forma
        </p>
      </main>
    );
  }

  // The science page is readable before a plan exists; everything else needs one.
  if (route.name === 'science') return <Science />;
  if (!onboarded) return <><Onboarding /><Overlays /></>;

  let screen;
  switch (route.name) {
    case 'plan':
      screen = <Plan />;
      break;
    case 'fuel':
      screen = <Fuel />;
      break;
    case 'progress':
      screen = <Progress />;
      break;
    case 'me':
      screen = <Me />;
      break;
    case 'workout':
      screen = <Workout />;
      break;
    case 'diet':
      screen = <Diet />;
      break;
    case 'photos':
      screen = <Photos />;
      break;
    case 'health':
      screen = <PhoneHealth />;
      break;
    case 'reminders':
      screen = <Reminders />;
      break;
    case 'library':
      screen = <Library />;
      break;
    case 'exercise':
      screen = <ExerciseDetail id={route.args[0] ?? ''} />;
      break;
    case 'replan':
      screen = <Onboarding edit />;
      break;
    default:
      screen = <Today />;
  }
  const tab = TABS.find((t) => t.id === route.name)?.id ?? (route.name === '' ? 'today' : null);
  return (
    <>
      {screen}
      {tab && <TabBar tabs={TABS} active={tab} />}
      <Overlays />
    </>
  );
}
