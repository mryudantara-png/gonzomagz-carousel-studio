import type { Metadata } from 'next';
import { ProductionBoardView } from '@/components/production/ProductionBoardView';

export const metadata: Metadata = {
  title: 'Production Board · Gonzomagz Studio',
};

export default function ProductionBoardPage() {
  return <ProductionBoardView />;
}
