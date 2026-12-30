import { z } from "zod";
import { mobilePlatformSchema } from "./auth";
import { paginationQuerySchema } from "./common";

// ---------------------------------------------------------------------------
// Notification Entity Schema & DTO
// ---------------------------------------------------------------------------

export const notificationSchema = z.object({
  id: z.string().uuid(),
  recipientUserId: z.string().uuid(),
  type: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  body: z.string().min(1).max(1000),
  resourceType: z.string().max(100).nullable().optional(),
  resourceId: z.string().max(100).nullable().optional(),
  eventKey: z.string().min(1).max(255),
  readAt: z.union([z.string().datetime({ offset: true }), z.string(), z.date()]).nullable(),
  createdAt: z.union([z.string().datetime({ offset: true }), z.string(), z.date()]),
});
export type NotificationDto = z.infer<typeof notificationSchema>;
export type Notification = NotificationDto;

// ---------------------------------------------------------------------------
// Query & Pagination Schemas
// ---------------------------------------------------------------------------

export const listNotificationsQuerySchema = paginationQuerySchema.extend({
  unread: z
    .union([
      z.boolean(),
      z.enum(["true", "false"]).transform((v) => v === "true"),
    ])
    .optional(),
});
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

export const paginatedNotificationsSchema = z.object({
  items: z.array(notificationSchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  unreadCount: z.number().int().nonnegative(),
});
export type PaginatedNotifications = z.infer<typeof paginatedNotificationsSchema>;

// ---------------------------------------------------------------------------
// Action & Mutation Input Schemas
// ---------------------------------------------------------------------------

export const createNotificationInputSchema = z.object({
  recipientUserId: z.string().uuid(),
  type: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  body: z.string().min(1).max(1000),
  resourceType: z.string().max(100).nullable().optional(),
  resourceId: z.string().max(100).nullable().optional(),
  eventKey: z.string().min(1).max(255),
});
export type CreateNotificationInput = z.infer<typeof createNotificationInputSchema>;

export const markAllNotificationsReadResultSchema = z.object({
  updatedCount: z.number().int().nonnegative(),
});
export type MarkAllNotificationsReadResult = z.infer<typeof markAllNotificationsReadResultSchema>;

// ---------------------------------------------------------------------------
// Push (Spec 21, ADR 0010)
// ---------------------------------------------------------------------------

/** A phone's address at Expo's push service. */
export const pushTokenSchema = z
  .string()
  .max(200)
  .regex(/^Expo(nent)?PushToken\[[^[\]\s]+\]$/, "Not a push address from Expo");

/** Sent whenever the app opens signed in, which also says the phone is still in use. */
export const registerPushDeviceSchema = z
  .object({ token: pushTokenSchema, platform: mobilePlatformSchema })
  .strict();
export type RegisterPushDeviceDto = z.infer<typeof registerPushDeviceSchema>;

export const removePushDeviceSchema = z.object({ token: pushTokenSchema }).strict();
export type RemovePushDeviceDto = z.infer<typeof removePushDeviceSchema>;

/** The switches in Profile. Each stops the push, never the Inbox notification. */
export const pushSwitchesSchema = z.object({
  challengesAndBookings: z.boolean(),
  matchDay: z.boolean(),
  results: z.boolean(),
  teams: z.boolean(),
});
export type PushSwitches = z.infer<typeof pushSwitchesSchema>;
export type PushGroup = keyof PushSwitches;

export const updatePushSwitchesSchema = pushSwitchesSchema.partial().strict();
export type UpdatePushSwitchesDto = z.infer<typeof updatePushSwitchesSchema>;

/** `available` says where push is switched on. Elsewhere the app shows "Coming soon". */
export const pushSettingsSchema = z.object({
  switches: pushSwitchesSchema,
  available: z.object({ ios: z.boolean(), android: z.boolean() }),
});
export type PushSettings = z.infer<typeof pushSettingsSchema>;

/**
 * The Android channel of pushes that arrive without sound, from 23:00 to 08:00 in Algiers. Android
 * shows nothing for a channel that doesn't exist, so the app creates it before it registers the phone.
 */
export const PUSH_QUIET_CHANNEL_ID = "quiet";

/** What a push carries for the app, to open the same page as the Inbox, for the account it was sent to. */
export const pushDataSchema = z.object({
  notificationId: z.string().uuid(),
  recipientUserId: z.string().uuid(),
  type: z.string(),
  resourceType: z.string().nullable(),
  resourceId: z.string().nullable(),
});
export type PushData = z.infer<typeof pushDataSchema>;
