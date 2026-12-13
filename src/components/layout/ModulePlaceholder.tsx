import React from 'react';
import Link from 'next/link';
import { ArrowLeft, FileText, Layers, Radar } from 'lucide-react';

interface ModulePlaceholderProps {
  title: string;
  description: string;
  icon: 'radar' | 'file-text' | 'layers';
}

export function ModulePlaceholder({ title, description, icon }: ModulePlaceholderProps) {
  const IconComponent =
    icon === 'radar' ? Radar : icon === 'file-text' ? FileText : Layers;

  return (
    <div className="mx-auto max-w-3xl pt-4">
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] text-[#111827]">
              <IconComponent className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-[#111827]">
                {title}
              </h1>
              <p className="text-xs text-[#6B7280]">Gonzomagz Studio</p>
            </div>
          </div>
          <span className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1 text-xs font-medium text-[#4B5563]">
            Tahap Berikutnya
          </span>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[#4B5563]">
          {description}
        </p>

        <div className="mt-6 border-t border-[#E5E7EB] pt-4">
          <Link
            href="/production-board"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2563EB] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Production Board
          </Link>
        </div>
      </div>
    </div>
  );
}
