import { View, Text, ScrollView, StyleSheet, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, fontSize } from '../constants/theme';
import { useState, useEffect } from 'react';
import { loadData } from '../hooks/useStorage';
import { BarChart } from 'react-native-chart-kit';

const SCREEN_WIDTH = Dimensions.get('window').width;
const DEFAULT_WEEKLY_BUDGET = 170;

type Transaction = {
  id: string;
  name: string;
  amount: number;
  category: string;
  date: string;
  type?: 'expense' | 'income';
  incomeSource?: string;
};

type Goal = {
  id: string;
  name: string;
  target: number;
  saved: number;
};

type Category = 'Food' | 'Transport' | 'Entertainment' | 'Shopping' | 'Other';
type CategoryLimits = Record<Category, number>;

const CATEGORIES: Category[] = ['Food', 'Transport', 'Entertainment', 'Shopping', 'Other'];

const DEFAULT_LIMITS: CategoryLimits = {
  Food: 50,
  Transport: 30,
  Entertainment: 30,
  Shopping: 40,
  Other: 20,
};

const CATEGORY_COLORS: Record<string, string> = {
  Food: colors.green400,
  Transport: colors.green600,
  Entertainment: colors.green200,
  Shopping: colors.green100,
  Other: colors.textMuted,
};

export default function Dashboard() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [weeklyBudget, setWeeklyBudget] = useState<number>(DEFAULT_WEEKLY_BUDGET);
  const [categoryLimits, setCategoryLimits] = useState<CategoryLimits>(DEFAULT_LIMITS);

  useEffect(() => {
    loadData<Transaction[]>('transactions', []).then(setTransactions);
    loadData<Goal[]>('goals', []).then(setGoals);
    loadData<number>('weekly_budget', DEFAULT_WEEKLY_BUDGET).then(setWeeklyBudget);
    loadData<CategoryLimits>('category_limits', DEFAULT_LIMITS).then(setCategoryLimits);
  }, []);

  const expenseTransactions = transactions.filter(t => (t.type ?? 'expense') === 'expense');
  const incomeTransactions = transactions.filter(t => (t.type ?? 'expense') === 'income');

  const totalSpent = expenseTransactions.reduce((s, t) => s + t.amount, 0);
  const totalIncome = incomeTransactions.reduce((s, t) => s + t.amount, 0);
  const weeklyLeft = weeklyBudget - totalSpent;
  const percentSpent =
    weeklyBudget > 0 ? Math.min(Math.round((totalSpent / weeklyBudget) * 100), 100) : 0;

  const isWarning = percentSpent >= 70;
  const isDanger = percentSpent >= 90;
  const barColor = isDanger ? colors.danger : isWarning ? colors.warning : colors.green400;

  const categorySpend = CATEGORIES.map(cat =>
    expenseTransactions
      .filter(t => t.category === cat)
      .reduce((s, t) => s + t.amount, 0)
  );

  const chartData = {
    labels: ['Food', 'Trans', 'Entmt', 'Shop', 'Other'],
    datasets: [{ data: categorySpend.map(v => parseFloat(v.toFixed(2))) }],
  };

  const recentTransactions = [...transactions].slice(0, 5);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.greeting}>
          <Text style={styles.greetSub}>Good morning</Text>
          <Text style={styles.greetName}>Maddie</Text>
        </View>

        <View style={styles.snapshotCard}>
          <View style={styles.snapshotRow}>
            <View>
              <Text style={styles.snapLabel}>Weekly Budget</Text>
              <Text style={styles.snapAmount}>${weeklyBudget.toFixed(2)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.snapLabel}>Left to Spend</Text>
              <Text style={[styles.snapLeft, { color: weeklyLeft >= 0 ? barColor : colors.danger }]}>
                ${weeklyLeft.toFixed(2)}
              </Text>
            </View>
          </View>

          <View style={styles.snapshotMiniRow}>
            <Text style={styles.snapshotMiniText}>Income: +${totalIncome.toFixed(2)}</Text>
            <Text style={styles.snapshotMiniText}>Expenses: -${totalSpent.toFixed(2)}</Text>
          </View>

          <View style={styles.progressBg}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${percentSpent}%`,
                  backgroundColor: barColor,
                },
              ]}
            />
          </View>

          <Text style={styles.progressLabel}>
            {totalSpent <= weeklyBudget
              ? `${percentSpent}% spent this week`
              : `$${(totalSpent - weeklyBudget).toFixed(2)} over budget`}
          </Text>

          {isDanger && weeklyLeft >= 0 && (
            <View style={styles.alertRed}>
              <Text style={styles.alertRedText}>
                You are almost out of budget! Slow down on spending.
              </Text>
            </View>
          )}

          {isWarning && !isDanger && weeklyLeft >= 0 && (
            <View style={styles.alertYellow}>
              <Text style={styles.alertYellowText}>
                Heads up — you have used {percentSpent}% of your weekly budget.
              </Text>
            </View>
          )}

          {weeklyLeft < 0 && (
            <View style={styles.alertRed}>
              <Text style={styles.alertRedText}>
                You are over budget by ${Math.abs(weeklyLeft).toFixed(2)} this week.
              </Text>
            </View>
          )}
        </View>

        <Text style={styles.sectionTitle}>Spending by Category</Text>
        <View style={styles.chartCard}>
          <BarChart
            data={chartData}
            width={SCREEN_WIDTH - 64}
            height={180}
            yAxisLabel="$"
            yAxisSuffix=""
            chartConfig={{
              backgroundColor: colors.surface,
              backgroundGradientFrom: colors.surface,
              backgroundGradientTo: colors.surface,
              decimalPlaces: 0,
              color: () => colors.green600,
              labelColor: () => colors.textMuted,
              barPercentage: 0.6,
              propsForBackgroundLines: {
                stroke: colors.border,
                strokeWidth: 1,
              },
            }}
            style={{ borderRadius: 8 }}
            showValuesOnTopOfBars
            fromZero
          />
        </View>

        <View style={styles.categoriesCard}>
          {CATEGORIES.map((cat, i) => {
            const spent = categorySpend[i];
            const limit = categoryLimits[cat];
            const pct = limit > 0 ? Math.min(Math.round((spent / limit) * 100), 100) : 0;
            const over = spent > limit;

            return (
              <View key={cat} style={[styles.catRow, i < CATEGORIES.length - 1 && styles.catBorder]}>
                <View style={styles.catInfo}>
                  <Text style={styles.catName}>{cat}</Text>
                  <Text style={[styles.catAmounts, over && { color: colors.danger }]}>
                    ${spent.toFixed(2)} <Text style={styles.catLimit}>/ ${limit.toFixed(2)}</Text>
                  </Text>
                </View>

                <View style={styles.catBarBg}>
                  <View
                    style={[
                      styles.catBarFill,
                      {
                        width: `${pct}%`,
                        backgroundColor: over ? colors.danger : CATEGORY_COLORS[cat],
                      },
                    ]}
                  />
                </View>

                {over && <Text style={styles.overText}>Over by ${(spent - limit).toFixed(2)}</Text>}
              </View>
            );
          })}
        </View>

        {goals.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Goals Progress</Text>
            <View style={styles.categoriesCard}>
              {goals.map((g, i) => {
                const pct = Math.min(Math.round((g.saved / g.target) * 100), 100);

                return (
                  <View key={g.id} style={[styles.catRow, i < goals.length - 1 && styles.catBorder]}>
                    <View style={styles.catInfo}>
                      <Text style={styles.catName}>{g.name}</Text>
                      <Text style={styles.catAmounts}>
                        ${g.saved.toFixed(2)} <Text style={styles.catLimit}>/ ${g.target.toFixed(2)}</Text>
                      </Text>
                    </View>

                    <View style={styles.catBarBg}>
                      <View
                        style={[
                          styles.catBarFill,
                          { width: `${pct}%`, backgroundColor: colors.green400 },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </>
        )}

        <Text style={styles.sectionTitle}>Recent Transactions</Text>
        <View style={styles.txCard}>
          {recentTransactions.length === 0 && (
            <View style={styles.emptyRow}>
              <Text style={styles.emptyText}>No transactions yet — log one in Budget!</Text>
            </View>
          )}

          {recentTransactions.map((tx, i) => {
            const type = tx.type ?? 'expense';
            const isIncome = type === 'income';

            return (
              <View key={tx.id} style={[styles.txRow, i < recentTransactions.length - 1 && styles.txBorder]}>
                <View>
                  <Text style={styles.txName}>{tx.name}</Text>
                  <Text style={styles.txMeta}>
                    {isIncome
                      ? `${tx.incomeSource ?? 'Income'} · ${tx.date}`
                      : `${tx.category} · ${tx.date}`}
                  </Text>
                </View>

                <Text style={[styles.txAmount, isIncome && styles.txAmountIncome]}>
                  {isIncome ? '+' : '-'}${tx.amount.toFixed(2)}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1, paddingHorizontal: spacing.md },

  greeting: { paddingTop: spacing.lg, marginBottom: spacing.md },
  greetSub: { fontSize: fontSize.sm, color: colors.textMuted },
  greetName: { fontSize: fontSize.xxl, fontWeight: '700', color: colors.textPrimary },

  snapshotCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  snapshotRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md },
  snapLabel: { fontSize: fontSize.xs, color: colors.textMuted, marginBottom: 4 },
  snapAmount: { fontSize: fontSize.xl, fontWeight: '700', color: colors.textPrimary },
  snapLeft: { fontSize: fontSize.xl, fontWeight: '700' },

  snapshotMiniRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  snapshotMiniText: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    fontWeight: '600',
  },

  progressBg: {
    height: 10,
    backgroundColor: colors.green50,
    borderRadius: 99,
    overflow: 'hidden',
    marginBottom: 6,
  },
  progressFill: { height: '100%', borderRadius: 99 },
  progressLabel: { fontSize: fontSize.xs, color: colors.textMuted },

  alertRed: {
    marginTop: spacing.sm,
    backgroundColor: '#FFF0F0',
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 8,
    padding: spacing.sm,
  },
  alertRedText: { fontSize: fontSize.sm, color: colors.danger },

  alertYellow: {
    marginTop: spacing.sm,
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: colors.warning,
    borderRadius: 8,
    padding: spacing.sm,
  },
  alertYellowText: { fontSize: fontSize.sm, color: colors.warning },

  sectionTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },

  chartCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },

  categoriesCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },

  catRow: {
    paddingVertical: spacing.sm,
  },
  catBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  catInfo: {
    marginBottom: 8,
  },
  catName: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  catAmounts: {
    fontSize: fontSize.sm,
    color: colors.textPrimary,
    marginTop: 2,
  },
  catLimit: {
    color: colors.textMuted,
  },
  catBarBg: {
    height: 8,
    backgroundColor: colors.green50,
    borderRadius: 99,
    overflow: 'hidden',
  },
  catBarFill: {
    height: '100%',
    borderRadius: 99,
  },
  overText: {
    marginTop: 6,
    fontSize: fontSize.xs,
    color: colors.danger,
  },

  txCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyRow: {
    paddingVertical: spacing.sm,
  },
  emptyText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  txBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  txName: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  txMeta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
  },
  txAmount: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.danger,
  },
  txAmountIncome: {
    color: colors.green400,
  },
});