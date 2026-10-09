// utils/sendPushNotification.js
import { Expo } from "expo-server-sdk";

const expo = new Expo();

/**
 * Send a push notification to one or more users.
 * @param {string[]} pushTokens - array of Expo push tokens (can mix users)
 * @param {string} title
 * @param {string} body
 * @param {object} data - custom payload, e.g. { screen: '/(student)/home' }
 */
export const sendPushNotification = async (
  pushTokens,
  title,
  body,
  data = {},
) => {
  const messages = [];

  for (const pushToken of pushTokens) {
    if (!Expo.isExpoPushToken(pushToken)) {
      console.warn(`Invalid Expo push token skipped: ${pushToken}`);
      continue;
    }

    messages.push({
      to: pushToken,
      sound: "default",
      title,
      body,
      data,
    });
  }

  if (messages.length === 0) return;

  const chunks = expo.chunkPushNotifications(messages);
  const tickets = [];

  for (const chunk of chunks) {
    try {
      const ticketChunk = await expo.sendPushNotificationsAsync(chunk);
      tickets.push(...ticketChunk);
    } catch (error) {
      console.error("Error sending push notification chunk:", error);
    }
  }

  return tickets;
};
