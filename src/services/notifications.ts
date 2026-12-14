import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { computeCreditCardCycle, computeUpcomingBills } from "../engines/personalFinance";
import type { FinancialAccount, RecurringBill } from "../engines/types";
import { formatBrl } from "../lib/formatters";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function configureNotificationChannels(): Promise<boolean> {
  if (Platform.OS === "android") {
    await Promise.all([
      Notifications.setNotificationChannelAsync("bills", {
        name: "Bills & Subscriptions",
        importance: Notifications.AndroidImportance.HIGH,
      }),
      Notifications.setNotificationChannelAsync("cards", {
        name: "Credit Card Cycles",
        importance: Notifications.AndroidImportance.DEFAULT,
      }),
      Notifications.setNotificationChannelAsync("darf", {
        name: "DARF 6015 Tax Reminders",
        importance: Notifications.AndroidImportance.HIGH,
      }),
    ]);
  }
  const perms = await Notifications.getPermissionsAsync();
  if (perms.status === "granted") return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.status === "granted";
}

export async function rescheduleFinanceReminders(params: {
  enabled: boolean;
  bills: RecurringBill[];
  accounts: FinancialAccount[];
  lang: "en" | "pt";
  hasPendingDarf: boolean;
}): Promise<number> {
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
  if (!params.enabled) return 0;

  const perms = await Notifications.getPermissionsAsync();
  if (perms.status !== "granted") return 0;

  let scheduled = 0;
  const isPt = params.lang === "pt";
  const upcoming = computeUpcomingBills(params.bills, new Date(), 28);

  for (const item of upcoming) {
    if (item.is_paid_this_month || item.days_until_due < 0) continue;
    const triggerDays = Math.max(0, item.days_until_due - item.bill.auto_remind_days);
    const triggerDate = new Date();
    triggerDate.setDate(triggerDate.getDate() + triggerDays);
    triggerDate.setHours(9, 30, 0, 0);
    if (triggerDate.getTime() <= Date.now()) continue;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: isPt ? `Conta a vencer: ${item.bill.title}` : `Bill due soon: ${item.bill.title}`,
        body: isPt
          ? `${formatBrl(item.bill.amount_brl)} vence em ${item.due_date_iso}.`
          : `${formatBrl(item.bill.amount_brl)} due on ${item.due_date_iso}.`,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        channelId: "bills",
      },
    });
    scheduled += 1;
  }

  for (const acc of params.accounts) {
    if (acc.account_type !== "credit_card" || acc.archived_at) continue;
    const cycle = computeCreditCardCycle(acc);
    if (cycle.days_until_due > 2) {
      const dueTrigger = new Date();
      dueTrigger.setDate(dueTrigger.getDate() + (cycle.days_until_due - 2));
      dueTrigger.setHours(10, 0, 0, 0);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: isPt ? `Fatura ${acc.name} vence em 2 dias` : `${acc.name} statement due in 2 days`,
          body: isPt
            ? `Valor atual: ${formatBrl(cycle.used_brl)} (${cycle.utilization_pct}% do limite).`
            : `Current balance: ${formatBrl(cycle.used_brl)} (${cycle.utilization_pct}% of limit).`,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: dueTrigger,
          channelId: "cards",
        },
      });
      scheduled += 1;
    }
  }

  if (params.hasPendingDarf) {
    const now = new Date();
    const darfDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    darfDay.setDate(Math.max(1, darfDay.getDate() - 3));
    darfDay.setHours(11, 0, 0, 0);
    if (darfDay.getTime() > Date.now()) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: isPt ? "Lembrete DARF 6015" : "DARF 6015 Tax Reminder",
          body: isPt
            ? "Confira seu livro DARF no SwanGo antes do último dia útil do mês."
            : "Review your DARF 6015 tax ledger in SwanGo before month-end.",
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: darfDay,
          channelId: "darf",
        },
      });
      scheduled += 1;
    }
  }

  return scheduled;
}
