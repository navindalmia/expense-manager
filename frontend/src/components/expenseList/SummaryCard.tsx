/** Group totals above the list: a one-line balance, or a card that opens Settlement. */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { getExpenseCardStrings, type BalanceView } from '../../i18n/expenseCardStrings';
import { styles } from '../../screens/ExpenseListScreen.styles';

interface SummaryFiguresProps {
  currency: string;
  total: number;
  personal: number;
  balanceView: BalanceView;
  balanceText: string;
}

interface SummaryCardProps extends Omit<SummaryFiguresProps, 'balanceText'> {
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  onOpenSettlement: () => void;
}

function SummaryFigures({ currency, total, personal, balanceView, balanceText }: SummaryFiguresProps) {
  const cardStrings = getExpenseCardStrings();

  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
      <View style={{ flex: 1 }}>
        <Text style={styles.summaryLabel}>{cardStrings.total}</Text>
        <Text style={styles.summaryAmount}>
          {currency} {total.toFixed(2)}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.summaryLabel}>{cardStrings.myPersonal}</Text>
        <Text style={styles.summaryAmount}>
          {currency} {personal.toFixed(2)}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.summaryLabel}>{cardStrings.balance}</Text>
        <Text style={[styles.summaryAmount, { color: balanceView.color }]}>
          {balanceText}
        </Text>
      </View>
    </View>
  );
}

function CollapsedSummary({ balanceView, balanceText, setExpanded }: Pick<SummaryCardProps, 'balanceView' | 'setExpanded'> & { balanceText: string }) {
  const cardStrings = getExpenseCardStrings();

  return (
    <View style={styles.summaryCollapsed} testID="summary-card-collapsed">
      <TouchableOpacity
        style={styles.summaryCollapsedMain}
        onPress={() => setExpanded(true)}
        testID="summary-collapsed-row"
        accessibilityRole="button"
        accessibilityLabel={`${cardStrings.expandSummary}. ${cardStrings.balance}: ${balanceText}`}
      >
        <Text style={[styles.summaryLabel, { flexShrink: 0 }]}>{cardStrings.balance}</Text>
        <Text
          style={[styles.summaryCollapsedAmount, { color: balanceView.color, flexShrink: 1 }]}
          numberOfLines={1}
        >
          {balanceText}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.summaryToggle}
        onPress={() => setExpanded(true)}
        testID="summary-toggle"
        accessibilityRole="button"
        accessibilityLabel={cardStrings.expandSummary}
      >
        <Text style={styles.cardToggleIcon}>▾</Text>
      </TouchableOpacity>
    </View>
  );
}

function ExpandedSummary(props: SummaryFiguresProps & Pick<SummaryCardProps, 'setExpanded' | 'onOpenSettlement'>) {
  const { currency, total, personal, balanceText, setExpanded, onOpenSettlement } = props;
  const cardStrings = getExpenseCardStrings();

  return (
    <TouchableOpacity
      style={styles.summaryCard}
      testID="summary-card"
      accessible={true}
      accessibilityLabel={cardStrings.summaryA11y(
        `${currency} ${total.toFixed(2)}`,
        `${currency} ${personal.toFixed(2)}`,
        balanceText,
      )}
      accessibilityActions={[{ name: 'toggleSummary', label: cardStrings.collapseSummary }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'toggleSummary') setExpanded(false);
      }}
      onPress={onOpenSettlement}
      activeOpacity={0.7}
    >
      <SummaryFigures {...props} />

      <View style={styles.summaryFooter}>
        <Text style={styles.summaryLink}>
          {cardStrings.settlementLink}
        </Text>
        <TouchableOpacity
          style={styles.summaryToggle}
          onPress={(event) => {
            // Keep the chevron tap from also opening Settlement on web, where presses bubble.
            event?.stopPropagation?.();
            setExpanded(false);
          }}
          testID="summary-toggle"
          accessibilityRole="button"
          accessibilityLabel={cardStrings.collapseSummary}
        >
          <Text style={styles.cardToggleIcon}>▴</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

export default function SummaryCard({ expanded, ...props }: SummaryCardProps) {
  const { balanceView } = props;
  const balanceText = balanceView.label ? `${balanceView.label} ${balanceView.amount}` : balanceView.amount;

  return expanded ? (
    <ExpandedSummary {...props} balanceText={balanceText} />
  ) : (
    <CollapsedSummary balanceView={balanceView} balanceText={balanceText} setExpanded={props.setExpanded} />
  );
}
