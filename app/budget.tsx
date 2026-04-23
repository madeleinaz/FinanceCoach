import { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, fontSize } from '../constants/theme';
import { saveData, loadData } from '../hooks/useStorage';

// Types
type Category = 'Food' | 'Transport' | 'Entertainment' | 'Shopping' | 'Other';
type IncomeSource = 'Salary' | 'Freelance' | 'Gift' | 'Refund' | 'Other Income';
type EntryType = 'expense' | 'income';
type Frequency = 'Daily' | 'Weekly' | 'Monthly' | 'Yearly';

type Transaction = {
  id: string;
  name: string;
  amount: number;
  category: Category;
  date: string;
  type: EntryType;
  incomeSource?: IncomeSource;
  recurringId?: string;
};

type RecurringExpense = {
  id: string;
  name: string;
  amount: number;
  category: Category;
  frequency: Frequency;
  nextDue: string;
};

type CategoryLimits = Record<Category, number>;

// Constants
const DEFAULT_WEEKLY_BUDGET = 170;

const CATEGORIES: Category[] = ['Food', 'Transport', 'Entertainment', 'Shopping', 'Other'];
const INCOME_SOURCES: IncomeSource[] = ['Salary', 'Freelance', 'Gift', 'Refund', 'Other Income'];
const FREQUENCIES: Frequency[] = ['Daily', 'Weekly', 'Monthly', 'Yearly'];

const DEFAULT_LIMITS: CategoryLimits = {
  Food: 50,
  Transport: 30,
  Entertainment: 30,
  Shopping: 40,
  Other: 20,
};

const CATEGORY_COLORS: Record<Category, string> = {
  Food: colors.green400,
  Transport: colors.green600,
  Entertainment: colors.green200,
  Shopping: colors.green100,
  Other: colors.textMuted,
};

const FREQ_LABELS: Record<Frequency, string> = {
  Daily: 'Every day',
  Weekly: 'Every week',
  Monthly: 'Every month',
  Yearly: 'Every year',
};

const FREQ_BADGE_BG: Record<Frequency, string> = {
  Daily: '#e0f2fe',
  Weekly: '#fef9c3',
  Monthly: '#f3e8ff',
  Yearly: '#fce7f3',
};

const FREQ_BADGE_FG: Record<Frequency, string> = {
  Daily: '#0369a1',
  Weekly: '#92400e',
  Monthly: '#7e22ce',
  Yearly: '#9d174d',
};

// Helpers
function todayISO(): string {
  return new Date().toISOString().split('T')[0];
}

function advanceDate(isoDate: string, freq: Frequency): string {
  const d = new Date(isoDate);

  switch (freq) {
    case 'Daily':
      d.setDate(d.getDate() + 1);
      break;
    case 'Weekly':
      d.setDate(d.getDate() + 7);
      break;
    case 'Monthly':
      d.setMonth(d.getMonth() + 1);
      break;
    case 'Yearly':
      d.setFullYear(d.getFullYear() + 1);
      break;
  }

  return d.toISOString().split('T')[0];
}

function formatDueDate(isoDate: string): string {
  const today = new Date(todayISO());
  const due = new Date(isoDate);
  const diff = Math.round((due.getTime() - today.getTime()) / 86_400_000);

  if (diff < 0) return 'Overdue';
  if (diff === 0) return 'Due today';
  if (diff === 1) return 'Due tomorrow';
  return `Due in ${diff} days`;
}

function sumCategoryLimits(limits: CategoryLimits): number {
  return CATEGORIES.reduce((sum, cat) => sum + (limits[cat] ?? 0), 0);
}

function scaleLimitsToBudget(limits: CategoryLimits, newBudget: number): CategoryLimits {
  const currentTotal = sumCategoryLimits(limits);

  if (currentTotal <= 0) {
    const evenBase = Math.floor((newBudget / CATEGORIES.length) * 100) / 100;
    const next: CategoryLimits = {
      Food: evenBase,
      Transport: evenBase,
      Entertainment: evenBase,
      Shopping: evenBase,
      Other: evenBase,
    };
    const used = sumCategoryLimits(next);
    next.Other = parseFloat((next.Other + (newBudget - used)).toFixed(2));
    return next;
  }

  const scaled: Partial<CategoryLimits> = {};
  let running = 0;

  CATEGORIES.forEach((cat, index) => {
    if (index === CATEGORIES.length - 1) return;

    const raw = (limits[cat] / currentTotal) * newBudget;
    const rounded = parseFloat(raw.toFixed(2));
    scaled[cat] = rounded;
    running += rounded;
  });

  const lastCat = CATEGORIES[CATEGORIES.length - 1];
  scaled[lastCat] = parseFloat((newBudget - running).toFixed(2));

  return scaled as CategoryLimits;
}

