import type { Metadata } from 'next';
import { CarouselStudioView } from '@/components/carousel/CarouselStudioView';

export const metadata: Metadata = {
  title: 'Gonzomagz — Carousel Studio',
};

export default function CarouselStudioPage() {
  return <CarouselStudioView />;
}
