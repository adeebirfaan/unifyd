import type { ReactNode } from 'react';

import { AppButton } from '@/components/AppButton';

/** The main action of a screen: the primary `AppButton` (filled brand blue, white text, pill). */
export function PrimaryButton({ children, onPress, loading = false, disabled = false }: {
  children: ReactNode;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  return <AppButton variant="primary" onPress={onPress} loading={loading} disabled={disabled}
    label={typeof children === 'string' ? children : undefined}>{typeof children === 'string' ? undefined : children}</AppButton>;
}
