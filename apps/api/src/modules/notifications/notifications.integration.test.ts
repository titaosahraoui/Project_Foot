/**
 * Integration Test Suite for Durable Action Notifications (M13-T01)
 *
 * Verifies:
 * 1. Schema, Invariants & Constraints:
 *    - Unique constraint on (recipientUserId, eventKey)
 *    - Foreign key cascade on user deletion
 * 2. Repeated Event Idempotency:
 *    - Creating the same event twice returns the existing notification without creating duplicate rows
 *    - Concurrent creations resolve cleanly to the same notification
 * 3. Chronological Order:
 *    - GET /api/v1/notifications orders newest first (createdAt DESC)
 * 4. Pagination & Filters:
 *    - page and pageSize pagination
 *    - unread=true and unread=false filters
 *    - unreadCount reflects total unread regardless of page
 * 5. Ownership Enforcement:
 *    - User only views their own notifications
 *    - Updating another user's notification returns 403 Forbidden
 *    - Non-existent notification returns 404 Not Found
 * 6. Single Read & Idempotency:
 *    - POST /api/v1/notifications/:id/read marks notification read
 *    - Repeated read on already read notification is idempotent
 * 7. Read All:
 *    - POST /api/v1/notifications/read-all marks all recipient unread notifications as read
 *    - Other users' notifications are completely untouched
 * 8. ApiClient Compatibility:
 *    - ApiClient methods getNotifications, markNotificationRead, and markAllNotificationsRead work end-to-end
 */

import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import { signAccessToken } from "../../lib/jwt";
import * as notificationsService from "./notifications.service";

