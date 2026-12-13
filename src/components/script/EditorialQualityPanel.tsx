'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Sparkles, Wand2 } from 'lucide-react';
import { lintCaption } from '@/lib/ig/captionLinter';
import { scoreHook } from '@/lib/ig/hookScorer';
import { analyzeHumanScore } from '@/lib/ig/humanizer';

interface EditorialQualityPanelProps {
  hookText: string;
  fullText: string;
  caption?: string;
  suggestedTags?: string[];
  showCaptionTab?: boolean;
  onCleanFingerprints?: () => void;
}

type InspectorTab = 'hook' | 'humanizer' | 'caption';

function VerdictBadge({
  verdict,
}: {
  verdict: 'STRONG' | 'PASS' | 'READY' | 'OK' | 'REVIEW' | 'WEAK' | 'FLAGGED' | 'FIX';
}) {
  const isGood = verdict === 'STRONG' || verdict === 'PASS' || verdict === 'READY';
  const isWarn = verdict === 'OK' || verdict === 'REVIEW';

  const cls = isGood
    ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
    : isWarn
      ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
      : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]';

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${cls}`}
    >
      {verdict}
    </span>
  );
}

function ScoreRow({
  label,
  score,
  detail,
}: {
  label: string;
  score: number;
  detail: string;
}) {
  const barColor =
    score >= 70
      ? 'bg-[#059669]'
      : score >= 50
        ? 'bg-[#D97706]'
        : 'bg-[#DC2626]';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[12px]">
        <span className="font-medium text-[#111827]">{label}</span>
        <span className="tabular-nums font-medium text-[#4B5563]">
          {score}/100
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
        <div
          className={`h-full rounded-full transition-[width] duration-200 ${barColor}`}
          style={{ width: `${Math.max(4, Math.min(100, score))}%` }}
        />
      </div>
      <p className="text-[11px] text-[#6B7280]">{detail}</p>
    </div>
  );
}

export function EditorialQualityPanel({
  hookText,
  fullText,
  caption = '',
  suggestedTags = [],
  showCaptionTab = true,
  onCleanFingerprints,
}: EditorialQualityPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('hook');

  const hookReport = useMemo(() => scoreHook(hookText), [hookText]);
  const humanReport = useMemo(() => analyzeHumanScore(fullText), [fullText]);
  const captionReport = useMemo(
    () => lintCaption(caption, suggestedTags),
    [caption, suggestedTags]
  );

  const effectiveTab: InspectorTab =
    !showCaptionTab && activeTab === 'caption' ? 'hook' : activeTab;

  return (
    <section
      aria-label="Inspektor Kualitas Naskah"
      className="rounded-xl border border-[#E5E7EB] bg-white p-4"
    >
      {/* Header + Tabs */}
      <div className="flex flex-col gap-3 border-b border-[#F3F4F6] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
          <h3 className="text-[13px] font-semibold text-[#111827]">
            Quality Inspector
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F3F4F6] p-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('hook')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
              effectiveTab === 'hook'
                ? 'bg-white text-[#111827]'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            Hook Score
            <span className="tabular-nums text-[10.5px] text-[#6B7280]">
              {hookReport.score}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('humanizer')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
              effectiveTab === 'humanizer'
                ? 'bg-white text-[#111827]'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            Humanizer
            <span className="tabular-nums text-[10.5px] text-[#6B7280]">
              {humanReport.overall}
            </span>
          </button>

          {showCaptionTab && (
            <button
              type="button"
              onClick={() => setActiveTab('caption')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                effectiveTab === 'caption'
                  ? 'bg-white text-[#111827]'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Caption Lint
              <span className="text-[10.5px] text-[#6B7280]">
                {captionReport.verdict}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Tab 1: Hook Score */}
      {effectiveTab === 'hook' && (
        <div className="mt-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2">
            <div className="min-w-0">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
                Skor Hook Pembuka
              </span>
              <p className="mt-0.5 truncate text-[12.5px] font-medium text-[#111827]">
                {hookReport.hook || '(Hook masih kosong)'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="tabular-nums text-[16px] font-semibold text-[#111827]">
                {hookReport.score}
              </span>
              <VerdictBadge verdict={hookReport.verdict} />
            </div>
          </div>

          {hookReport.dealbreakers.length > 0 && (
            <div className="space-y-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-[11.5px] text-[#B91C1C]">
              {hookReport.dealbreakers.map((msg) => (
                <div key={msg} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{msg}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {hookReport.checks.map((check) => (
              <ScoreRow
                key={check.id}
                label={check.label}
                score={check.score}
                detail={check.detail}
              />
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Humanizer / Anti-AI Slop */}
      {effectiveTab === 'humanizer' && (
        <div className="mt-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2">
            <div>
              <span className="block text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
                Human Score (Anti AI-Slop)
              </span>
              <span className="text-[12px] text-[#4B5563]">
                {humanReport.slopHits.length > 0
                  ? `Terdeteksi ${humanReport.slopHits.length} frasa kaku/slop.`
                  : 'Nada tulisan terasa natural dan bebas frasa klise.'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {onCleanFingerprints &&
                (humanReport.fingerprintCount > 0 ||
                  humanReport.slopHits.length > 0) && (
                  <button
                    type="button"
                    onClick={onCleanFingerprints}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#111827] hover:bg-[#F3F4F6]"
                  >
                    <Wand2 className="h-3 w-3" />
                    Bersihkan Fingerprint
                  </button>
                )}
              <span className="tabular-nums text-[16px] font-semibold text-[#111827]">
                {humanReport.overall}
              </span>
              <VerdictBadge verdict={humanReport.verdict} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {humanReport.checks.map((check) => (
              <ScoreRow
                key={check.id}
                label={check.label}
                score={check.score}
                detail={check.detail}
              />
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Caption Linter (125-char Instagram fold preview) */}
      {effectiveTab === 'caption' && showCaptionTab && (
        <div className="mt-3.5 space-y-3">
          {/* Feed preview window */}
          <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Preview Feed Sebelum &quot;...more&quot; (125 Karakter)
              </span>
              <div className="flex items-center gap-2">
                <span className="tabular-nums text-[11px] text-[#6B7280]">
                  {captionReport.characters}/{captionReport.limit} kar
                </span>
                <VerdictBadge verdict={captionReport.verdict} />
              </div>
            </div>
            <p className="mt-2 whitespace-pre-wrap rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-[12.5px] leading-relaxed text-[#111827]">
              <span className="font-semibold">gonzomagz </span>
              {captionReport.visibleWindow || '(Caption masih kosong)'}
              {captionReport.truncated && (
                <span className="text-[#9CA3AF]"> ...more</span>
              )}
            </p>
          </div>

          <div className="divide-y divide-[#F3F4F6] rounded-lg border border-[#E5E7EB]">
            {captionReport.checks.map((check) => {
              const badgeClass =
                check.status === 'PASS'
                  ? 'text-[#047857] bg-[#ECFDF5]'
                  : check.status === 'WARN'
                    ? 'text-[#B45309] bg-[#FFFBEB]'
                    : 'text-[#B91C1C] bg-[#FEF2F2]';

              return (
                <div
                  key={check.check}
                  className="flex items-start justify-between gap-3 px-3 py-2 text-[12px]"
                >
                  <div className="flex items-start gap-2">
                    {check.status === 'PASS' ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                    ) : (
                      <AlertTriangle
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          check.status === 'WARN'
                            ? 'text-[#D97706]'
                            : 'text-[#DC2626]'
                        }`}
                      />
                    )}
                    <div>
                      <span className="font-medium text-[#111827]">
                        {check.check}
                      </span>
                      <p className="text-[11.5px] text-[#6B7280]">
                        {check.detail}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${badgeClass}`}
                  >
                    {check.status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
