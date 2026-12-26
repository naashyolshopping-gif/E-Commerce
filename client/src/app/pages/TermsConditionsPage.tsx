"use client";

import { useEffect, useState } from "react";
import { FileText, AlertCircle } from "lucide-react";
import { Card } from "../components/ui/card";
import { cmsApi } from "../../services/api";
import { CmsRichContent } from "../components/CmsRichContent";

interface CmsPageData {
  title?: string;
  metaDescription?: string;
  content?: string;
  status?: string;
  updatedAt?: string;
  showNotice?: boolean;
  noticeTitle?: string;
  noticeContent?: string;
}

export function TermsConditionsPage() {
  const [cmsPage, setCmsPage] = useState<CmsPageData | null>(null);
  const [cmsLoading, setCmsLoading] = useState(true);

  useEffect(() => {
    cmsApi
      .getPage("terms-conditions")
      .then((data) => {
        if (data && data.status !== "Draft") {
          setCmsPage(data);
        }
      })
      .catch(() => {})
      .finally(() => setCmsLoading(false));
  }, []);

  const lastUpdated = cmsPage?.updatedAt
    ? new Date(cmsPage.updatedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "April 2026";

  return (
    <div className="min-h-screen bg-muted dark:bg-transparent">
      {/* Header */}
      <div className="bg-background dark:bg-card/40 border-b border-border">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-12">
          <div className="flex items-center gap-3 mb-4">
            <div className="size-12 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 rounded-lg flex items-center justify-center shrink-0">
              <FileText className="size-6 text-white" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground">
              {cmsPage?.title || "Terms & Conditions"}
            </h1>
          </div>
          <p className="text-lg text-muted-foreground mb-4">
            {cmsPage?.metaDescription ||
              "Please read these terms carefully before using NAASHYOL's services. These terms govern your access to and use of our website and services."}
          </p>
          <p className="text-sm text-muted-foreground">Last updated: {lastUpdated}</p>
        </div>
      </div>

      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-12">
        {/* Editable Important Notice (CMS-managed) */}
        {(() => {
          const showNotice = cmsPage ? cmsPage.showNotice !== false : true;
          const noticeTitle =
            cmsPage && cmsPage.noticeTitle !== undefined
              ? cmsPage.noticeTitle.trim()
              : "Important Notice";
          const noticeContent =
            cmsPage && cmsPage.noticeContent !== undefined
              ? cmsPage.noticeContent.trim()
              : "These Terms and Conditions constitute a legally binding agreement between you and NAASHYOL. By using our website or placing an order, you acknowledge that you have read, understood, and agree to be bound by these terms.";
          if (!showNotice || (!noticeTitle && !noticeContent)) return null;
          return (
            <Card className="p-6 sm:p-8 mb-8 bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800">
              <div className="flex items-start gap-4">
                <AlertCircle className="size-6 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-1" />
                <div>
                  {noticeTitle && (
                    <h3 className="font-bold text-foreground mb-2">{noticeTitle}</h3>
                  )}
                  {noticeContent && (
                    <p className="text-muted-foreground leading-relaxed text-sm sm:text-base whitespace-pre-line">
                      {noticeContent}
                    </p>
                  )}
                </div>
              </div>
            </Card>
          );
        })()}

        {cmsLoading ? (
          <div className="space-y-4">
            <div className="h-32 rounded-xl bg-background/60 animate-pulse border border-border" />
            <div className="h-44 rounded-xl bg-background/60 animate-pulse border border-border" />
          </div>
        ) : cmsPage?.content ? (
          <CmsRichContent content={cmsPage.content} />
        ) : (
          <Card className="p-8">
            <h2 className="text-2xl font-bold text-foreground mb-3">Terms of Use</h2>
            <p className="text-muted-foreground leading-relaxed">
              All orders placed on NAASHYOL are governed by UAE law and our published Shipping, Returns, and Privacy policies. For questions, contact support@naashyol.com.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
