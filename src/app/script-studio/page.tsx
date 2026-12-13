import type { Metadata } from 'next';
import { ScriptStudioView } from '@/components/script/ScriptStudioView';

export const metadata: Metadata = {
  title: 'Script Studio · Gonzomagz Studio',
};

export default function ScriptStudioPage() {
  return <ScriptStudioView />;
}
