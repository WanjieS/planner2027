import { saveSettings, useSettings } from '../data/store';
import { kes, kesShort } from '../lib/finance';

/** Every shilling on screen goes through here, so one tap really does hide all of them. */
export function useMoney() {
  const { hideMoney } = useSettings();
  return {
    hidden: hideMoney,
    fmt: (n: number) => (hideMoney ? 'KES ••••••' : kes(n)),
    short: (n: number) => (hideMoney ? '••••' : kesShort(n)),
    toggle: () => void saveSettings({ hideMoney: !hideMoney }),
  };
}
