import { and, desc, eq, gte, inArray, lte, sql as drizzleSql, type SQL } from "drizzle-orm";
import { db } from "../config/db.ts";
import { accounts } from "../db/schemas/account.schema.ts";
import {
  dailyAppUsage,
  dailyAppUsageHourly,
  dailyAppUsageItems,
  type DailyAppUsageHourlyRow,
  type DailyAppUsageItemRow,
  type DailyAppUsageRow,
} from "../db/schemas/appUsage.schema.ts";
import type {
  AdminAppUsageFilters,
  AppUsageHistorySummary,
  AppUsageItemView,
  DailyAppUsageDetail,
  DailyAppUsageSyncSummary,
  SyncAppUsageInput,
} from "../models/appUsage.model.ts";
import { AppError } from "../utils/appError.ts";

const DEFAULT_WORK_PACKAGES = ["com.example.emplyo"];

function getWorkAppAllowlist(): Set<string> {
  const fromEnv = process.env.WORK_APP_PACKAGES
    ?.split(",")
    .map((pkg) => pkg.trim())
    .filter(Boolean);

  return new Set(
    fromEnv && fromEnv.length > 0 ? fromEnv : DEFAULT_WORK_PACKAGES,
  );
}

function computeSharePercent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

async function hydrateItemsAndHourly(
  usageIds: string[],
): Promise<Map<string, AppUsageItemView[]>> {
  const result = new Map<string, AppUsageItemView[]>();
  if (usageIds.length === 0) return result;

  const itemRows: DailyAppUsageItemRow[] = await db
    .select()
    .from(dailyAppUsageItems)
    .where(inArray(dailyAppUsageItems.dailyAppUsageId, usageIds))
    .orderBy(desc(dailyAppUsageItems.foregroundMillis));

  const itemIds = itemRows.map((row) => row.id);
  const hourlyByItemId = new Map<string, DailyAppUsageHourlyRow[]>();

  if (itemIds.length > 0) {
    const hourlyRows = await db
      .select()
      .from(dailyAppUsageHourly)
      .where(inArray(dailyAppUsageHourly.appUsageItemId, itemIds));

    for (const h of hourlyRows) {
      const list = hourlyByItemId.get(h.appUsageItemId) ?? [];
      list.push(h);
      hourlyByItemId.set(h.appUsageItemId, list);
    }
  }

  const totalByUsageId = new Map<string, number>();
  for (const item of itemRows) {
    totalByUsageId.set(
      item.dailyAppUsageId,
      (totalByUsageId.get(item.dailyAppUsageId) ?? 0) + item.foregroundMillis,
    );
  }

  for (const item of itemRows) {
    const total = totalByUsageId.get(item.dailyAppUsageId) ?? 0;
    const hourly = (hourlyByItemId.get(item.id) ?? [])
      .sort((a, b) => a.hourStart.getTime() - b.hourStart.getTime())
      .map((h) => ({
        hourStart: h.hourStart.toISOString(),
        foregroundMillis: h.foregroundMillis,
      }));

    const list = result.get(item.dailyAppUsageId) ?? [];
    list.push({
      packageName: item.packageName,
      appName: item.appName,
      foregroundMillis: item.foregroundMillis,
      openCount: item.openCount,
      lastUsedAt: item.lastUsedAt ? item.lastUsedAt.toISOString() : null,
      isWorkApp: item.isWorkApp,
      sharePercent: computeSharePercent(item.foregroundMillis, total),
      hourly,
    });
    result.set(item.dailyAppUsageId, list);
  }

  return result;
}

/**
 * Performs an idempotent upsert of on-duty app usage for `(userId, dutyDate)`,
 * recomputing all totals and `isWorkApp` flags on the server.
 */
