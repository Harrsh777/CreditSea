import { Types } from "mongoose";
import { Notification, NotificationType } from "../models/Notification.model";

export async function createNotification(params: {
  userId: Types.ObjectId | string;
  type: NotificationType;
  title: string;
  message: string;
  loanId?: Types.ObjectId | string;
}) {
  return Notification.create({
    userId: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    loanId: params.loanId,
  });
}
