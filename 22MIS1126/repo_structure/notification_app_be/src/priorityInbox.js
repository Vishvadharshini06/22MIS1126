// notification_app_be/src/priorityInbox.js
// Stage 6 — Priority Inbox
// Finds the top-N most important unread notifications using a min-heap.
// Priority = type weight (Placement > Result > Event) × large constant + recency.

import { MinHeap } from "./minHeap.js";

const TYPE_WEIGHT = {
  Placement: 3,
  Result: 2,
  Event: 1,
};

const WEIGHT_MULTIPLIER = 1e12; // ensures type always dominates timestamp

/**
 * Compute a numeric priority score for a notification.
 * Higher score = higher priority.
 */
function priorityScore(notification) {
  const weight = TYPE_WEIGHT[notification.Type] ?? 0;
  const ts = new Date(notification.Timestamp).getTime(); // ms since epoch
  return weight * WEIGHT_MULTIPLIER + ts;
}

/**
 * Return the top-N notifications sorted by priority (descending).
 * Uses a min-heap of size N for O(total × log N) time, O(N) space.
 *
 * @param {Array}  notifications  - full list of notification objects
 * @param {number} n              - how many to return (default 10)
 * @returns {Array}               - top-N notifications, highest priority first
 */
export function getTopN(notifications, n = 10) {
  const heap = new MinHeap();

  for (const notif of notifications) {
    const score = priorityScore(notif);
    heap.push({ score, notif });

    // Keep heap at most N elements — evict the lowest-priority item
    if (heap.size > n) {
      heap.pop();
    }
  }

  // heap contains the top-N; sort descending so index 0 is highest priority
  return heap.toSortedDesc().map((item) => item.notif);
}