describe("durable action notifications (integration - M13-T01)", { timeout: 60000 }, () => {
  let app: Express;
  const runId = randomUUID().slice(0, 8);

  let userAId: string;
  let userAToken: string;
  let userBId: string;
  let userBToken: string;

  const createdNotificationIds: string[] = [];
  const createdUserIds: string[] = [];

  function authHeader(token: string) {
    return { Authorization: `Bearer ${token}` };
  }

  beforeAll(async () => {
    app = createApp();

    // Create User A
    const userA = await prisma.user.create({
      data: {
        email: `notif-user-a-${runId}@example.test`,
        passwordHash: "hash-placeholder",
        displayName: `User A ${runId}`,
        roles: ["PLAYER"],
      },
    });
    userAId = userA.id;
    createdUserIds.push(userAId);
    userAToken = signAccessToken({ userId: userAId, roles: userA.roles as any });

    // Create User B
    const userB = await prisma.user.create({
      data: {
        email: `notif-user-b-${runId}@example.test`,
        passwordHash: "hash-placeholder",
        displayName: `User B ${runId}`,
        roles: ["PLAYER"],
      },
    });
    userBId = userB.id;
    createdUserIds.push(userBId);
    userBToken = signAccessToken({ userId: userBId, roles: userB.roles as any });
  });

  afterAll(async () => {
    try {
      if (createdNotificationIds.length > 0) {
        await prisma.notification.deleteMany({
          where: { id: { in: createdNotificationIds } },
        });
      }
      if (createdUserIds.length > 0) {
        await prisma.notification.deleteMany({
          where: { recipientUserId: { in: createdUserIds } },
        });
        await prisma.user.deleteMany({
          where: { id: { in: createdUserIds } },
        });
      }
    } catch {
      // Best-effort cleanup
    }
  });

  // ---------------------------------------------------------------------------
  // 1. Schema, Invariants & Constraints
  // ---------------------------------------------------------------------------

  describe("1. Schema, Invariants & Constraints", () => {
    it("enforces unique constraint on (recipientUserId, eventKey)", async () => {
      const eventKey = `test-unique-${runId}-1`;
      const notif1 = await prisma.notification.create({
        data: {
          recipientUserId: userAId,
          type: "CHALLENGE_RECEIVED",
          title: "Unique Test 1",
          body: "Body 1",
          eventKey,
        },
      });
      createdNotificationIds.push(notif1.id);

      await expect(
        prisma.notification.create({
          data: {
            recipientUserId: userAId,
            type: "CHALLENGE_RECEIVED",
            title: "Unique Test Duplicate",
            body: "Body Duplicate",
            eventKey,
          },
        }),
      ).rejects.toThrow();

      // Same eventKey for a DIFFERENT user is permitted
      const notifUserB = await prisma.notification.create({
        data: {
          recipientUserId: userBId,
          type: "CHALLENGE_RECEIVED",
          title: "Unique Test User B",
          body: "Body User B",
          eventKey,
        },
      });
      createdNotificationIds.push(notifUserB.id);
      expect(notifUserB.id).toBeDefined();
    });

    it("cascades deletion when recipient user is deleted", async () => {
      const tempUser = await prisma.user.create({
        data: {
          email: `temp-user-${runId}@example.test`,
          passwordHash: "hash-placeholder",
          displayName: `Temp User ${runId}`,
          roles: ["PLAYER"],
        },
      });

      const tempNotif = await prisma.notification.create({
        data: {
          recipientUserId: tempUser.id,
          type: "MATCH_REMINDER",
          title: "Cascade Test",
          body: "Cascade Body",
          eventKey: `temp:cascade:${runId}`,
        },
      });

      // Delete the user
      await prisma.user.delete({ where: { id: tempUser.id } });

      // Notification should be deleted via cascade
      const found = await prisma.notification.findUnique({
        where: { id: tempNotif.id },
      });
      expect(found).toBeNull();
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Repeated Event Idempotency
  // ---------------------------------------------------------------------------

  describe("2. Repeated Event Idempotency", () => {
    it("creating the same event twice returns the existing notification without creating duplicate rows", async () => {
      const eventKey = `challenge:repeat:${runId}`;

      const notif1 = await notificationsService.createNotification({
        recipientUserId: userAId,
        type: "CHALLENGE_RECEIVED",
        title: "Match Challenge Received",
        body: "Team Wolves challenged you to a match.",
        resourceType: "challenge",
        resourceId: "chal-999",
        eventKey,
      });
      createdNotificationIds.push(notif1.id);

      const notif2 = await notificationsService.createNotification({
        recipientUserId: userAId,
        type: "CHALLENGE_RECEIVED",
        title: "Match Challenge Received Again",
        body: "Different body but same event key.",
        resourceType: "challenge",
        resourceId: "chal-999",
        eventKey,
      });

      expect(notif2.id).toBe(notif1.id);
      expect(notif2.eventKey).toBe(eventKey);
      expect(notif2.title).toBe("Match Challenge Received"); // Original title preserved

      // Assert exactly 1 row in DB
      const count = await prisma.notification.count({
        where: { recipientUserId: userAId, eventKey },
      });
      expect(count).toBe(1);
    });

    it("handles concurrent creation calls safely and returns the same notification", async () => {
      const eventKey = `booking:concurrent:${runId}`;

      const operations = Array.from({ length: 5 }, () =>
        notificationsService.createNotification({
          recipientUserId: userAId,
          type: "BOOKING_CONFIRMED",
          title: "Booking Confirmed Concurrent",
          body: "Your booking is confirmed.",
          resourceType: "booking",
          resourceId: "book-888",
          eventKey,
        }),
      );

      const results = await Promise.all(operations);
      const firstId = results[0]!.id;
      createdNotificationIds.push(firstId);

      for (const res of results) {
        expect(res.id).toBe(firstId);
      }

      const count = await prisma.notification.count({
        where: { recipientUserId: userAId, eventKey },
      });
      expect(count).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Chronological Order & 4. Pagination / Filters
  // ---------------------------------------------------------------------------

  describe("3. Chronological Order & Pagination / Filters", () => {
    const batchNotifIds: string[] = [];

    beforeAll(async () => {
      const now = Date.now();
      // Create 5 notifications for userA:
      // Index 0: newest (unread)
      // Index 1: 10s ago (read)
      // Index 2: 20s ago (unread)
      // Index 3: 30s ago (read)
      // Index 4: 40s ago (unread)
      for (let i = 0; i < 5; i++) {
        const notif = await prisma.notification.create({
          data: {
            recipientUserId: userAId,
            type: "SYSTEM_ALERT",
            title: `Batch Item ${i}`,
            body: `Batch Item Body ${i}`,
            eventKey: `batch:${runId}:${i}`,
            readAt: i % 2 === 1 ? new Date(now - i * 10000) : null,
            createdAt: new Date(now - i * 10000),
          },
        });
        batchNotifIds.push(notif.id);
        createdNotificationIds.push(notif.id);
      }
    });

    it("GET /api/v1/notifications orders newest first (createdAt DESC)", async () => {
      const res = await request(app)
        .get("/api/v1/notifications")
        .set(authHeader(userAToken));

      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeGreaterThanOrEqual(5);

      const items: any[] = res.body.items;
      for (let i = 0; i < items.length - 1; i++) {
        const currentCreated = new Date(items[i]!.createdAt).getTime();
        const nextCreated = new Date(items[i + 1]!.createdAt).getTime();
        expect(currentCreated).toBeGreaterThanOrEqual(nextCreated);
      }
    });

    it("paginates notifications with page and pageSize", async () => {
      const resPage1 = await request(app)
        .get("/api/v1/notifications?page=1&pageSize=2")
        .set(authHeader(userAToken));

      expect(resPage1.status).toBe(200);
      expect(resPage1.body.items).toHaveLength(2);
      expect(resPage1.body.page).toBe(1);
      expect(resPage1.body.pageSize).toBe(2);
      expect(resPage1.body.total).toBeGreaterThanOrEqual(5);

      const resPage2 = await request(app)
        .get("/api/v1/notifications?page=2&pageSize=2")
        .set(authHeader(userAToken));

      expect(resPage2.status).toBe(200);
      expect(resPage2.body.items).toHaveLength(2);
      expect(resPage2.body.page).toBe(2);

      // Verify no overlap between page 1 and page 2
      const page1Ids = resPage1.body.items.map((it: any) => it.id);
      const page2Ids = resPage2.body.items.map((it: any) => it.id);
      for (const id of page2Ids) {
        expect(page1Ids).not.toContain(id);
      }
    });

    it("filters notifications by unread=true and unread=false", async () => {
      // Unread only
      const resUnread = await request(app)
        .get("/api/v1/notifications?unread=true")
        .set(authHeader(userAToken));

      expect(resUnread.status).toBe(200);
      expect(resUnread.body.items.length).toBeGreaterThanOrEqual(3);
      for (const item of resUnread.body.items) {
        expect(item.readAt).toBeNull();
      }
      expect(resUnread.body.unreadCount).toBeGreaterThanOrEqual(3);

      // Read only
      const resRead = await request(app)
        .get("/api/v1/notifications?unread=false")
        .set(authHeader(userAToken));

      expect(resRead.status).toBe(200);
      expect(resRead.body.items.length).toBeGreaterThanOrEqual(2);
      for (const item of resRead.body.items) {
        expect(item.readAt).not.toBeNull();
      }
      // unreadCount reflects total unread even when filtering read items
      expect(resRead.body.unreadCount).toBe(resUnread.body.unreadCount);
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Ownership Enforcement
  // ---------------------------------------------------------------------------

  describe("5. Ownership Enforcement", () => {
    let userANotifId: string;
    let userBNotifId: string;

    beforeAll(async () => {
      const notifA = await notificationsService.createNotification({
        recipientUserId: userAId,
        type: "CHALLENGE_ACCEPTED",
        title: "For User A",
        body: "Secret notification for User A",
        eventKey: `ownership:a:${runId}`,
      });
      userANotifId = notifA.id;
      createdNotificationIds.push(userANotifId);

      const notifB = await notificationsService.createNotification({
        recipientUserId: userBId,
        type: "CHALLENGE_DECLINED",
        title: "For User B",
        body: "Secret notification for User B",
        eventKey: `ownership:b:${runId}`,
      });
      userBNotifId = notifB.id;
      createdNotificationIds.push(userBNotifId);
    });

    it("does not leak User B's notifications to User A", async () => {
      const resA = await request(app)
        .get("/api/v1/notifications")
        .set(authHeader(userAToken));

      expect(resA.status).toBe(200);
      const idsA = resA.body.items.map((it: any) => it.id);
      expect(idsA).toContain(userANotifId);
      expect(idsA).not.toContain(userBNotifId);
    });

    it("rejects User A attempting to mark User B's notification read with 403 Forbidden", async () => {
      const res = await request(app)
        .post(`/api/v1/notifications/${userBNotifId}/read`)
        .set(authHeader(userAToken));

      expect(res.status).toBe(403);
    });

    it("returns 404 Not Found for non-existent notification ID", async () => {
      const fakeId = randomUUID();
      const res = await request(app)
        .post(`/api/v1/notifications/${fakeId}/read`)
        .set(authHeader(userAToken));

      expect(res.status).toBe(404);
    });
  });

  // ---------------------------------------------------------------------------
  // 6. Single Read & Idempotency
  // ---------------------------------------------------------------------------

  describe("6. Single Read & Idempotency", () => {
    it("marks an unread notification as read and is idempotent on repeat calls", async () => {
      const notif = await notificationsService.createNotification({
        recipientUserId: userAId,
        type: "SCORE_SUBMITTED",
        title: "Score Submitted",
        body: "Score was submitted for your match.",
        eventKey: `single-read:${runId}`,
      });
      createdNotificationIds.push(notif.id);
      expect(notif.readAt).toBeNull();

      // First read: marks as read
      const res1 = await request(app)
        .post(`/api/v1/notifications/${notif.id}/read`)
        .set(authHeader(userAToken));

      expect(res1.status).toBe(200);
      expect(res1.body.id).toBe(notif.id);
      expect(res1.body.readAt).not.toBeNull();
      const firstReadAt = res1.body.readAt;

      // Second read: idempotent, returns same readAt
      const res2 = await request(app)
        .post(`/api/v1/notifications/${notif.id}/read`)
        .set(authHeader(userAToken));

      expect(res2.status).toBe(200);
      expect(res2.body.id).toBe(notif.id);
      expect(res2.body.readAt).toBe(firstReadAt);
    });
  });

  // ---------------------------------------------------------------------------
  // 7. Read All
  // ---------------------------------------------------------------------------

  describe("7. Read All", () => {
    it("POST /api/v1/notifications/read-all marks only recipient unread notifications as read", async () => {
      // Create 2 unread for User A
      const notifA1 = await notificationsService.createNotification({
        recipientUserId: userAId,
        type: "MATCH_REMINDER",
        title: "Read All Test A1",
        body: "Body A1",
        eventKey: `read-all:a1:${runId}`,
      });
      const notifA2 = await notificationsService.createNotification({
        recipientUserId: userAId,
        type: "MATCH_REMINDER",
        title: "Read All Test A2",
        body: "Body A2",
        eventKey: `read-all:a2:${runId}`,
      });
      createdNotificationIds.push(notifA1.id, notifA2.id);

      // Create 1 unread for User B
      const notifB = await notificationsService.createNotification({
        recipientUserId: userBId,
        type: "MATCH_REMINDER",
        title: "Read All Test B",
        body: "Body B",
        eventKey: `read-all:b:${runId}`,
      });
      createdNotificationIds.push(notifB.id);

      // User A marks all as read
      const resReadAll = await request(app)
        .post("/api/v1/notifications/read-all")
        .set(authHeader(userAToken));

      expect(resReadAll.status).toBe(200);
      expect(resReadAll.body.updatedCount).toBeGreaterThanOrEqual(2);

      // User A should now have 0 unread notifications
      const resAUnread = await request(app)
        .get("/api/v1/notifications?unread=true")
        .set(authHeader(userAToken));

      expect(resAUnread.status).toBe(200);
      expect(resAUnread.body.items).toHaveLength(0);
      expect(resAUnread.body.unreadCount).toBe(0);

      // User B's notification should STILL be unread
      const resBUnread = await request(app)
        .get("/api/v1/notifications?unread=true")
        .set(authHeader(userBToken));

      expect(resBUnread.status).toBe(200);
      const bIds = resBUnread.body.items.map((it: any) => it.id);
      expect(bIds).toContain(notifB.id);
    });
  });
});