// Seed data
const INITIAL_TRANSACTIONS: Transaction[] = [
  {
    id: '0',
    name: 'Monthly Paycheck',
    amount: 2000,
    category: 'Other',
    incomeSource: 'Salary',
    date: 'This Month',
    type: 'income',
  },
  { id: '1', name: 'Chipotle', amount: 12.5, category: 'Food', date: 'Today', type: 'expense' },
  { id: '2', name: 'Gas', amount: 25.0, category: 'Transport', date: 'Today', type: 'expense' },
  { id: '3', name: 'Netflix', amount: 15.99, category: 'Entertainment', date: 'Yesterday', type: 'expense' },
  { id: '4', name: 'Amazon Purchase', amount: 12.0, category: 'Shopping', date: 'Mon', type: 'expense' },
];

const INITIAL_RECURRING: RecurringExpense[] = [
  {
    id: 'r1',
    name: 'Netflix',
    amount: 15.99,
    category: 'Entertainment',
    frequency: 'Monthly',
    nextDue: advanceDate(todayISO(), 'Monthly'),
  },
  {
    id: 'r2',
    name: 'Spotify',
    amount: 9.99,
    category: 'Entertainment',
    frequency: 'Monthly',
    nextDue: advanceDate(todayISO(), 'Monthly'),
  },
  {
    id: 'r3',
    name: 'Bus Pass',
    amount: 65.0,
    category: 'Transport',
    frequency: 'Monthly',
    nextDue: advanceDate(todayISO(), 'Monthly'),
  },
];

