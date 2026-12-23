import { Screen } from '../kit/kit';

/** Placeholder: replaced by the real screen. */
export function Onboarding({ edit }: { edit?: boolean }) {
  return <Screen title={edit ? 'Edit plan' : 'Welcome'}>{null}</Screen>;
}
