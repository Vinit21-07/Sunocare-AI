import { useState } from "react";
import { ChevronDown } from "lucide-react";
import clsx from "clsx";
import { PageContainer, PublicLayout } from "../components/layout";
import { Card } from "../components/ui";
import { faqItems } from "../content/faq";
import { useDocumentMeta } from "../hooks/useDocumentMeta";

export function FaqPage() {
  useDocumentMeta({
    title: "FAQ — SunoCare AI",
    description:
      "Frequently asked questions about SunoCare AI, language support, safety, and prototype status.",
  });

  const [openId, setOpenId] = useState<string | null>(faqItems[0]?.id ?? null);

  return (
    <PublicLayout breadcrumbLabel="FAQ">
      <PageContainer maxWidth="md" className="py-10 sm:py-14 space-y-8">
        <div className="space-y-3">
          <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900">
            Frequently asked questions
          </h1>
          <p className="text-body text-ink-600">
            Straightforward answers about what SunoCare AI does today and its prototype limits.
          </p>
        </div>

        <Card className="divide-y divide-ink-200 overflow-hidden">
          {faqItems.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `faq-panel-${item.id}`;
            const btnId = `faq-btn-${item.id}`;
            return (
              <div key={item.id}>
                <h2>
                  <button
                    id={btnId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-4 px-6 py-4 text-left font-display text-h4 font-semibold text-ink-900 hover:bg-ink-50 transition-colors cursor-pointer"
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      className={clsx(
                        "h-5 w-5 shrink-0 text-ink-500 transition-transform duration-150",
                        isOpen && "rotate-180"
                      )}
                      aria-hidden="true"
                    />
                  </button>
                </h2>
                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={btnId}
                    className="px-6 pb-5 text-body text-ink-700"
                  >
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      </PageContainer>
    </PublicLayout>
  );
}
