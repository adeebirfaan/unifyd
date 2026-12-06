// Validation and labels shared by the subscription entry form (`SubscriptionEntryForm`, Add and Edit) and the details sheet.
// The old separate Edit form was removed on 2026-12-06 when Add and Edit became one form.
import type { TranslationKey } from '@/constants/i18n';
import { isValidISODate, parseExpenseAmount } from '@/lib/expenseForm';
import type { ExpenseCategory } from '@/lib/expenseForm';
import { REMINDER_DAY_CHOICES } from '@/lib/subscriptions';
import type { BillingFrequency, SubscriptionInput } from '@/lib/subscriptions';

export type SubscriptionFieldErrors = Partial<Record<'name' | 'amount' | 'frequency' | 'date', string>>;
type FieldErrors = SubscriptionFieldErrors;
type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
export type SubscriptionDraft = {
  name: string; amountText: string; category: ExpenseCategory | null; frequency: BillingFrequency | null; nextDate: string;
  reminderDays: number; notificationsEnabled: boolean; isActive: boolean; notes: string;
};

/** The one validation used by Add and Edit. Returns the field errors, and the input to save only when there are none. */
export function validateSubscription(draft: SubscriptionDraft, t: Translate): { errors: FieldErrors; input: SubscriptionInput | null } {
  const amount = parseExpenseAmount(draft.amountText);
  const errors: FieldErrors = {
    name: draft.name.trim() ? undefined : t('subscription.nameRequired'),
    amount: !draft.amountText.trim() ? t('subscription.amountRequired') : amount === null ? t('subscription.amountInvalid') : undefined,
    frequency: draft.frequency ? undefined : t('subscription.frequencyRequired'),
    date: isValidISODate(draft.nextDate) ? undefined : t('subscription.nextDateRequired'),
  };
  if (Object.values(errors).some(Boolean) || amount === null || !draft.frequency) return { errors, input: null };
  return { errors, input: {
    name: draft.name.trim(), amount, category: draft.category, billing_frequency: draft.frequency, next_billing_date: draft.nextDate,
    reminder_days_before: draft.reminderDays, notifications_enabled: draft.notificationsEnabled, is_active: draft.isActive, notes: draft.notes.trim() || null,
  } };
}

export const NO_CATEGORY = 'none';

export function reminderDaysLabel(days: number, t: (key: TranslationKey, values?: Record<string, string | number>) => string) {
  return (REMINDER_DAY_CHOICES as readonly number[]).includes(days) ? t(`subscription.reminderDays.${days as (typeof REMINDER_DAY_CHOICES)[number]}`) : t('subscription.reminderDaysOther', { count: days });
}
