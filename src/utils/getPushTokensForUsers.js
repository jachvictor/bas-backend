// utils/getPushTokensForUsers.js
import User from "../models/user.js";

export const getPushTokensForUsers = async (userIds) => {
  const users = await User.find({ _id: { $in: userIds } }).select("pushTokens");
  return users.flatMap((u) => u.pushTokens || []);
};
