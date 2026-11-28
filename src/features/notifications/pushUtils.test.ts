import { describe, expect, it, vi } from 'vitest';
import { requestPushPermission, unsubscribePushSubscription } from './pushUtils';

describe('browser push permission and unsubscribe behavior', () => {
  it('requests notification permission only when permission is still undecided', async () => {
    const requestPermission = vi.fn().mockResolvedValue('granted');
    await expect(requestPushPermission('default', requestPermission)).resolves.toBe('granted');
    expect(requestPermission).toHaveBeenCalledOnce();

    requestPermission.mockClear();
    await expect(requestPushPermission('granted', requestPermission)).resolves.toBe('granted');
    expect(requestPermission).not.toHaveBeenCalled();

    await expect(requestPushPermission('denied', requestPermission)).resolves.toBe('denied');
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it('removes the owning user subscription before unsubscribing the browser endpoint', async () => {
    const removeStoredSubscription = vi.fn().mockResolvedValue(undefined);
    const unsubscribe = vi.fn().mockResolvedValue(true);
    const subscription = { endpoint: 'https://push.example/endpoint', unsubscribe };
    await unsubscribePushSubscription('student-1', subscription, removeStoredSubscription);
    expect(removeStoredSubscription).toHaveBeenCalledWith('student-1', subscription.endpoint);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