export default function Budget() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurring, setRecurring] = useState<RecurringExpense[]>([]);
  const [weeklyBudget, setWeeklyBudget] = useState<number>(DEFAULT_WEEKLY_BUDGET);
  const [categoryLimits, setCategoryLimits] = useState<CategoryLimits>(DEFAULT_LIMITS);
  const [loaded, setLoaded] = useState(false);

  // Expense modal
  const [expenseModalVisible, setExpenseModalVisible] = useState(false);
  const [expenseName, setExpenseName] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState<Category>('Food');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringFreq, setRecurringFreq] = useState<Frequency>('Monthly');

  // Income modal
  const [incomeModalVisible, setIncomeModalVisible] = useState(false);
  const [incomeName, setIncomeName] = useState('');
  const [incomeAmount, setIncomeAmount] = useState('');
  const [incomeSource, setIncomeSource] = useState<IncomeSource>('Salary');

  // Manage recurring modal
  const [manageVisible, setManageVisible] = useState(false);

  // Edit transaction modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingTransactionId, setEditingTransactionId] = useState<string | null>(null);
  const [editType, setEditType] = useState<EntryType>('expense');
  const [editName, setEditName] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editCategory, setEditCategory] = useState<Category>('Food');
  const [editIncomeSource, setEditIncomeSource] = useState<IncomeSource>('Salary');

  // Weekly budget modal
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(DEFAULT_WEEKLY_BUDGET));

  // Category limits modal
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [categoryInputs, setCategoryInputs] = useState<Record<Category, string>>({
    Food: String(DEFAULT_LIMITS.Food),
    Transport: String(DEFAULT_LIMITS.Transport),
    Entertainment: String(DEFAULT_LIMITS.Entertainment),
    Shopping: String(DEFAULT_LIMITS.Shopping),
    Other: String(DEFAULT_LIMITS.Other),
  });

  // FAB
  const [fabOpen, setFabOpen] = useState(false);

  useEffect(() => {
    Promise.all([
      loadData<Transaction[]>('transactions', INITIAL_TRANSACTIONS),
      loadData<RecurringExpense[]>('recurring_expenses', INITIAL_RECURRING),
      loadData<number>('weekly_budget', DEFAULT_WEEKLY_BUDGET),
      loadData<CategoryLimits>('category_limits', DEFAULT_LIMITS),
    ]).then(([txData, recData, savedWeeklyBudget, savedLimits]) => {
      const migratedTx = txData.map(t => ({
        ...t,
        type: t.type ?? ('expense' as EntryType),
      }));

      const today = todayISO();
      const newTx: Transaction[] = [];

      const updatedRec = recData.map(r => {
        let rule = { ...r };

        while (rule.nextDue <= today) {
          newTx.push({
            id: `${Date.now()}-${Math.random()}`,
            name: rule.name,
            amount: rule.amount,
            category: rule.category,
            date: rule.nextDue,
            type: 'expense',
            recurringId: rule.id,
          });

          rule = { ...rule, nextDue: advanceDate(rule.nextDue, rule.frequency) };
        }

        return rule;
      });

      const normalizedLimits =
        Math.abs(sumCategoryLimits(savedLimits) - savedWeeklyBudget) < 0.01
          ? savedLimits
          : scaleLimitsToBudget(savedLimits, savedWeeklyBudget);

      setTransactions([...newTx, ...migratedTx]);
      setRecurring(updatedRec);
      setWeeklyBudget(savedWeeklyBudget);
      setBudgetInput(String(savedWeeklyBudget));
      setCategoryLimits(normalizedLimits);
      setCategoryInputs({
        Food: String(normalizedLimits.Food),
        Transport: String(normalizedLimits.Transport),
        Entertainment: String(normalizedLimits.Entertainment),
        Shopping: String(normalizedLimits.Shopping),
        Other: String(normalizedLimits.Other),
      });
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (loaded) saveData('transactions', transactions);
  }, [transactions, loaded]);

  useEffect(() => {
    if (loaded) saveData('recurring_expenses', recurring);
  }, [recurring, loaded]);

  useEffect(() => {
    if (loaded) saveData('weekly_budget', weeklyBudget);
  }, [weeklyBudget, loaded]);

  useEffect(() => {
    if (loaded) saveData('category_limits', categoryLimits);
  }, [categoryLimits, loaded]);

  const totalIncome = transactions
    .filter(t => t.type === 'income')
    .reduce((s, t) => s + t.amount, 0);

  const totalExpense = transactions
    .filter(t => t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);

  const netBalance = totalIncome - totalExpense;
  const totalBudget = weeklyBudget;

  const spentByCategory = (cat: Category) =>
    transactions
      .filter(t => t.type === 'expense' && t.category === cat)
      .reduce((s, t) => s + t.amount, 0);

  const monthlyRecurringCost = recurring.reduce((s, r) => {
    switch (r.frequency) {
      case 'Daily':
        return s + r.amount * 30;
      case 'Weekly':
        return s + r.amount * 4.33;
      case 'Monthly':
        return s + r.amount;
      case 'Yearly':
        return s + r.amount / 12;
      default:
        return s;
    }
  }, 0);

  const sendNotification = (title: string, body: string) => Alert.alert(title, body);

  const resetExpenseForm = () => {
    setExpenseName('');
    setExpenseAmount('');
    setExpenseCategory('Food');
    setIsRecurring(false);
    setRecurringFreq('Monthly');
  };

  const resetIncomeForm = () => {
    setIncomeName('');
    setIncomeAmount('');
    setIncomeSource('Salary');
  };

  const resetEditForm = () => {
    setEditingTransactionId(null);
    setEditType('expense');
    setEditName('');
    setEditAmount('');
    setEditCategory('Food');
    setEditIncomeSource('Salary');
    setEditModalVisible(false);
  };

  const openBudgetModal = () => {
    setBudgetInput(String(weeklyBudget));
    setBudgetModalVisible(true);
  };

  const openCategoryModal = () => {
    setCategoryInputs({
      Food: String(categoryLimits.Food),
      Transport: String(categoryLimits.Transport),
      Entertainment: String(categoryLimits.Entertainment),
      Shopping: String(categoryLimits.Shopping),
      Other: String(categoryLimits.Other),
    });
    setCategoryModalVisible(true);
  };

  const handleSaveWeeklyBudget = () => {
    const nextBudget = parseFloat(budgetInput);

    if (isNaN(nextBudget) || nextBudget <= 0) {
      Alert.alert('Oops', 'Please enter a valid weekly budget amount.');
      return;
    }

    const nextLimits = scaleLimitsToBudget(categoryLimits, nextBudget);

    setWeeklyBudget(nextBudget);
    setCategoryLimits(nextLimits);
    setBudgetInput(String(nextBudget));
    setCategoryInputs({
      Food: String(nextLimits.Food),
      Transport: String(nextLimits.Transport),
      Entertainment: String(nextLimits.Entertainment),
      Shopping: String(nextLimits.Shopping),
      Other: String(nextLimits.Other),
    });
    setBudgetModalVisible(false);
  };

  const handleSaveCategoryLimits = () => {
    const parsed: Partial<CategoryLimits> = {};

    for (const cat of CATEGORIES) {
      const val = parseFloat(categoryInputs[cat]);

      if (isNaN(val) || val < 0) {
        Alert.alert('Oops', `Please enter a valid amount for ${cat}.`);
        return;
      }

      parsed[cat] = parseFloat(val.toFixed(2));
    }

    const nextLimits = parsed as CategoryLimits;
    const total = parseFloat(sumCategoryLimits(nextLimits).toFixed(2));
    const weekly = parseFloat(weeklyBudget.toFixed(2));

    if (Math.abs(total - weekly) > 0.01) {
      Alert.alert(
        'Category Total Must Match Budget',
        `Your category limits add up to $${total.toFixed(2)}, but your weekly budget is $${weekly.toFixed(2)}. Please make them match.`
      );
      return;
    }

    setCategoryLimits(nextLimits);
    setCategoryModalVisible(false);
  };

  const commitExpense = (
    name: string,
    amt: number,
    category: Category,
    recurringId?: string
  ) => {
    setTransactions(prev => [
      {
        id: Date.now().toString(),
        name,
        amount: amt,
        category,
        date: 'Today',
        type: 'expense',
        ...(recurringId ? { recurringId } : {}),
      },
      ...prev,
    ]);

    const newSpent = spentByCategory(category) + amt;
    const limit = categoryLimits[category];
    const pct = limit > 0 ? (newSpent / limit) * 100 : 0;

    if (newSpent > limit) {
      sendNotification(
        'Over Category Budget',
        `You've exceeded your ${category} budget by $${(newSpent - limit).toFixed(2)}.`
      );
    } else if (pct >= 70) {
      sendNotification('Heads Up!', `You've used ${Math.round(pct)}% of your ${category} budget.`);
    }

    if (totalExpense + amt > weeklyBudget) {
      const overBy = totalExpense + amt - weeklyBudget;
      sendNotification(
        'Weekly Budget Exceeded',
        `This pushes you $${overBy.toFixed(2)} over your weekly budget.`
      );
    }

    resetExpenseForm();
    setExpenseModalVisible(false);
  };

  const handleAddExpense = () => {
    const amt = parseFloat(expenseAmount);

    if (!expenseName.trim() || isNaN(amt) || amt <= 0) {
      Alert.alert('Oops', 'Please enter a valid name and amount.');
      return;
    }

    if (isRecurring) {
      const newRule: RecurringExpense = {
        id: Date.now().toString(),
        name: expenseName.trim(),
        amount: amt,
        category: expenseCategory,
        frequency: recurringFreq,
        nextDue: advanceDate(todayISO(), recurringFreq),
      };

      setRecurring(prev => [newRule, ...prev]);
      commitExpense(expenseName.trim(), amt, expenseCategory, newRule.id);
      return;
    }

    const spent = spentByCategory(expenseCategory);
    const limit = categoryLimits[expenseCategory];

    if (spent + amt > limit) {
      Alert.alert(
        '⚠️ Over Category Budget',
        `Adding $${amt.toFixed(2)} to ${expenseCategory} will exceed that category budget of $${limit.toFixed(2)} by $${(spent + amt - limit).toFixed(2)}.\n\nThis may also affect your weekly budget and savings goals.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Add Anyway',
            onPress: () => commitExpense(expenseName.trim(), amt, expenseCategory),
          },
        ]
      );
      return;
    }

    if (totalExpense + amt > weeklyBudget) {
      const overBy = totalExpense + amt - weeklyBudget;
      Alert.alert(
        '⚠️ Over Weekly Budget',
        `This expense would put you $${overBy.toFixed(2)} over your weekly budget of $${weeklyBudget.toFixed(2)}.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Add Anyway',
            onPress: () => commitExpense(expenseName.trim(), amt, expenseCategory),
          },
        ]
      );
      return;
    }

    commitExpense(expenseName.trim(), amt, expenseCategory);
  };

  const handleAddIncome = () => {
    const amt = parseFloat(incomeAmount);

    if (!incomeName.trim() || isNaN(amt) || amt <= 0) {
      Alert.alert('Oops', 'Please enter a valid description and amount.');
      return;
    }

    setTransactions(prev => [
      {
        id: Date.now().toString(),
        name: incomeName.trim(),
        amount: amt,
        category: 'Other',
        incomeSource,
        date: 'Today',
        type: 'income',
      },
      ...prev,
    ]);

    resetIncomeForm();
    setIncomeModalVisible(false);
  };

  const handleDeleteRecurring = (id: string) => {
    Alert.alert(
      'Remove Recurring Expense',
      'This will stop future auto-posting. Past transactions are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => setRecurring(prev => prev.filter(r => r.id !== id)),
        },
      ]
    );
  };

  const handleDeleteTransaction = (id: string) => {
    Alert.alert(
      'Delete Transaction',
      'Are you sure you want to delete this transaction?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => setTransactions(prev => prev.filter(tx => tx.id !== id)),
        },
      ]
    );
  };

  const handleEditTransaction = (tx: Transaction) => {
    setEditingTransactionId(tx.id);
    setEditType(tx.type);
    setEditName(tx.name);
    setEditAmount(String(tx.amount));
    setEditCategory(tx.category);
    setEditIncomeSource(tx.incomeSource ?? 'Salary');
    setEditModalVisible(true);
  };

  const handleSaveEdit = () => {
    if (!editingTransactionId) return;

    const amt = parseFloat(editAmount);

    if (!editName.trim() || isNaN(amt) || amt <= 0) {
      Alert.alert('Oops', 'Please enter a valid name and amount.');
      return;
    }

    setTransactions(prev =>
      prev.map(tx => {
        if (tx.id !== editingTransactionId) return tx;

        if (editType === 'income') {
          return {
            ...tx,
            name: editName.trim(),
            amount: amt,
            type: 'income',
            category: 'Other',
            incomeSource: editIncomeSource,
          };
        }

        return {
          ...tx,
          name: editName.trim(),
          amount: amt,
          type: 'expense',
          category: editCategory,
          incomeSource: undefined,
        };
      })
    );

    resetEditForm();
  };

  const budgetUsedPct =
    totalBudget > 0 ? Math.min(Math.round((totalExpense / totalBudget) * 100), 100) : 0;

  const categoryTotal = sumCategoryLimits(categoryLimits);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>Running Balance</Text>
          <Text
            style={[
              styles.balanceAmount,
              { color: netBalance >= 0 ? colors.green400 : colors.danger },
            ]}
          >
            {netBalance >= 0 ? '+' : ''}${netBalance.toFixed(2)}
          </Text>

          <View style={styles.balanceRow}>
            <View style={styles.balancePill}>
              <View style={[styles.pillDot, { backgroundColor: colors.green400 }]} />
              <Text style={styles.pillLabel}>Income</Text>
              <Text style={[styles.pillValue, { color: colors.green400 }]}>
                +${totalIncome.toFixed(2)}
              </Text>
            </View>

            <View style={[styles.balancePill, { marginLeft: spacing.sm }]}>
              <View style={[styles.pillDot, { backgroundColor: colors.danger }]} />
              <Text style={styles.pillLabel}>Expenses</Text>
              <Text style={[styles.pillValue, { color: colors.danger }]}>
                -${totalExpense.toFixed(2)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryHeader}>
            <Text style={styles.sectionTitle}>Weekly Budget</Text>
            <TouchableOpacity style={styles.editBudgetBtn} onPress={openBudgetModal}>
              <Text style={styles.editBudgetText}>Edit</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.summaryRow}>
            <View>
              <Text style={styles.snapLabel}>Total Spent</Text>
              <Text style={styles.snapAmount}>${totalExpense.toFixed(2)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.snapLabel}>Weekly Budget</Text>
              <Text style={styles.snapAmount}>${totalBudget.toFixed(2)}</Text>
            </View>
          </View>

          <View style={styles.progressBg}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${budgetUsedPct}%`,
                  backgroundColor:
                    totalExpense / totalBudget > 0.9
                      ? colors.danger
                      : totalExpense / totalBudget > 0.7
                        ? colors.warning
                        : colors.green400,
                },
              ]}
            />
          </View>

          <Text style={styles.progressNote}>
            {totalExpense <= totalBudget
              ? `$${(totalBudget - totalExpense).toFixed(2)} left this week`
              : `$${(totalExpense - totalBudget).toFixed(2)} over budget this week`}
          </Text>
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryHeader}>
            <Text style={styles.sectionTitle}>Category Budgets</Text>
            <TouchableOpacity style={styles.editBudgetBtn} onPress={openCategoryModal}>
              <Text style={styles.editBudgetText}>Edit</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.summaryRow}>
            <View>
              <Text style={styles.snapLabel}>Category Total</Text>
              <Text style={styles.snapAmount}>${categoryTotal.toFixed(2)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.snapLabel}>Must Match Budget</Text>
              <Text style={styles.snapAmount}>${weeklyBudget.toFixed(2)}</Text>
            </View>
          </View>

          <Text style={styles.progressNote}>
            Category limits are your spending plan. They always add up to the weekly budget.
          </Text>
        </View>

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Recurring Expenses</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text style={styles.recurringMonthly}>~${monthlyRecurringCost.toFixed(0)}/mo</Text>
            <TouchableOpacity onPress={() => setManageVisible(true)}>
              <Text style={styles.manageLink}>Manage</Text>
            </TouchableOpacity>
          </View>
        </View>

        {recurring.length === 0 ? (
          <View style={[styles.card, { padding: spacing.md }]}>
            <Text style={styles.emptyText}>
              No recurring expenses yet. Toggle "Recurring" when logging an expense.
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
            {recurring.map((r, i) => {
              const dueLabel = formatDueDate(r.nextDue);
              const overdue = r.nextDue <= todayISO();

              return (
                <View key={r.id} style={[styles.recRow, i < recurring.length - 1 && styles.recBorder]}>
                  <View style={[styles.catDot, { backgroundColor: CATEGORY_COLORS[r.category] }]} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.recNameRow}>
                      <Text style={styles.txName}>{r.name}</Text>
                      <View style={[styles.freqBadge, { backgroundColor: FREQ_BADGE_BG[r.frequency] }]}>
                        <Text style={[styles.freqBadgeText, { color: FREQ_BADGE_FG[r.frequency] }]}>
                          {r.frequency}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.txMeta, overdue && { color: colors.danger }]}>
                      {r.category} · {dueLabel}
                    </Text>
                  </View>
                  <Text style={styles.txAmt}>-${r.amount.toFixed(2)}</Text>
                </View>
              );
            })}
          </View>
        )}

        <Text style={styles.sectionTitle}>Category Limits</Text>
        <View style={styles.card}>
          {CATEGORIES.map((cat, i) => {
            const spent = spentByCategory(cat);
            const limit = categoryLimits[cat];
            const pct = limit > 0 ? Math.min(Math.round((spent / limit) * 100), 100) : 0;
            const over = spent > limit;

            return (
              <View key={cat} style={[styles.catRow, i < CATEGORIES.length - 1 && styles.catBorder]}>
                <View style={styles.catHeader}>
                  <View style={[styles.catDot, { backgroundColor: CATEGORY_COLORS[cat] }]} />
                  <Text style={styles.catName}>{cat}</Text>
                  <Text style={[styles.catAmt, over && { color: colors.danger }]}>
                    ${spent.toFixed(2)} / ${limit.toFixed(2)}
                  </Text>
                </View>

                <View style={styles.barBg}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${pct}%`,
                        backgroundColor: over ? colors.danger : CATEGORY_COLORS[cat],
                      },
                    ]}
                  />
                </View>

                {over && (
                  <Text style={styles.overText}>
                    Over by ${(spent - limit).toFixed(2)} — consider cutting back here
                  </Text>
                )}
              </View>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>All Transactions</Text>
        <View style={styles.card}>
          {transactions.map((tx, i) => (
            <View key={tx.id} style={[styles.txRow, i < transactions.length - 1 && styles.txBorder]}>
              <View
                style={[
                  styles.catDot,
                  {
                    backgroundColor:
                      tx.type === 'income' ? colors.green400 : CATEGORY_COLORS[tx.category],
                  },
                ]}
              />

              <View style={{ flex: 1, marginRight: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.txName}>{tx.name}</Text>
                  {tx.recurringId && (
                    <View style={styles.recTag}>
                      <Text style={styles.recTagText}>↻</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.txMeta}>
                  {tx.type === 'income'
                    ? `${tx.incomeSource ?? 'Income'} · ${tx.date}`
                    : `${tx.category} · ${tx.date}`}
                </Text>
              </View>

              <Text style={[styles.txAmt, tx.type === 'income' && styles.txAmtIncome]}>
                {tx.type === 'income' ? '+' : '-'}${tx.amount.toFixed(2)}
              </Text>

              <View style={styles.txActions}>
                <TouchableOpacity style={styles.editBtn} onPress={() => handleEditTransaction(tx)}>
                  <Text style={styles.editBtnText}>✎</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDeleteTransaction(tx.id)}>
                  <Text style={styles.deleteBtnText}>✕</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {fabOpen && (
        <View style={styles.fabMenu}>
          <TouchableOpacity
            style={[styles.fabMenuItem, { backgroundColor: colors.green400 }]}
            onPress={() => {
              setFabOpen(false);
              setIncomeModalVisible(true);
            }}
          >
            <Text style={styles.fabMenuText}>+ Log Income</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.fabMenuItem, { backgroundColor: colors.green600 }]}
            onPress={() => {
              setFabOpen(false);
              setExpenseModalVisible(true);
            }}
          >
            <Text style={styles.fabMenuText}>− Log Expense</Text>
          </TouchableOpacity>
        </View>
      )}

      <TouchableOpacity style={styles.fab} onPress={() => setFabOpen(o => !o)}>
        <Text style={styles.fabText}>{fabOpen ? '✕ Close' : '+ Add Entry'}</Text>
      </TouchableOpacity>

      {/* Expense Modal */}
      <Modal visible={expenseModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Log an Expense</Text>

            <Text style={styles.inputLabel}>What did you spend on?</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Lunch, Uber, Netflix..."
              placeholderTextColor={colors.textMuted}
              value={expenseName}
              onChangeText={setExpenseName}
            />

            <Text style={styles.inputLabel}>Amount ($)</Text>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              value={expenseAmount}
              onChangeText={setExpenseAmount}
            />

            <Text style={styles.inputLabel}>Category</Text>
            <View style={styles.catPills}>
              {CATEGORIES.map(cat => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.pill, expenseCategory === cat && styles.pillActive]}
                  onPress={() => setExpenseCategory(cat)}
                >
                  <Text style={[styles.pillText, expenseCategory === cat && styles.pillTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.recurringToggleRow}>
              <View>
                <Text style={styles.inputLabel}>Recurring Expense</Text>
                <Text style={styles.recurringToggleSub}>Auto-post on a schedule</Text>
              </View>
              <Switch
                value={isRecurring}
                onValueChange={setIsRecurring}
                trackColor={{ false: colors.border, true: colors.green400 }}
                thumbColor={isRecurring ? colors.green600 : '#fff'}
              />
            </View>

            {isRecurring && (
              <>
                <Text style={[styles.inputLabel, { marginTop: 4 }]}>Frequency</Text>
                <View style={styles.catPills}>
                  {FREQUENCIES.map(f => (
                    <TouchableOpacity
                      key={f}
                      style={[styles.pill, recurringFreq === f && styles.pillRecurringActive]}
                      onPress={() => setRecurringFreq(f)}
                    >
                      <Text style={[styles.pillText, recurringFreq === f && styles.pillTextActive]}>
                        {f}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.recurringInfoBox}>
                  <Text style={styles.recurringInfoText}>
                    📅 This will be automatically logged {FREQ_LABELS[recurringFreq].toLowerCase()} and tracked in the Recurring Expenses section.
                  </Text>
                </View>
              </>
            )}

            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  setExpenseModalVisible(false);
                  resetExpenseForm();
                }}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: colors.green600 }]}
                onPress={handleAddExpense}
              >
                <Text style={styles.addText}>{isRecurring ? 'Add Recurring' : 'Add Expense'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Income Modal */}
      <Modal visible={incomeModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Log Income</Text>

            <Text style={styles.inputLabel}>Description</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Paycheck, Freelance project..."
              placeholderTextColor={colors.textMuted}
              value={incomeName}
              onChangeText={setIncomeName}
            />

            <Text style={styles.inputLabel}>Amount ($)</Text>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              value={incomeAmount}
              onChangeText={setIncomeAmount}
            />

            <Text style={styles.inputLabel}>Source</Text>
            <View style={styles.catPills}>
              {INCOME_SOURCES.map(src => (
                <TouchableOpacity
                  key={src}
                  style={[styles.pill, incomeSource === src && styles.pillIncomeActive]}
                  onPress={() => setIncomeSource(src)}
                >
                  <Text style={[styles.pillText, incomeSource === src && styles.pillTextActive]}>
                    {src}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  setIncomeModalVisible(false);
                  resetIncomeForm();
                }}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: colors.green400 }]}
                onPress={handleAddIncome}
              >
                <Text style={styles.addText}>Add Income</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Transaction Modal */}
      <Modal visible={editModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Edit Transaction</Text>

            <Text style={styles.inputLabel}>Type</Text>
            <View style={styles.catPills}>
              <TouchableOpacity
                style={[styles.pill, editType === 'expense' && styles.pillActive]}
                onPress={() => setEditType('expense')}
              >
                <Text style={[styles.pillText, editType === 'expense' && styles.pillTextActive]}>
                  Expense
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.pill, editType === 'income' && styles.pillIncomeActive]}
                onPress={() => setEditType('income')}
              >
                <Text style={[styles.pillText, editType === 'income' && styles.pillTextActive]}>
                  Income
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Transaction name"
              placeholderTextColor={colors.textMuted}
              value={editName}
              onChangeText={setEditName}
            />

            <Text style={styles.inputLabel}>Amount ($)</Text>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              value={editAmount}
              onChangeText={setEditAmount}
            />

            {editType === 'expense' ? (
              <>
                <Text style={styles.inputLabel}>Category</Text>
                <View style={styles.catPills}>
                  {CATEGORIES.map(cat => (
                    <TouchableOpacity
                      key={cat}
                      style={[styles.pill, editCategory === cat && styles.pillActive]}
                      onPress={() => setEditCategory(cat)}
                    >
                      <Text style={[styles.pillText, editCategory === cat && styles.pillTextActive]}>
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : (
              <>
                <Text style={styles.inputLabel}>Source</Text>
                <View style={styles.catPills}>
                  {INCOME_SOURCES.map(src => (
                    <TouchableOpacity
                      key={src}
                      style={[styles.pill, editIncomeSource === src && styles.pillIncomeActive]}
                      onPress={() => setEditIncomeSource(src)}
                    >
                      <Text style={[styles.pillText, editIncomeSource === src && styles.pillTextActive]}>
                        {src}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={resetEditForm}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: colors.green600 }]}
                onPress={handleSaveEdit}
              >
                <Text style={styles.addText}>Save Changes</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Manage Recurring Modal */}
      <Modal visible={manageVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { maxHeight: '80%' }]}>
            <Text style={styles.modalTitle}>Manage Recurring</Text>

            <ScrollView showsVerticalScrollIndicator={false}>
              {recurring.length === 0 && (
                <Text style={styles.emptyText}>No recurring expenses set up yet.</Text>
              )}

              {recurring.map((r, i) => (
                <View key={r.id} style={[styles.manageRow, i < recurring.length - 1 && styles.recBorder]}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.recNameRow}>
                      <Text style={styles.txName}>{r.name}</Text>
                      <View style={[styles.freqBadge, { backgroundColor: FREQ_BADGE_BG[r.frequency] }]}>
                        <Text style={[styles.freqBadgeText, { color: FREQ_BADGE_FG[r.frequency] }]}>
                          {r.frequency}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.txMeta}>
                      {r.category} · ${r.amount.toFixed(2)} · Next: {r.nextDue}
                    </Text>
                  </View>

                  <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDeleteRecurring(r.id)}>
                    <Text style={styles.deleteBtnText}>✕</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={[styles.addBtn, { backgroundColor: colors.green600, marginTop: spacing.md }]}
              onPress={() => setManageVisible(false)}
            >
              <Text style={styles.addText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Weekly Budget Modal */}
      <Modal visible={budgetModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Edit Weekly Budget</Text>

            <Text style={styles.inputLabel}>Weekly budget amount</Text>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              value={budgetInput}
              onChangeText={setBudgetInput}
            />

            <Text style={styles.progressNote}>
              Saving a new weekly budget will automatically resize all category budgets to keep the same proportions.
            </Text>

            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setBudgetModalVisible(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: colors.green600 }]}
                onPress={handleSaveWeeklyBudget}
              >
                <Text style={styles.addText}>Save Budget</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Category Limits Modal */}
      <Modal visible={categoryModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Edit Category Budgets</Text>

            {CATEGORIES.map(cat => (
              <View key={cat}>
                <Text style={styles.inputLabel}>{cat}</Text>
                <TextInput
                  style={styles.input}
                  placeholder="0.00"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="decimal-pad"
                  value={categoryInputs[cat]}
                  onChangeText={value =>
                    setCategoryInputs(prev => ({
                      ...prev,
                      [cat]: value,
                    }))
                  }
                />
              </View>
            ))}

            <Text style={styles.progressNote}>
              Total must equal ${weeklyBudget.toFixed(2)} before you can save.
            </Text>

            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setCategoryModalVisible(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: colors.green600 }]}
                onPress={handleSaveCategoryLimits}
              >
                <Text style={styles.addText}>Save Categories</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1, paddingHorizontal: spacing.md },

  balanceCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  balanceLabel: { fontSize: fontSize.sm, color: colors.textMuted, marginBottom: 4 },
  balanceAmount: { fontSize: 36, fontWeight: '800', marginBottom: spacing.md },
  balanceRow: { flexDirection: 'row', width: '100%' },
  balancePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: 10,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillDot: { width: 8, height: 8, borderRadius: 99, marginRight: 6 },
  pillLabel: { flex: 1, fontSize: fontSize.xs, color: colors.textMuted },
  pillValue: { fontSize: fontSize.sm, fontWeight: '700' },

  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  summaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  editBudgetBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.green50,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: colors.border,
  },
  editBudgetText: {
    fontSize: fontSize.xs,
    color: colors.green600,
    fontWeight: '700',
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md },
  snapLabel: { fontSize: fontSize.xs, color: colors.textMuted, marginBottom: 4 },
  snapAmount: { fontSize: fontSize.xl, fontWeight: '700', color: colors.textPrimary },
  progressBg: {
    height: 10,
    backgroundColor: colors.green50,
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 99 },
  progressNote: { marginTop: 8, fontSize: fontSize.xs, color: colors.textMuted, lineHeight: 18 },

  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  recurringMonthly: { fontSize: fontSize.xs, color: colors.textMuted, fontWeight: '600' },
  manageLink: { fontSize: fontSize.sm, color: colors.green600, fontWeight: '700' },

  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },

  emptyText: { fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 20 },

  recRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: spacing.md,
  },
  recBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  recNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  freqBadge: { borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 },
  freqBadgeText: { fontSize: fontSize.xs, fontWeight: '700' },

  catRow: { paddingVertical: spacing.sm },
  catBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  catHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  catDot: { width: 10, height: 10, borderRadius: 99, marginRight: 8 },
  catName: { flex: 1, fontSize: fontSize.sm, fontWeight: '600', color: colors.textPrimary },
  catAmt: { fontSize: fontSize.sm, color: colors.textSecondary, fontWeight: '600' },
  barBg: {
    height: 8,
    backgroundColor: colors.green50,
    borderRadius: 99,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 99 },
  overText: { marginTop: 6, fontSize: fontSize.xs, color: colors.danger },

  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: spacing.md,
  },
  txBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  txName: { fontSize: fontSize.sm, color: colors.textPrimary, fontWeight: '700' },
  txMeta: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },
  txAmt: { fontSize: fontSize.sm, fontWeight: '700', color: colors.danger },
  txAmtIncome: { color: colors.green400 },
  txActions: { flexDirection: 'row', gap: 8, marginLeft: 8 },

  recTag: {
    backgroundColor: colors.green50,
    borderRadius: 99,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  recTagText: {
    fontSize: fontSize.xs,
    color: colors.green600,
    fontWeight: '700',
  },

  fabMenu: {
    position: 'absolute',
    right: spacing.md,
    bottom: 84,
    gap: 10,
  },
  fabMenuItem: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 99,
    elevation: 3,
  },
  fabMenuText: {
    color: '#fff',
    fontSize: fontSize.sm,
    fontWeight: '700',
  },
  fab: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    backgroundColor: colors.green600,
    borderRadius: 99,
    paddingHorizontal: 18,
    paddingVertical: 14,
    elevation: 4,
  },
  fabText: {
    color: '#fff',
    fontSize: fontSize.sm,
    fontWeight: '700',
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.32)',
    justifyContent: 'center',
    padding: spacing.md,
  },
  modalBox: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalTitle: {
    fontSize: fontSize.lg,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  inputLabel: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    fontSize: fontSize.sm,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },

  catPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: spacing.md,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillActive: {
    backgroundColor: colors.green600,
    borderColor: colors.green600,
  },
  pillIncomeActive: {
    backgroundColor: colors.green400,
    borderColor: colors.green400,
  },
  pillRecurringActive: {
    backgroundColor: '#7e22ce',
    borderColor: '#7e22ce',
  },
  pillText: { fontSize: fontSize.sm, color: colors.textSecondary },
  pillTextActive: { color: '#fff', fontWeight: '700' },

  recurringToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  recurringToggleSub: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
  },
  recurringInfoBox: {
    backgroundColor: '#f3e8ff',
    borderRadius: 10,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  recurringInfoText: {
    fontSize: fontSize.xs,
    color: '#7e22ce',
    lineHeight: 18,
  },

  manageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: 10,
  },

  editBtn: {
    width: 28,
    height: 28,
    borderRadius: 99,
    backgroundColor: '#dbeafe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBtnText: {
    fontSize: 12,
    color: '#1d4ed8',
    fontWeight: '700',
  },

  deleteBtn: {
    width: 28,
    height: 28,
    borderRadius: 99,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: {
    fontSize: 12,
    color: colors.danger,
    fontWeight: '700',
  },

  modalBtns: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  cancelBtn: {
    flex: 1,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  cancelText: { fontSize: fontSize.md, color: colors.textSecondary },
  addBtn: {
    flex: 1,
    padding: spacing.md,
    borderRadius: 12,
    alignItems: 'center',
  },
  addText: { fontSize: fontSize.md, color: '#fff', fontWeight: '700' },
});