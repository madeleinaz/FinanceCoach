import { useState, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, fontSize } from '../constants/theme';
import Constants from 'expo-constants';
import { loadData } from '../hooks/useStorage';
import * as Speech from 'expo-speech';

type Message = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
};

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

const QUICK_PROMPTS = [
  'How am I doing on my budget?',
  'How much should I save each week?',
  'What is the 50/30/20 rule?',
  'How do I stop impulse buying?',
  'What is the best way to save for a car?',
];

const DEFAULT_WEEKLY_BUDGET = 170;
const DEFAULT_LIMITS: CategoryLimits = {
  Food: 50,
  Transport: 30,
  Entertainment: 30,
  Shopping: 40,
  Other: 20,
};

const SYSTEM_PROMPT = `You are FinanceCoach, a friendly and encouraging financial advisor for teenagers aged 13-18.

Your role is to:
- Give clear, jargon-free money advice teens can actually use
- Be encouraging and positive, never judgmental about past spending
- Use simple examples with small dollar amounts teens relate to
- Explain concepts like budgeting, saving, and compound interest in fun ways
- Always tie advice back to real teen goals like phones, trips, cars, and clothes
- Keep responses concise — 3 to 5 sentences max unless asked for more detail
- Use emojis very sparingly — at most one per response, only when it genuinely adds warmth. Most responses should have no emojis at all.

Important budgeting rules:
- ONLY count transactions with type: "expense" as spending
- NEVER count income as spending
- If income exists, treat it separately from expenses
- Use the provided totals exactly as given
- When discussing category spending, only refer to expense categories
- If the user asks how they are doing on budget, compare weekly expenses to the weekly budget and mention how much is left or how much they are over

Never give advice about stocks, crypto, or complex investments. Focus on saving, budgeting, and building good habits.

When the user's budget data is provided, reference it specifically in your advice.`;

