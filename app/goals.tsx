import { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  TouchableOpacity, TextInput, Modal, Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, fontSize } from '../constants/theme';
import { saveData, loadData } from '../hooks/useStorage';

type Goal = {
  id: string;
  name: string;
  icon: string;
  target: number;
  saved: number;
  color: string;
};

const GOAL_COLORS = [
  colors.green600, colors.green400, colors.green200,
  colors.warning, '#7C3AED', '#0EA5E9',
];

const GOAL_ICONS = ['🎯','📱','✈️','🚗','👟','🎮','📚','💰','🏠','🎵'];

const INITIAL_GOALS: Goal[] = [
  { id: '1', name: 'New Car',        icon: '🚗', target: 5000, saved: 1200, color: colors.green600 },
  { id: '2', name: 'Summer Trip',    icon: '✈️', target: 1200, saved: 275,  color: colors.green400 },
  { id: '3', name: 'Emergency Fund', icon: '💰', target: 500,  saved: 500,  color: colors.green200 },
];

export default function Goals() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [addVisible, setAddVisible]   = useState(false);
  const [selected, setSelected]       = useState<Goal | null>(null);
  const [depositAmt, setDepositAmt]   = useState('');
  const [newName, setNewName]         = useState('');
  const [newTarget, setNewTarget]     = useState('');
  const [newIcon, setNewIcon]         = useState('🎯');
  const [newColor, setNewColor]       = useState(GOAL_COLORS[0]);

   useEffect(() => {
    loadData<Goal[]>('goals', INITIAL_GOALS).then(data => {
      setGoals(data);
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (loaded) saveData('goals', goals);
  }, [goals, loaded]);

  const DEFAULT_BUDGET = 170;
  const totalSaved  = goals.reduce((s, g) => s + g.saved, 0);
  const totalTarget = goals.reduce((s, g) => s + g.target, 0);

  const openDeposit = (goal: Goal) => {
    setSelected(goal);
    setDepositAmt('');
    setModalVisible(true);
  };

  const handleDeposit = () => {
    const amt = parseFloat(depositAmt);
    if (!selected || isNaN(amt) || amt <= 0) {
      Alert.alert('Oops', 'Enter a valid amount.');
      return;
    }
    setGoals(prev => prev.map(g =>
      g.id === selected.id
        ? { ...g, saved: Math.min(g.saved + amt, g.target) }
        : g
    ));
    if (selected.saved + amt >= selected.target) {
      Alert.alert('🎉 Goal Reached!', `You hit your goal for "${selected.name}"! Amazing work!`);
    }
    setModalVisible(false);
  };

  const handleAddGoal = () => {
    const target = parseFloat(newTarget);
    if (!newName.trim() || isNaN(target) || target <= 0) {
      Alert.alert('Oops', 'Please fill in all fields.');
      return;
    }
    setGoals(prev => [...prev, {
      id: Date.now().toString(),
      name: newName.trim(),
      icon: newIcon,
      target,
      saved: 0,
      color: newColor,
    }]);
    setNewName(''); setNewTarget(''); setNewIcon('🎯'); setNewColor(GOAL_COLORS[0]);
    setAddVisible(false);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* overall progress */}
        <View style={styles.summaryCard}>
          <Text style={styles.snapLabel}>Total Saved Across All Goals</Text>
          <Text style={styles.snapAmount}>${totalSaved.toFixed(2)}</Text>
          <View style={styles.progressBg}>
            <View style={[styles.progressFill, {
              width: `${Math.round((totalSaved / totalTarget) * 100)}%`
            }]} />
          </View>
          <Text style={styles.progressLabel}>
            ${(totalTarget - totalSaved).toFixed(2)} left to reach all goals
          </Text>
        </View>

        {/* goals list */}
        <Text style={styles.sectionTitle}>Your Goals</Text>
        {goals.map(goal => {
          const pct       = Math.round((goal.saved / goal.target) * 100);
          const completed = goal.saved >= goal.target;
          const left      = goal.target - goal.saved;
          return (
            <View key={goal.id} style={styles.goalCard}>
              <View style={styles.goalHeader}>
                <View style={[styles.iconCircle, { backgroundColor: goal.color + '22' }]}>
                  <Text style={{ fontSize: 22 }}>{goal.icon}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.goalTitleRow}>
                    <Text style={styles.goalName}>{goal.name}</Text>
                    {completed && (
                      <View style={styles.completedBadge}>
                        <Text style={styles.completedText}>Complete!</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.goalAmounts}>
                    ${goal.saved.toFixed(2)}
                    <Text style={styles.goalTarget}> / ${goal.target.toFixed(2)}</Text>
                  </Text>
                </View>
                <Text style={styles.pctText}>{pct}%</Text>
              </View>

              <View style={styles.barBg}>
                <View style={[styles.barFill, {
                  width: `${pct}%`,
                  backgroundColor: completed ? colors.green400 : goal.color,
                }]} />
              </View>

              {!completed && (
                <View style={styles.goalFooter}>
                  <Text style={styles.leftText}>${left.toFixed(2)} to go</Text>
                  <TouchableOpacity
                    style={[styles.depositBtn, { backgroundColor: goal.color }]}
                    onPress={() => openDeposit(goal)}
                  >
                    <Text style={styles.depositText}>+ Add Savings</Text>
                  </TouchableOpacity>
                </View>
              )}

              {completed && (
                <View style={styles.goalFooter}>
                  <Text style={[styles.leftText, { color: colors.green600 }]}>
                    🎉 You reached this goal!
                  </Text>
                </View>
              )}
            </View>
          );
        })}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* add goal button */}
      <TouchableOpacity style={styles.fab} onPress={() => setAddVisible(true)}>
        <Text style={styles.fabText}>+ New Goal</Text>
      </TouchableOpacity>

      {/* deposit modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.overlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Add to "{selected?.name}"</Text>
            <Text style={styles.snapLabel}>
              ${selected?.saved.toFixed(2)} saved of ${selected?.target.toFixed(2)}
            </Text>
            <View style={styles.progressBg}>
              <View style={[styles.progressFill, {
                width: `${Math.round(((selected?.saved ?? 0) / (selected?.target ?? 1)) * 100)}%`,
                backgroundColor: selected?.color,
              }]} />
            </View>
            <Text style={styles.inputLabel}>Amount to add ($)</Text>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              value={depositAmt}
              onChangeText={setDepositAmt}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.addBtn, { backgroundColor: selected?.color }]} onPress={handleDeposit}>
                <Text style={styles.addText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* new goal modal */}
      <Modal visible={addVisible} animationType="slide" transparent>
        <View style={styles.overlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Create New Goal</Text>

            <Text style={styles.inputLabel}>Goal name</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. New Shoes, Road Trip..."
              placeholderTextColor={colors.textMuted}
              value={newName}
              onChangeText={setNewName}
            />

            <Text style={styles.inputLabel}>Target amount ($)</Text>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              value={newTarget}
              onChangeText={setNewTarget}
            />

            <Text style={styles.inputLabel}>Pick an icon</Text>
            <View style={styles.iconRow}>
              {GOAL_ICONS.map(ic => (
                <TouchableOpacity
                  key={ic}
                  style={[styles.iconBtn, newIcon === ic && styles.iconBtnActive]}
                  onPress={() => setNewIcon(ic)}
                >
                  <Text style={{ fontSize: 20 }}>{ic}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>Pick a color</Text>
            <View style={styles.colorRow}>
              {GOAL_COLORS.map(c => (
                <TouchableOpacity
                  key={c}
                  style={[styles.colorDot, { backgroundColor: c },
                    newColor === c && styles.colorDotActive]}
                  onPress={() => setNewColor(c)}
                />
              ))}
            </View>

            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setAddVisible(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.addBtn} onPress={handleAddGoal}>
                <Text style={styles.addText}>Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:            { flex: 1, backgroundColor: colors.background },
  scroll:          { flex: 1, paddingHorizontal: spacing.md },
  summaryCard:     { backgroundColor: colors.surface, borderRadius: 16, padding: spacing.md, marginTop: spacing.md, marginBottom: spacing.lg, borderWidth: 1, borderColor: colors.border },
  snapLabel:       { fontSize: fontSize.xs, color: colors.textMuted, marginBottom: 4 },
  snapAmount:      { fontSize: fontSize.xl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.sm },
  progressBg:      { height: 10, backgroundColor: colors.green50, borderRadius: 99, overflow: 'hidden', marginBottom: 6 },
  progressFill:    { height: '100%', borderRadius: 99, backgroundColor: colors.green400 },
  progressLabel:   { fontSize: fontSize.xs, color: colors.textMuted },
  sectionTitle:    { fontSize: fontSize.md, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.sm },
  goalCard:        { backgroundColor: colors.surface, borderRadius: 16, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border },
  goalHeader:      { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: spacing.sm },
  iconCircle:      { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  goalTitleRow:    { flexDirection: 'row', alignItems: 'center', gap: 8 },
  goalName:        { fontSize: fontSize.md, fontWeight: '700', color: colors.textPrimary },
  goalAmounts:     { fontSize: fontSize.sm, color: colors.textPrimary, marginTop: 2 },
  goalTarget:      { color: colors.textMuted },
  pctText:         { fontSize: fontSize.md, fontWeight: '700', color: colors.textSecondary },
  barBg:           { height: 10, backgroundColor: colors.green50, borderRadius: 99, overflow: 'hidden', marginBottom: spacing.sm },
  barFill:         { height: '100%', borderRadius: 99 },
  goalFooter:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  leftText:        { fontSize: fontSize.sm, color: colors.textMuted },
  depositBtn:      { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 99 },
  depositText:     { fontSize: fontSize.sm, color: '#fff', fontWeight: '600' },
  completedBadge:  { backgroundColor: colors.green50, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 2 },
  completedText:   { fontSize: fontSize.xs, color: colors.green600, fontWeight: '600' },
  fab:             { margin: spacing.md, backgroundColor: colors.green600, borderRadius: 14, padding: spacing.md, alignItems: 'center' },
  fabText:         { color: '#fff', fontSize: fontSize.md, fontWeight: '700' },
  overlay:         { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalBox:        { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: spacing.lg },
  modalTitle:      { fontSize: fontSize.lg, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md },
  inputLabel:      { fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: 6 },
  input:           { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: spacing.sm, fontSize: fontSize.md, color: colors.textPrimary, marginBottom: spacing.md },
  iconRow:         { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.md },
  iconBtn:         { padding: 6, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  iconBtnActive:   { borderColor: colors.green600, backgroundColor: colors.green50 },
  colorRow:        { flexDirection: 'row', gap: 12, marginBottom: spacing.lg },
  colorDot:        { width: 28, height: 28, borderRadius: 14 },
  colorDotActive:  { borderWidth: 3, borderColor: colors.textPrimary },
  modalBtns:       { flexDirection: 'row', gap: spacing.sm },
  cancelBtn:       { flex: 1, padding: spacing.md, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  cancelText:      { fontSize: fontSize.md, color: colors.textSecondary },
  addBtn:          { flex: 1, padding: spacing.md, borderRadius: 12, backgroundColor: colors.green600, alignItems: 'center' },
  addText:         { fontSize: fontSize.md, color: '#fff', fontWeight: '700' },
});