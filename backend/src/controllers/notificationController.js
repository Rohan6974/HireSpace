import Notification from "../models/Notification.js";

export async function getNotifications(req, res) {
  try {
    const userId = req.user._id;
    const userEmail = (req.user.email || "").toLowerCase().trim();

    const notifications = await Notification.find({
      $or: [
        { recipient: userId },
        ...(userEmail ? [{ recipient: null, recipientEmail: userEmail }] : []),
      ],
    })
      .populate("sender", "name email profileImage role")
      .populate("session", "problem difficulty status callId host participant participants")
      .sort({ createdAt: -1 })
      .limit(50);

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    res.status(200).json({ notifications, unreadCount });
  } catch (error) {
    console.log("Error in getNotifications controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function markNotificationRead(req, res) {
  try {
    const { id } = req.params;

    const notification = await Notification.findOneAndUpdate(
      { _id: id, recipient: req.user._id },
      { $set: { isRead: true } },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ message: "Notification not found" });
    }

    res.status(200).json({ notification });
  } catch (error) {
    console.log("Error in markNotificationRead controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function markAllNotificationsRead(req, res) {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );

    res.status(200).json({ message: "All notifications marked as read" });
  } catch (error) {
    console.log("Error in markAllNotificationsRead controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}