export async function syncDailyAppUsage(
  userId: string,
  input: SyncAppUsageInput,
): Promise<DailyAppUsageSyncSummary> {
  const workPackages = getWorkAppAllowlist();
  const now = new Date();

  const totalDutySeconds = input.dutyRanges.reduce((sum, range) => {
    const startMs = new Date(range.startTime).getTime();
    const endMs = new Date(range.endTime).getTime();
    return sum + Math.max(0, Math.floor((endMs - startMs) / 1000));
  }, 0);

  let totalForegroundMillis = 0;
  let totalOtherForegroundMillis = 0;
  let totalOpenCount = 0;

  const enrichedApps = input.apps.map((app) => {
    const isWorkApp = workPackages.has(app.packageName);
    totalForegroundMillis += app.foregroundMillis;
    if (!isWorkApp) {
      totalOtherForegroundMillis += app.foregroundMillis;
    }
    totalOpenCount += app.openCount;
    return { ...app, isWorkApp };
  });

  const totalAppsCount = enrichedApps.length;

  const [upserted] = await db
    .insert(dailyAppUsage)
    .values({
      userId,
      dutyDate: input.dutyDate,
      timezone: input.timezone,
      deviceId: input.deviceId,
      dutyRanges: input.dutyRanges,
      totalDutySeconds,
      totalForegroundMillis,
      totalOtherForegroundMillis,
      totalAppsCount,
      totalOpenCount,
      syncedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [dailyAppUsage.userId, dailyAppUsage.dutyDate],
      set: {
        timezone: input.timezone,
        deviceId: input.deviceId,
        dutyRanges: input.dutyRanges,
        totalDutySeconds,
        totalForegroundMillis,
        totalOtherForegroundMillis,
        totalAppsCount,
        totalOpenCount,
        syncedAt: now,
        updatedAt: now,
      },
    })
    .returning();

  if (!upserted) {
    throw new AppError(500, "Failed to sync daily app usage");
  }

  // Replace child app items & hourly buckets cleanly (cascade removes hourly rows).
  await db
    .delete(dailyAppUsageItems)
    .where(eq(dailyAppUsageItems.dailyAppUsageId, upserted.id));

  for (const app of enrichedApps) {
    const [insertedItem] = await db
      .insert(dailyAppUsageItems)
      .values({
        dailyAppUsageId: upserted.id,
        packageName: app.packageName,
        appName: app.appName,
        foregroundMillis: app.foregroundMillis,
        openCount: app.openCount,
        lastUsedAt: app.lastUsedAt ? new Date(app.lastUsedAt) : null,
        isWorkApp: app.isWorkApp,
      })
      .returning({ id: dailyAppUsageItems.id });

    if (insertedItem && app.hourly.length > 0) {
      await db.insert(dailyAppUsageHourly).values(
        app.hourly.map((bucket) => ({
          appUsageItemId: insertedItem.id,
          hourStart: new Date(bucket.hourStart),
          foregroundMillis: bucket.foregroundMillis,
        })),
      );
    }
  }

  return {
    id: upserted.id,
    dutyDate: upserted.dutyDate,
    timezone: upserted.timezone,
    totalDutySeconds: upserted.totalDutySeconds,
    totalForegroundMillis: upserted.totalForegroundMillis,
    totalOtherForegroundMillis: upserted.totalOtherForegroundMillis,
    totalAppsCount: upserted.totalAppsCount,
    totalOpenCount: upserted.totalOpenCount,
    syncedAt: upserted.syncedAt.toISOString(),
  };
}

/**
 * Fetches a single day's on-duty app usage for the authenticated employee.
 */
export async function getDailyAppUsage(
  userId: string,
  options: { date: string; includeSelf: boolean },
): Promise<DailyAppUsageDetail> {
  const [record] = await db
    .select()
    .from(dailyAppUsage)
    .where(
      and(
        eq(dailyAppUsage.userId, userId),
        eq(dailyAppUsage.dutyDate, options.date),
      ),
    );

  if (!record) {
    return {
      id: null,
      dutyDate: options.date,
      timezone: null,
      deviceId: null,
      dutyRanges: [],
      totalDutySeconds: 0,
      totalForegroundMillis: 0,
      totalOtherForegroundMillis: 0,
      totalAppsCount: 0,
      totalOpenCount: 0,
      syncedAt: null,
      apps: [],
    };
  }

  const hydratedMap = await hydrateItemsAndHourly([record.id]);
  let apps = hydratedMap.get(record.id) ?? [];

  if (!options.includeSelf) {
    const filteredApps = apps.filter((a) => !a.isWorkApp);
    const filteredTotalMillis = filteredApps.reduce(
      (sum, a) => sum + a.foregroundMillis,
      0,
    );
    const filteredOpenCount = filteredApps.reduce(
      (sum, a) => sum + a.openCount,
      0,
    );
    apps = filteredApps.map((a) => ({
      ...a,
      sharePercent: computeSharePercent(a.foregroundMillis, filteredTotalMillis),
    }));

    return {
      id: record.id,
      dutyDate: record.dutyDate,
      timezone: record.timezone,
      deviceId: record.deviceId,
      dutyRanges: record.dutyRanges,
      totalDutySeconds: record.totalDutySeconds,
      totalForegroundMillis: filteredTotalMillis,
      totalOtherForegroundMillis: filteredTotalMillis,
      totalAppsCount: apps.length,
      totalOpenCount: filteredOpenCount,
      syncedAt: record.syncedAt.toISOString(),
      apps,
    };
  }

  return {
    id: record.id,
    dutyDate: record.dutyDate,
    timezone: record.timezone,
    deviceId: record.deviceId,
    dutyRanges: record.dutyRanges,
    totalDutySeconds: record.totalDutySeconds,
    totalForegroundMillis: record.totalForegroundMillis,
    totalOtherForegroundMillis: record.totalOtherForegroundMillis,
    totalAppsCount: record.totalAppsCount,
    totalOpenCount: record.totalOpenCount,
    syncedAt: record.syncedAt.toISOString(),
    apps,
  };
}