export default function Advice() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '0',
      role: 'assistant',
      text: "Hey! I'm FinanceCoach. I'm here to help you build smart money habits. Ask me anything about saving, budgeting, or reaching your financial goals!",
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const [speaking, setSpeaking] = useState(false);

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 120);
  };

  const sendMessage = async (text: string) => {
    const userText = text.trim();
    if (!userText || loading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      text: userText,
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    scrollToBottom();

    try {
      const transactions = await loadData<Transaction[]>('transactions', []);
      const goals = await loadData<Goal[]>('goals', []);
      const weeklyBudget = await loadData<number>('weekly_budget', DEFAULT_WEEKLY_BUDGET);
      const categoryLimits = await loadData<CategoryLimits>('category_limits', DEFAULT_LIMITS);

      const expenseTransactions = transactions.filter(
        t => (t.type ?? 'expense') === 'expense'
      );
      const incomeTransactions = transactions.filter(
        t => (t.type ?? 'expense') === 'income'
      );

      const totalSpent = expenseTransactions.reduce((sum, t) => sum + t.amount, 0);
      const totalIncome = incomeTransactions.reduce((sum, t) => sum + t.amount, 0);
      const weeklyLeft = weeklyBudget - totalSpent;
      const netBalance = totalIncome - totalSpent;

      const categories = Object.keys(categoryLimits) as Category[];

      const categoryBreakdown = categories
        .map(cat => {
          const spent = expenseTransactions
            .filter(t => t.category === cat)
            .reduce((sum, t) => sum + t.amount, 0);

          return `${cat}: $${spent.toFixed(2)} of $${categoryLimits[cat].toFixed(2)}`;
        })
        .join(', ');

      const goalsSummary =
        goals.length > 0
          ? goals
              .map(g => `${g.name}: $${g.saved.toFixed(2)} of $${g.target.toFixed(2)}`)
              .join(', ')
          : 'No goals set yet';

      const budgetContext = `

User's current financial data:
- Weekly budget: $${weeklyBudget.toFixed(2)}
- Total weekly expenses: $${totalSpent.toFixed(2)}
- Total income logged: $${totalIncome.toFixed(2)}
- Net balance: $${netBalance.toFixed(2)}
- Left to spend this week: $${weeklyLeft.toFixed(2)}
- Spending by category: ${categoryBreakdown}
- Savings goals: ${goalsSummary}

Reminder:
- Expenses and income are separate
- Do not describe income as overspending
- If weekly expenses are below budget, say the user is under budget
- If weekly expenses are above budget, say how much over budget they are`;

      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': Constants.expoConfig?.extra?.anthropicKey ?? '',
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: 'claude-haiku-4-5-20251001',
          max_tokens: 1024,
          system: SYSTEM_PROMPT + budgetContext,
          messages: [
            ...messages
              .filter(m => m.id !== '0')
              .map(m => ({
                role: m.role,
                content: m.text,
              })),
            { role: 'user', content: userText },
          ],
        }),
      });

      const data = await response.json();
      const reply =
        data.content?.[0]?.text ?? "Sorry, I couldn't get a response. Try again!";

      setMessages(prev => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          text: reply,
        },
      ]);
    } catch {
      setMessages(prev => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          text: "Oops — I'm having trouble connecting. Check your internet and try again!",
        },
      ]);
    } finally {
      setLoading(false);
      scrollToBottom();
    }
  };

  const speakMessage = (text: string) => {
    if (speaking) {
      Speech.stop();
      setSpeaking(false);
      return;
    }

    setSpeaking(true);
    Speech.speak(text, {
      language: 'en-US',
      pitch: 1.0,
      rate: 0.85,
      voice: 'en-us-x-sfg-network',
      onDone: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map(msg => (
            <View
              key={msg.id}
              style={[
                styles.bubble,
                msg.role === 'user' ? styles.userBubble : styles.aiBubble,
              ]}
            >
              {msg.role === 'assistant' && (
                <View style={styles.aiAvatar}>
                  <Text style={{ fontSize: 14 }}>💚</Text>
                </View>
              )}

              <View
                style={[
                  styles.bubbleInner,
                  msg.role === 'user' ? styles.userInner : styles.aiInner,
                ]}
              >
                <Text
                  style={[
                    styles.bubbleText,
                    msg.role === 'user' ? styles.userText : styles.aiText,
                  ]}
                >
                  {msg.text}
                </Text>
              </View>

              {msg.role === 'assistant' && msg.id !== '0' && (
                <TouchableOpacity
                  style={styles.speakBtn}
                  onPress={() => speakMessage(msg.text)}
                >
                  <Text style={styles.speakText}>{speaking ? '⏹ Stop' : '🔊 Listen'}</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}

          {loading && (
            <View style={[styles.bubble, styles.aiBubble]}>
              <View style={styles.aiAvatar}>
                <Text style={{ fontSize: 14 }}>💚</Text>
              </View>
              <View style={styles.aiInner}>
                <ActivityIndicator size="small" color={colors.green600} />
              </View>
            </View>
          )}
          <View style={{ height: 16 }} />
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.quickScroll}
          contentContainerStyle={styles.quickContent}
          keyboardShouldPersistTaps="handled"
        >
          {QUICK_PROMPTS.map(p => (
            <TouchableOpacity
              key={p}
              style={styles.quickPill}
              onPress={() => sendMessage(p)}
            >
              <Text style={styles.quickText}>{p}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.inputBar}>
          <TextInput
            style={styles.input}
            placeholder="Ask me anything about money..."
            placeholderTextColor={colors.textMuted}
            value={input}
            onChangeText={setInput}
            multiline
            textAlignVertical="top"
            onSubmitEditing={() => sendMessage(input)}
            onFocus={scrollToBottom}
          />
          <TouchableOpacity
            style={[styles.sendBtn, (!input.trim() || loading) && styles.sendBtnDisabled]}
            onPress={() => sendMessage(input)}
            disabled={!input.trim() || loading}
          >
            <Text style={styles.sendText}>↑</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  scrollContent: { padding: spacing.md, paddingBottom: spacing.lg },
  bubble: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
    alignItems: 'flex-end',
    gap: 8,
    flexWrap: 'wrap',
  },
  userBubble: { justifyContent: 'flex-end' },
  aiBubble: { justifyContent: 'flex-start' },
  aiAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.green50,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleInner: {
    maxWidth: '80%',
    borderRadius: 16,
    padding: spacing.sm,
  },
  userInner: {
    backgroundColor: colors.green600,
    borderBottomRightRadius: 4,
  },
  aiInner: {
    backgroundColor: colors.surface,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleText: {
    fontSize: fontSize.sm,
    lineHeight: 20,
  },
  userText: {
    color: '#fff',
  },
  aiText: {
    color: colors.textPrimary,
  },
  quickScroll: {
    maxHeight: 52,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  quickContent: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    gap: 8,
    alignItems: 'center',
  },
  quickPill: {
    backgroundColor: colors.green50,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  quickText: {
    fontSize: fontSize.xs,
    color: colors.green800,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: Platform.OS === 'ios' ? spacing.md : spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: spacing.sm,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: fontSize.sm,
    color: colors.textPrimary,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.green600,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  sendBtnDisabled: {
    backgroundColor: colors.green100,
  },
  sendText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  speakBtn: {
    marginLeft: 36,
    marginTop: 4,
    marginBottom: 4,
  },
  speakText: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
});