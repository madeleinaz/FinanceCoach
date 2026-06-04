# FinanceCoach

A personal finance mobile app for teenagers built with React Native and Expo. FinanceCoach combines budget tracking, savings goal management, and an AI-powered financial advisor into one app — all persisted locally on device.

## Features

### Dashboard
- Weekly budget snapshot with a live progress bar (color-coded: green → yellow → red as you approach the limit)
- Income vs. expense breakdown displayed separately
- Spending by category shown as a bar chart
- Savings goals progress summary
- Recent transactions feed

### Budget Tracker
- Log expenses and income with category tagging and income source tracking
- Set and edit a weekly budget — category limits auto-scale proportionally when the budget changes
- Per-category spend limits with progress bars and over-budget alerts
- Recurring expense support: mark any expense as recurring (daily/weekly/monthly/yearly) and it auto-posts on schedule
- Full transaction list with edit and delete support
- In-app alerts when approaching (70%) or exceeding (90%) category or weekly budget limits

### Savings Goals
- Create goals with a name, target amount, icon, and color
- Log deposits toward any goal and track progress per goal and across all goals
- Completion celebration alert when a goal is reached

### AI Financial Advisor (FinanceCoach Chat)
- Conversational chat powered by Claude (claude-haiku) via the Anthropic API
- Advisor is prompted to give jargon-free, teen-friendly money advice
- User's live budget data (expenses, income, category breakdown, goals) is injected into each request so advice is personalized and context-aware
- Quick-prompt chips for common questions
- Text-to-speech playback on AI responses via `expo-speech`

## Tech Stack

| Layer | Tools |
|---|---|
| Framework | React Native, Expo (SDK 54), Expo Router |
| Language | TypeScript |
| AI | Anthropic Claude API (`claude-haiku-4-5`) |
| Storage | AsyncStorage (local, on-device) |
| Charts | react-native-chart-kit, react-native-svg |
| Speech | expo-speech |
| Navigation | expo-router (file-based) |

## Project Structure

```
app/
  _layout.tsx     # Tab navigation layout
  index.tsx       # Dashboard screen
  budget.tsx      # Budget tracker screen
  goals.tsx       # Savings goals screen
  advice.tsx      # AI chat screen
constants/
  theme.ts        # Colors, spacing, font sizes
hooks/
  useStorage.ts   # AsyncStorage read/write helpers
```

## Setup

1. Clone the repo and install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file in the project root:
   ```
   EXPO_PUBLIC_ANTHROPIC_KEY=your_api_key_here
   ```

3. Start the development server:
   ```bash
   npx expo start
   ```

4. Scan the QR code with Expo Go (iOS or Android) or run on a simulator.