/**
 * Fetches multi-day on-duty app usage summaries for the authenticated employee.
 */
export async function getAppUsageHistory(
  userId: string,
  options: { from: string; to: string; limit: number },
): Promise<{ count: number; dailySummaries: AppUsageHistorySummary[] }> {
  const records: DailyAppUsageRow[] = await db
    .select()
    .from(dailyAppUsage)
    .where(
      and(
        eq(dailyAppUsage.userId, userId),
        gte(dailyAppUsage.dutyDate, options.from),
        lte(dailyAppUsage.dutyDate, options.to),
      ),
    )
    .orderBy(desc(dailyAppUsage.dutyDate))
    .limit(options.limit);

  const itemsByUsageId = await hydrateItemsAndHourly(
    records.map((r) => r.id),
  );

  const dailySummaries: AppUsageHistorySummary[] = records.map((rec) => {
    const items = itemsByUsageId.get(rec.id) ?? [];
    return {
      dutyDate: rec.dutyDate,
      totalDutySeconds: rec.totalDutySeconds,
      totalForegroundMillis: rec.totalForegroundMillis,
      totalOtherForegroundMillis: rec.totalOtherForegroundMillis,
      totalAppsCount: rec.totalAppsCount,
      totalOpenCount: rec.totalOpenCount,
      topApps: items.slice(0, 5).map((item) => ({
        packageName: item.packageName,
        appName: item.appName,
        foregroundMillis: item.foregroundMillis,
        isWorkApp: item.isWorkApp,
      })),
      syncedAt: rec.syncedAt.toISOString(),
    };
  });

  return {
    count: dailySummaries.length,
    dailySummaries,
  };
}

/**
 * Admin/Manager paginated report of employee on-duty app usage.
 */
export async function getAdminAppUsageReport(
  filters: AdminAppUsageFilters,
): Promise<{
  page: number;
  limit: number;
  total: number;
  records: Array<
    DailyAppUsageDetail & {
      employee: {
        userId: string;
        name: string;
        email: string;
        number: string;
        department: string;
        designation: string;
      };
    }
  >;
}> {
  const conditions: SQL[] = [];

  if (filters.userId) {
    conditions.push(eq(dailyAppUsage.userId, filters.userId));
  }
  if (filters.date) {
    conditions.push(eq(dailyAppUsage.dutyDate, filters.date));
  }
  if (filters.from) {
    conditions.push(gte(dailyAppUsage.dutyDate, filters.from));
  }
  if (filters.to) {
    conditions.push(lte(dailyAppUsage.dutyDate, filters.to));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (filters.page - 1) * filters.limit;

  const [countRow] = await db
    .select({ count: drizzleSql<number>`count(*)::int` })
    .from(dailyAppUsage)
    .where(whereClause);

  const rows = await db
    .select({
      usage: dailyAppUsage,
      employee: {
        userId: accounts.id,
        name: accounts.name,
        email: accounts.email,
        number: accounts.number,
        department: accounts.department,
        designation: accounts.designation,
      },
    })
    .from(dailyAppUsage)
    .innerJoin(accounts, eq(dailyAppUsage.userId, accounts.id))
    .where(whereClause)
    .orderBy(desc(dailyAppUsage.dutyDate), desc(dailyAppUsage.syncedAt))
    .limit(filters.limit)
    .offset(offset);

  const itemsByUsageId = await hydrateItemsAndHourly(
    rows.map((r) => r.usage.id),
  );

  return {
    page: filters.page,
    limit: filters.limit,
    total: countRow?.count ?? 0,
    records: rows.map(({ usage, employee }) => ({
      id: usage.id,
      dutyDate: usage.dutyDate,
      timezone: usage.timezone,
      deviceId: usage.deviceId,
      dutyRanges: usage.dutyRanges,
      totalDutySeconds: usage.totalDutySeconds,
      totalForegroundMillis: usage.totalForegroundMillis,
      totalOtherForegroundMillis: usage.totalOtherForegroundMillis,
      totalAppsCount: usage.totalAppsCount,
      totalOpenCount: usage.totalOpenCount,
      syncedAt: usage.syncedAt.toISOString(),
      apps: itemsByUsageId.get(usage.id) ?? [],
      employee,
    })),
  };
}
