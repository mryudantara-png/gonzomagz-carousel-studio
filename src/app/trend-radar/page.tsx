import type { Metadata } from 'next';
import { TrendRadarView } from '@/components/radar/TrendRadarView';

export const metadata: Metadata = {
  title: 'Trend Radar · Gonzomagz Studio',
};

export default function TrendRadarPage() {
  return <TrendRadarView />;
}
