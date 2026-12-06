import { router, useLocalSearchParams } from 'expo-router';

import { ExpenseForm } from '@/components/wallet/ExpenseForm';
import type { ExpenseInput } from '@/lib/expenseForm';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/LanguageProvider';

export default function AddExpenseScreen() {
  const { budgetPeriod } = useLocalSearchParams<{ budgetPeriod?: string }>();
  const { session } = useAuth();
  const { t } = useI18n();
  async function save(input: ExpenseInput): Promise<boolean> {
    if (!session) return false;
    try {
      const { error } = await supabase.from('expenses').insert({ user_id: session.user.id, ...input });
      return !error;
    } catch {
      return false;
    }
  }

  // Wallet is opened from the success overlay's continue, after the insert is confirmed.
  return <ExpenseForm heading={t('wallet.add')} suggestCategory onBack={() => router.back()} onSave={save}
    onDone={() => router.replace({ pathname: '/(tabs)/wallet', params: { saved: '1', budgetPeriod: budgetPeriod === 'weekly' ? 'weekly' : 'monthly' } })}
    submitKey="expense.save" savingKey="expense.saving" errorKey="expense.saveError" successKey="expense.savedTitle" />;
}
