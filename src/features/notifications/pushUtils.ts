export async function requestPushPermission(
  currentPermission: NotificationPermission,
  requestPermission: () => Promise<NotificationPermission>,
): Promise<NotificationPermission> {
  if (currentPermission !== 'default') return currentPermission;
  return requestPermission();
}

export async function unsubscribePushSubscription(
  userId: string,
  subscription: Pick<PushSubscription, 'endpoint' | 'unsubscribe'> | null,
  removeStoredSubscription: (userId: string, endpoint: string) => Promise<void>,
): Promise<void> {
  if (!subscription) return;
  await removeStoredSubscription(userId, subscription.endpoint);
  await subscription.unsubscribe();
}
