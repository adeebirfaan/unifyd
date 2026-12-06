import { InsightDeck } from '@/components/home/InsightDeck';
import type { InsightDeckCard } from '@/components/home/InsightDeck';
import { useI18n } from '@/providers/LanguageProvider';

export type FinanceDeckCard = InsightDeckCard;

/**
 * Wallet's insight cards (overview, by category, needs attention) in the shared `InsightDeck`: stable direct
 * selection, and dots (owner request 2026-12-06) whose accessible names read "Finance card N of M".
 */
export function FinanceDeck({ cards, onIndexChange }: { cards: FinanceDeckCard[]; onIndexChange?: (index: number) => void }) {
  const { t } = useI18n();
  return <InsightDeck testID="finance-deck" cards={cards} indicator="dots" onIndexChange={onIndexChange}
    dotLabel={(card, position, total) => t('wallet.deckDot', { name: card.name, position: position + 1, total })} />;
}
