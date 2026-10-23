import { getPushTokensForUsers } from "./getPushTokensForUsers.js";
import { sendPushNotification } from "./sendPushNotification.js";

// Fire-and-forget: never blocks or breaks the API response
export const notifyUsers = (userIds, title, body, screen) =>
  getPushTokensForUsers(userIds)
    .then((tokens) => sendPushNotification(tokens, title, body, { screen }))
    .catch((err) => console.error(`Push failed (${title}):`, err));
