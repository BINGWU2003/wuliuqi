import type { Metadata } from 'next';
import { SequenceCountersView } from '@/features/settings/components/sequence-counters-view';

export const metadata: Metadata = {
  title: '序号计数器'
};

export default function SequenceCountersPage() {
  return <SequenceCountersView />;
}
