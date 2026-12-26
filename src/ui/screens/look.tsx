/** Controls for the theme, shared by the welcome screen, Today and Me. */
import { Moon, Sun } from 'lucide-react';
import type { Settings } from '@/engine';
import { useData } from '@/state/selectors';
import { actions } from '@/state/store';
import { isNative } from '@/native';
import { IconButton, Segmented } from '../kit/kit';
import { useShownTheme } from '../theme';

/** One tap to the other theme. "Match phone" is in Me. */
export function ThemeButton() {
  const shown = useShownTheme();
  const other = shown === 'dark' ? 'light' : 'dark';
  return <IconButton icon={shown === 'dark' ? Sun : Moon} lined label={`Switch to ${other} theme`} onClick={() => actions.updateSettings({ theme: other })} data-testid="theme-button" />;
}

export function ThemePicker() {
  return (
    <Segmented<Settings['theme']>
      label="Theme"
      value={useData().settings.theme}
      onChange={(theme) => actions.updateSettings({ theme })}
      options={[
        { value: 'light', label: 'Light' },
        { value: 'dark', label: 'Dark' },
        { value: 'system', label: isNative ? 'Match phone' : 'Match device' },
      ]}
    />
  );
}
