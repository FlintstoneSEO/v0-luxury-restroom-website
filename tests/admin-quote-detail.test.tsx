import { beforeEach, expect, it, vi } from 'vitest';
import AdminQuoteDetailPage from '@/app/admin/quotes/[quoteId]/page';

const { getUser, service, blocks } = vi.hoisted(() => ({
  getUser: vi.fn(),
  service: vi.fn(),
  blocks: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser } }),
}));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: service }));
vi.mock('@/lib/availability-blocks/server', () => ({ getAvailabilityBlocksForDate: blocks }));
vi.mock('@/components/admin/quote-detail-editor', () => ({ default: () => null }));
vi.mock('next/navigation', () => ({ notFound: () => { throw Error('not found'); } }));

const params = Promise.resolve({ quoteId: 'fixture-id' });
beforeEach(() => { vi.resetAllMocks(); });

it.each([null, { app_metadata: { is_admin: false } }])('denies access before creating a privileged client for %j', async user => {
  getUser.mockResolvedValue({ data: { user }, error: null });
  await expect(AdminQuoteDetailPage({ params })).rejects.toThrow('not found');
  expect(service).not.toHaveBeenCalled();
  expect(blocks).not.toHaveBeenCalled();
});

it('loads the requested quote and same-day context after verifying the admin', async () => {
  getUser.mockResolvedValue({ data: { user: { app_metadata: { is_admin: true } } }, error: null });
  const quote = { id: 'fixture-id', event_date: '2030-01-02', status: 'pending_review' };
  const query = {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: async () => ({ data: quote, error: null }),
    in: async () => ({ data: [{ setting_key: 'deposit_percentage', setting_value: '0.5' }] }),
    order: async () => ({ data: [quote] }),
  };
  service.mockReturnValue(query);
  blocks.mockResolvedValue([]);
  const view = await AdminQuoteDetailPage({ params });
  expect(service).toHaveBeenCalledTimes(1);
  expect(query.eq.mock.calls).toEqual([['id', quote.id], ['event_date', quote.event_date]]);
  expect(blocks).toHaveBeenCalledWith(query, quote.event_date);
  expect(view.props.quote.id).toBe(quote.id);
  expect(view.props.sameDateQuotes).toEqual([quote]);
  expect(view.props.depositPercentage).toBe(0.5);
});
